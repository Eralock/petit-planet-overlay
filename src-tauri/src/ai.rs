use std::time::Duration;

use reqwest::Client;
use serde::Serialize;
use serde_json::{json, Value};

const GEMINI_BASE_URL: &str = "https://generativelanguage.googleapis.com/v1beta/models";
const GROQ_CHAT_URL: &str = "https://api.groq.com/openai/v1/chat/completions";
const GROQ_MODELS_URL: &str = "https://api.groq.com/openai/v1/models";
const OPENROUTER_CHAT_URL: &str = "https://openrouter.ai/api/v1/chat/completions";
const OPENROUTER_MODELS_URL: &str = "https://openrouter.ai/api/v1/models";
const OPENAI_CHAT_URL: &str = "https://api.openai.com/v1/chat/completions";
const OPENAI_MODELS_URL: &str = "https://api.openai.com/v1/models";

const DEFAULT_GEMINI_MODEL: &str = "gemini-2.5-flash";
const DEFAULT_GROQ_MODEL: &str = "llama-3.3-70b-versatile";
const DEFAULT_OPENROUTER_MODEL: &str = "meta-llama/llama-3.3-70b-instruct:free";
const DEFAULT_OPENAI_MODEL: &str = "gpt-4o-mini";

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct AiSource {
    pub title: String,
    pub url: String,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct AiCompleteResponse {
    pub text: String,
    pub sources: Vec<AiSource>,
}

fn build_client() -> Result<Client, String> {
    Client::builder()
        .timeout(Duration::from_secs(60))
        .user_agent("PetitPlanetOverlay/0.1 (Tauri)")
        .build()
        .map_err(|e| format!("Échec initialisation client HTTP IA: {e}"))
}

fn resolve_openai_endpoint(provider: &str) -> Result<(&'static str, &'static str), String> {
    match provider.trim().to_lowercase().as_str() {
        "groq" => Ok((GROQ_CHAT_URL, DEFAULT_GROQ_MODEL)),
        "openrouter" => Ok((OPENROUTER_CHAT_URL, DEFAULT_OPENROUTER_MODEL)),
        "openai" => Ok((OPENAI_CHAT_URL, DEFAULT_OPENAI_MODEL)),
        other => Err(format!("Fournisseur IA non pris en charge: {other}")),
    }
}

fn format_http_error(status: u16, raw_msg: &str) -> String {
    match status {
        429 => "HTTP 429 — Quota dépassé pour ce modèle. Changez de modèle ou de clé API.".to_string(),
        401 | 403 => format!("HTTP {status} — Clé API invalide ou accès refusé."),
        _ => {
            let short = raw_msg.lines().next().unwrap_or(raw_msg).trim();
            if short.is_empty() {
                format!("HTTP {status} — Erreur fournisseur IA.")
            } else {
                format!("HTTP {status} — {short}")
            }
        }
    }
}

fn extract_gemini_grounding_sources(payload: &Value) -> Vec<AiSource> {
    let mut sources = Vec::new();
    let Some(chunks) = payload
        .pointer("/candidates/0/groundingMetadata/groundingChunks")
        .and_then(|v| v.as_array())
    else {
        return sources;
    };

    for chunk in chunks {
        if let Some(web) = chunk.get("web") {
            let url = web
                .get("uri")
                .and_then(|v| v.as_str())
                .unwrap_or("")
                .trim();
            if url.is_empty() {
                continue;
            }
            let title = web
                .get("title")
                .and_then(|v| v.as_str())
                .unwrap_or(url)
                .trim();
            if !sources.iter().any(|s: &AiSource| s.url == url) {
                sources.push(AiSource {
                    title: title.to_string(),
                    url: url.to_string(),
                });
            }
        }
    }

    sources
}

async fn complete_gemini(
    client: &Client,
    api_key: &str,
    model: &str,
    system_prompt: &str,
    user_prompt: &str,
    use_google_search: bool,
) -> Result<AiCompleteResponse, String> {
    let key = api_key.trim();
    if key.is_empty() {
        return Err("Clé API manquante.".to_string());
    }
    let clean_model = model.trim().trim_start_matches("models/");
    let model_name = if clean_model.is_empty() {
        DEFAULT_GEMINI_MODEL
    } else {
        clean_model
    };
    let url = format!("{GEMINI_BASE_URL}/{model_name}:generateContent");

    let mut body = json!({
        "contents": [
            {
                "role": "user",
                "parts": [{ "text": user_prompt }]
            }
        ]
    });

    if !system_prompt.trim().is_empty() {
        body["systemInstruction"] = json!({
            "parts": [{ "text": system_prompt }]
        });
    }

    if use_google_search {
        body["tools"] = json!([{ "google_search": {} }]);
    }

    let resp = client
        .post(&url)
        .header("x-goog-api-key", key)
        .json(&body)
        .send()
        .await
        .map_err(|e| format!("Erreur réseau Gemini: {e}"))?;

    let status = resp.status();
    let payload: Value = resp
        .json()
        .await
        .map_err(|e| format!("Réponse JSON Gemini invalide ({status}): {e}"))?;

    if !status.is_success() {
        let msg = payload
            .pointer("/error/message")
            .and_then(|v| v.as_str())
            .unwrap_or("Erreur API Gemini");
        return Err(format_http_error(status.as_u16(), msg));
    }

    let text = payload
        .pointer("/candidates/0/content/parts")
        .and_then(|v| v.as_array())
        .map(|parts| {
            parts
                .iter()
                .filter_map(|p| p.get("text").and_then(|t| t.as_str()))
                .collect::<Vec<_>>()
                .join("")
        })
        .unwrap_or_default();

    if text.trim().is_empty() {
        return Err("Réponse Gemini vide.".to_string());
    }

    let sources = extract_gemini_grounding_sources(&payload);

    Ok(AiCompleteResponse { text, sources })
}

async fn complete_openai_compatible(
    client: &Client,
    endpoint: &str,
    default_model: &str,
    api_key: &str,
    model: &str,
    system_prompt: &str,
    user_prompt: &str,
) -> Result<AiCompleteResponse, String> {
    let key = api_key.trim();
    if key.is_empty() {
        return Err("Clé API manquante.".to_string());
    }

    let model_name = if model.trim().is_empty() {
        default_model
    } else {
        model.trim()
    };

    let mut messages = Vec::new();
    if !system_prompt.trim().is_empty() {
        messages.push(json!({
            "role": "system",
            "content": system_prompt
        }));
    }
    messages.push(json!({
        "role": "user",
        "content": user_prompt
    }));

    let body = json!({
        "model": model_name,
        "messages": messages,
    });

    let resp = client
        .post(endpoint)
        .bearer_auth(key)
        .json(&body)
        .send()
        .await
        .map_err(|e| format!("Erreur réseau IA: {e}"))?;

    let status = resp.status();
    let payload: Value = resp
        .json()
        .await
        .map_err(|e| format!("Réponse JSON IA invalide ({status}): {e}"))?;

    if !status.is_success() {
        let msg = payload
            .pointer("/error/message")
            .and_then(|v| v.as_str())
            .or_else(|| payload.get("message").and_then(|v| v.as_str()))
            .unwrap_or("Erreur endpoint IA");
        return Err(format_http_error(status.as_u16(), msg));
    }

    let text = payload
        .pointer("/choices/0/message/content")
        .and_then(|v| v.as_str())
        .unwrap_or("")
        .to_string();

    if text.trim().is_empty() {
        return Err("Réponse IA vide.".to_string());
    }

    Ok(AiCompleteResponse {
        text,
        sources: Vec::new(),
    })
}

/// Executes an AI completion directly from Rust (reqwest) to avoid WebView CORS restrictions.
/// Supports `provider = "gemini"`, `"groq"`, `"openrouter"`, `"openai"`.
#[tauri::command]
pub async fn ai_complete(
    provider: String,
    api_key: String,
    model: String,
    system_prompt: String,
    user_prompt: String,
    use_google_search: Option<bool>,
) -> Result<AiCompleteResponse, String> {
    if user_prompt.trim().is_empty() {
        return Err("Prompt utilisateur vide.".to_string());
    }

    let client = build_client()?;
    let lower = provider.trim().to_lowercase();

    if lower == "gemini" || lower == "google" {
        complete_gemini(
            &client,
            &api_key,
            &model,
            &system_prompt,
            &user_prompt,
            use_google_search.unwrap_or(false),
        )
        .await
    } else {
        let (endpoint, default_model) = resolve_openai_endpoint(&lower)?;
        complete_openai_compatible(
            &client,
            endpoint,
            default_model,
            &api_key,
            &model,
            &system_prompt,
            &user_prompt,
        )
        .await
    }
}

/// Lists models accessible with the user's API key for the selected provider.
#[tauri::command]
pub async fn ai_list_models(provider: String, api_key: String) -> Result<Vec<String>, String> {
    let client = build_client()?;
    let key = api_key.trim();
    let lower = provider.trim().to_lowercase();

    match lower.as_str() {
        "gemini" | "google" => {
            if key.is_empty() {
                return Err("Clé API Gemini requise pour lister les modèles.".to_string());
            }
            let resp = client
                .get(GEMINI_BASE_URL)
                .header("x-goog-api-key", key)
                .send()
                .await
                .map_err(|e| format!("Erreur réseau Gemini: {e}"))?;
            let status = resp.status();
            let payload: Value = resp
                .json()
                .await
                .map_err(|e| format!("Réponse JSON Gemini invalide ({status}): {e}"))?;
            if !status.is_success() {
                let msg = payload
                    .pointer("/error/message")
                    .and_then(|v| v.as_str())
                    .unwrap_or("Erreur API Gemini");
                return Err(format_http_error(status.as_u16(), msg));
            }

            let mut models: Vec<String> = payload
                .get("models")
                .and_then(|v| v.as_array())
                .map(|arr| {
                    arr.iter()
                        .filter(|m| {
                            m.get("supportedGenerationMethods")
                                .and_then(|s| s.as_array())
                                .map(|methods| {
                                    methods.iter().any(|x| x.as_str() == Some("generateContent"))
                                })
                                .unwrap_or(false)
                        })
                        .filter_map(|m| m.get("name").and_then(|n| n.as_str()))
                        .map(|n| n.trim_start_matches("models/").to_string())
                        .collect()
                })
                .unwrap_or_default();

            models.sort_by(|a, b| {
                let rank = |s: &str| {
                    if s.starts_with("gemini-2.5-") {
                        0
                    } else if s.starts_with("gemini-2.0-") {
                        1
                    } else {
                        2
                    }
                };
                rank(a).cmp(&rank(b)).then_with(|| a.cmp(b))
            });
            models.dedup();

            if models.is_empty() {
                return Err("Aucun modèle generateContent trouvé.".to_string());
            }
            Ok(models)
        }
        "groq" => {
            if key.is_empty() {
                return Err("Clé API Groq requise pour lister les modèles.".to_string());
            }
            fetch_openai_models(&client, GROQ_MODELS_URL, key, |id| {
                let l = id.to_lowercase();
                !l.contains("whisper") && !l.contains("tts") && !l.contains("playai")
            })
            .await
        }
        "openrouter" => {
            let mut models = fetch_openai_models_optional_key(
                &client,
                OPENROUTER_MODELS_URL,
                if key.is_empty() { None } else { Some(key) },
                |_| true,
            )
            .await?;
            models.sort_by(|a, b| {
                let a_free = a.ends_with(":free");
                let b_free = b.ends_with(":free");
                b_free.cmp(&a_free).then_with(|| a.cmp(b))
            });
            models.truncate(120);
            Ok(models)
        }
        "openai" => {
            if key.is_empty() {
                return Err("Clé API OpenAI requise pour lister les modèles.".to_string());
            }
            fetch_openai_models(&client, OPENAI_MODELS_URL, key, |id| {
                id.starts_with("gpt-")
                    || id.starts_with("o1")
                    || id.starts_with("o3")
                    || id.starts_with("o4")
                    || id.starts_with("chatgpt-")
            })
            .await
        }
        other => Err(format!("Fournisseur IA inconnu: {other}")),
    }
}

async fn fetch_openai_models<F>(
    client: &Client,
    url: &str,
    api_key: &str,
    filter: F,
) -> Result<Vec<String>, String>
where
    F: Fn(&str) -> bool,
{
    fetch_openai_models_optional_key(client, url, Some(api_key), filter).await
}

async fn fetch_openai_models_optional_key<F>(
    client: &Client,
    url: &str,
    api_key: Option<&str>,
    filter: F,
) -> Result<Vec<String>, String>
where
    F: Fn(&str) -> bool,
{
    let mut req = client.get(url);
    if let Some(k) = api_key {
        req = req.bearer_auth(k);
    }
    let resp = req
        .send()
        .await
        .map_err(|e| format!("Erreur réseau modèles IA: {e}"))?;
    let status = resp.status();
    let payload: Value = resp
        .json()
        .await
        .map_err(|e| format!("Réponse JSON modèles invalide ({status}): {e}"))?;
    if !status.is_success() {
        let msg = payload
            .pointer("/error/message")
            .and_then(|v| v.as_str())
            .or_else(|| payload.get("message").and_then(|v| v.as_str()))
            .unwrap_or("Erreur liste modèles");
        return Err(format_http_error(status.as_u16(), msg));
    }

    let mut models: Vec<String> = payload
        .get("data")
        .and_then(|v| v.as_array())
        .map(|arr| {
            arr.iter()
                .filter_map(|m| m.get("id").and_then(|id| id.as_str()))
                .filter(|id| filter(id))
                .map(str::to_string)
                .collect()
        })
        .unwrap_or_default();

    models.sort();
    models.dedup();

    if models.is_empty() {
        return Err("Aucun modèle disponible.".to_string());
    }
    Ok(models)
}
