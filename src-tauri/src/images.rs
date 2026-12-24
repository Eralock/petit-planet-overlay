use std::fs;
use std::path::PathBuf;
use std::sync::OnceLock;
use std::time::Duration;

use reqwest::Client;
use tauri::Manager;

const MAX_IMAGE_BYTES: usize = 8 * 1024 * 1024;
const KNOWN_EXTS: &[(&str, &str)] = &[
    ("webp", "image/webp"),
    ("png", "image/png"),
    ("jpg", "image/jpeg"),
    ("gif", "image/gif"),
    ("svg", "image/svg+xml"),
];

static IMAGE_CLIENT: OnceLock<Result<Client, String>> = OnceLock::new();

fn image_client() -> Result<&'static Client, String> {
    let res = IMAGE_CLIENT.get_or_init(|| {
        Client::builder()
            .timeout(Duration::from_secs(15))
            .user_agent("Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36")
            .build()
            .map_err(|e| format!("Client HTTP image indisponible: {e}"))
    });
    match res {
        Ok(client) => Ok(client),
        Err(err) => Err(err.clone()),
    }
}

/// Deterministic 128-bit FNV-1a hash encoded as 32 lowercase hex characters.
fn hash_url(url: &str) -> String {
    const FNV_OFFSET: u128 = 0x6c62272e07bb014262b821756295c58d;
    const FNV_PRIME: u128 = 0x0000000001000000000000000000013b;

    let mut hash = FNV_OFFSET;
    for byte in url.as_bytes() {
        hash ^= u128::from(*byte);
        hash = hash.wrapping_mul(FNV_PRIME);
    }
    format!("{hash:032x}")
}

fn encode_base64(bytes: &[u8]) -> String {
    const TABLE: &[u8; 64] = b"ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";
    let mut out = String::with_capacity(bytes.len().div_ceil(3) * 4);

    for chunk in bytes.chunks(3) {
        let b0 = u32::from(chunk[0]);
        let b1 = if chunk.len() > 1 { u32::from(chunk[1]) } else { 0 };
        let b2 = if chunk.len() > 2 { u32::from(chunk[2]) } else { 0 };
        let triple = (b0 << 16) | (b1 << 8) | b2;

        out.push(TABLE[((triple >> 18) & 0x3f) as usize] as char);
        out.push(TABLE[((triple >> 12) & 0x3f) as usize] as char);
        if chunk.len() > 1 {
            out.push(TABLE[((triple >> 6) & 0x3f) as usize] as char);
        } else {
            out.push('=');
        }
        if chunk.len() > 2 {
            out.push(TABLE[(triple & 0x3f) as usize] as char);
        } else {
            out.push('=');
        }
    }

    out
}

fn detect_mime_and_ext(content_type: Option<&str>, bytes: &[u8]) -> (&'static str, &'static str) {
    if bytes.starts_with(b"\x89PNG\r\n\x1a\n") {
        return ("image/png", "png");
    }
    if bytes.starts_with(b"\xff\xd8\xff") {
        return ("image/jpeg", "jpg");
    }
    if bytes.len() >= 12 && &bytes[0..4] == b"RIFF" && &bytes[8..12] == b"WEBP" {
        return ("image/webp", "webp");
    }
    if bytes.starts_with(b"GIF87a") || bytes.starts_with(b"GIF89a") {
        return ("image/gif", "gif");
    }

    let head = bytes
        .get(..256)
        .map(|s| String::from_utf8_lossy(s).to_ascii_lowercase())
        .unwrap_or_default();
    if head.contains("<svg") {
        return ("image/svg+xml", "svg");
    }

    if let Some(ct) = content_type {
        let lower = ct.to_ascii_lowercase();
        if lower.contains("webp") {
            return ("image/webp", "webp");
        }
        if lower.contains("jpeg") || lower.contains("jpg") {
            return ("image/jpeg", "jpg");
        }
        if lower.contains("gif") {
            return ("image/gif", "gif");
        }
        if lower.contains("svg") {
            return ("image/svg+xml", "svg");
        }
        if lower.contains("png") {
            return ("image/png", "png");
        }
    }

    ("image/png", "png")
}

fn find_cached_file(cache_dir: &PathBuf, hash: &str) -> Option<(PathBuf, &'static str)> {
    for (ext, mime) in KNOWN_EXTS {
        let candidate = cache_dir.join(format!("{hash}.{ext}"));
        if candidate.is_file() {
            return Some((candidate, *mime));
        }
    }
    None
}

/// Downloads and caches remote images on disk (`%APPDATA%/.../img_cache`) and returns a `data:` URL
/// to bypass WebView2 hotlink/CORS/Referer restrictions.
#[tauri::command]
pub async fn fetch_image_cached(app: tauri::AppHandle, url: String) -> Result<String, String> {
    let trimmed = url.trim();
    if !trimmed.starts_with("http://") && !trimmed.starts_with("https://") {
        return Err("URL image invalide (http/https requis).".to_string());
    }

    let cache_dir = app
        .path()
        .app_data_dir()
        .map_err(|e| format!("Dossier cache introuvable: {e}"))?
        .join("img_cache");

    fs::create_dir_all(&cache_dir)
        .map_err(|e| format!("Impossible de créer img_cache: {e}"))?;

    let hash = hash_url(trimmed);
    if let Some((path, mime)) = find_cached_file(&cache_dir, &hash) {
        if let Ok(bytes) = fs::read(&path) {
            if !bytes.is_empty() && bytes.len() <= MAX_IMAGE_BYTES {
                return Ok(format!("data:{mime};base64,{}", encode_base64(&bytes)));
            }
        }
    }

    let client = image_client()?;
    let resp = client
        .get(trimmed)
        .header(
            "Accept",
            "image/avif,image/webp,image/apng,image/*,*/*;q=0.8",
        )
        .send()
        .await
        .map_err(|e| format!("Erreur réseau image: {e}"))?;

    if !resp.status().is_success() {
        return Err(format!("Image HTTP {}", resp.status().as_u16()));
    }

    let content_type = resp
        .headers()
        .get(reqwest::header::CONTENT_TYPE)
        .and_then(|v| v.to_str().ok())
        .map(str::to_string);

    let bytes = resp
        .bytes()
        .await
        .map_err(|e| format!("Lecture image impossible: {e}"))?;

    if bytes.is_empty() {
        return Err("Image vide.".to_string());
    }
    if bytes.len() > MAX_IMAGE_BYTES {
        return Err("Image trop volumineuse (> 8 Mo).".to_string());
    }

    let (mime, ext) = detect_mime_and_ext(content_type.as_deref(), &bytes);
    let target_path = cache_dir.join(format!("{hash}.{ext}"));
    let _ = fs::write(&target_path, &bytes);

    Ok(format!("data:{mime};base64,{}", encode_base64(&bytes)))
}
