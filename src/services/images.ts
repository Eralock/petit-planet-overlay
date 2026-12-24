import { invoke } from "@tauri-apps/api/core";

const memoryCache = new Map<string, string>();
const inFlight = new Map<string, Promise<string>>();

function isTauriRuntime(): boolean {
  return typeof window !== "undefined" && "__TAURI_INTERNALS__" in window;
}

export function getCachedImageSync(url: string): string | null {
  const trimmed = url.trim();
  if (!trimmed) return null;
  if (
    trimmed.startsWith("data:") ||
    trimmed.startsWith("/") ||
    trimmed.startsWith("blob:")
  ) {
    return trimmed;
  }
  return memoryCache.get(trimmed) ?? null;
}

/**
 * Resolves a remote image URL through the Rust disk cache (`fetch_image_cached`)
 * to bypass WebView2 hotlink/CORS/Referer blocks.
 */
export async function resolveCachedImage(url: string): Promise<string> {
  const trimmed = url.trim();
  if (!trimmed) return "";

  if (
    trimmed.startsWith("data:") ||
    trimmed.startsWith("/") ||
    trimmed.startsWith("blob:") ||
    !isTauriRuntime()
  ) {
    return trimmed;
  }

  const cached = memoryCache.get(trimmed);
  if (cached) return cached;

  const existing = inFlight.get(trimmed);
  if (existing) return existing;

  const promise = invoke<string>("fetch_image_cached", { url: trimmed })
    .then((dataUrl) => {
      if (dataUrl) {
        memoryCache.set(trimmed, dataUrl);
      }
      return dataUrl;
    })
    .finally(() => {
      inFlight.delete(trimmed);
    });

  inFlight.set(trimmed, promise);
  return promise;
}
