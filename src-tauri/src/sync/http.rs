use std::time::Duration;

use reqwest::header::{ETAG, IF_MODIFIED_SINCE, IF_NONE_MATCH, LAST_MODIFIED};
use reqwest::{Client, StatusCode};

pub const USER_AGENT: &str =
    "PetitPlanetOverlay/0.1 (+https://petitplanet.overlay; polite-local-index-sync)";
pub const REQUEST_TIMEOUT_SECS: u64 = 15;
pub const POLITE_DELAY_MS: u64 = 350;

#[derive(Debug, Clone, Default)]
pub struct CachedHeaders {
    pub etag: Option<String>,
    pub last_modified: Option<String>,
}

#[derive(Debug)]
pub enum FetchOutcome {
    Fetched {
        body: String,
        etag: Option<String>,
        last_modified: Option<String>,
    },
    NotModified,
    Unavailable {
        #[allow(dead_code)]
        status: Option<u16>,
        reason: String,
    },
}

pub struct SyncHttpClient {
    client: Client,
    has_made_request: bool,
}

impl SyncHttpClient {
    pub fn new() -> Result<Self, String> {
        let client = Client::builder()
            .user_agent(USER_AGENT)
            .timeout(Duration::from_secs(REQUEST_TIMEOUT_SECS))
            .build()
            .map_err(|e| format!("Failed to build HTTP client: {e}"))?;

        Ok(Self {
            client,
            has_made_request: false,
        })
    }

    pub async fn fetch_conditional(
        &mut self,
        url: &str,
        cached: &CachedHeaders,
        force: bool,
    ) -> FetchOutcome {
        if self.has_made_request {
            tokio::time::sleep(Duration::from_millis(POLITE_DELAY_MS)).await;
        }
        self.has_made_request = true;

        let mut req = self.client.get(url);
        if !force {
            if let Some(etag) = cached.etag.as_deref().filter(|s| !s.is_empty()) {
                req = req.header(IF_NONE_MATCH, etag);
            }
            if let Some(lm) = cached.last_modified.as_deref().filter(|s| !s.is_empty()) {
                req = req.header(IF_MODIFIED_SINCE, lm);
            }
        }

        let resp = match req.send().await {
            Ok(r) => r,
            Err(e) => {
                return FetchOutcome::Unavailable {
                    status: None,
                    reason: format!("Network error: {e}"),
                };
            }
        };

        let status = resp.status();
        if status == StatusCode::NOT_MODIFIED {
            return FetchOutcome::NotModified;
        }

        let cf_mitigated = resp
            .headers()
            .get("cf-mitigated")
            .and_then(|v| v.to_str().ok())
            .is_some();

        if cf_mitigated || status == StatusCode::FORBIDDEN || status == StatusCode::NOT_FOUND {
            return FetchOutcome::Unavailable {
                status: Some(status.as_u16()),
                reason: if cf_mitigated {
                    format!("HTTP {} (Cloudflare challenge)", status.as_u16())
                } else {
                    format!("HTTP {}", status.as_u16())
                },
            };
        }

        if !status.is_success() {
            return FetchOutcome::Unavailable {
                status: Some(status.as_u16()),
                reason: format!("HTTP {}", status.as_u16()),
            };
        }

        let etag = resp
            .headers()
            .get(ETAG)
            .and_then(|v| v.to_str().ok())
            .map(|s| s.to_string());
        let last_modified = resp
            .headers()
            .get(LAST_MODIFIED)
            .and_then(|v| v.to_str().ok())
            .map(|s| s.to_string());

        match resp.text().await {
            Ok(body) => {
                if looks_like_cloudflare_challenge(&body) {
                    return FetchOutcome::Unavailable {
                        status: Some(403),
                        reason: "Cloudflare challenge page detected".to_string(),
                    };
                }
                FetchOutcome::Fetched {
                    body,
                    etag,
                    last_modified,
                }
            }
            Err(e) => FetchOutcome::Unavailable {
                status: Some(status.as_u16()),
                reason: format!("Failed to read response body: {e}"),
            },
        }
    }
}

fn looks_like_cloudflare_challenge(body: &str) -> bool {
    let head: String = body.chars().take(2048).collect();
    head.contains("<title>Just a moment...</title>")
        || head.contains("cf-browser-verification")
        || head.contains("challenge-platform")
}
