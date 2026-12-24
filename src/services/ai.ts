import { invoke } from "@tauri-apps/api/core";
import { dbClient } from "../db/client";
import type { Entry, EntryCategory, UpsertEntryInput } from "../db/types";

export type AiProvider = "gemini" | "groq" | "openrouter" | "openai";

export interface AiSettings {
  provider: AiProvider;
  apiKey: string;
  model: string;
  useGoogleSearch: boolean;
}

export interface AiSource {
  title: string;
  url: string;
  kind: "local" | "web";
  entryId?: string;
  category?: EntryCategory;
}

export interface OracleExtractedEntry {
  name_fr: string;
  name_en: string;
  category: EntryCategory;
  location: string;
  region: string;
  season: string;
  time_window: string;
  weather: string;
  sell_price: number | null;
  summary: string;
  source_url: string;
  confidence: number;
}

export interface OracleAnswer {
  id: string;
  question: string;
  answerText: string;
  extractedEntry: OracleExtractedEntry | null;
  sources: AiSource[];
  ragEntries: Entry[];
  provider: AiProvider;
  model: string;
  createdAt: string;
  isLocalFallback?: boolean;
  fallbackNotice?: string;
}

interface RustAiCompleteResponse {
  text: string;
  sources: Array<{ title: string; url: string }>;
}

const SETTING_KEYS = {
  provider: "ai_provider",
  apiKey: "ai_api_key",
  model: "ai_model",
  useGoogleSearch: "ai_google_search",
} as const;

export const MODEL_PRESETS: Record<AiProvider, readonly string[]> = {
  gemini: ["gemini-2.5-flash", "gemini-2.5-flash-lite", "gemini-2.0-flash"],
  groq: ["llama-3.3-70b-versatile", "llama-3.1-8b-instant", "qwen/qwen3-32b"],
  openrouter: [
    "meta-llama/llama-3.3-70b-instruct:free",
    "google/gemma-3-27b-it:free",
    "deepseek/deepseek-chat-v3-0324:free",
  ],
  openai: ["gpt-4o-mini", "gpt-4.1-mini", "gpt-4.1"],
};

export const DEFAULT_AI_SETTINGS: AiSettings = {
  provider: "gemini",
  apiKey: "",
  model: "gemini-2.5-flash",
  useGoogleSearch: false,
};

const VALID_CATEGORIES: readonly EntryCategory[] = [
  "fish",
  "bug",
  "shore",
  "neighbor",
  "crop",
  "recipe",
  "item",
  "zone",
  "islet",
  "custom_ai",
];

function isTauriRuntime(): boolean {
  return typeof window !== "undefined" && "__TAURI_INTERNALS__" in window;
}

async function readSetting(key: string): Promise<string | null> {
  if (!isTauriRuntime()) {
    try {
      return window.localStorage.getItem(`pp_${key}`);
    } catch {
      return null;
    }
  }
  return dbClient.getSetting(key);
}

async function writeSetting(key: string, value: string): Promise<void> {
  if (!isTauriRuntime()) {
    try {
      window.localStorage.setItem(`pp_${key}`, value);
    } catch {
      // Ignore storage errors in preview mode
    }
    return;
  }
  await dbClient.setSetting(key, value);
}

function normalizeProvider(raw: string | null): AiProvider {
  if (
    raw === "gemini" ||
    raw === "groq" ||
    raw === "openrouter" ||
    raw === "openai"
  ) {
    return raw;
  }
  return DEFAULT_AI_SETTINGS.provider;
}

export async function loadAiSettings(): Promise<AiSettings> {
  const [providerRaw, apiKey, model, useGoogleSearchRaw] = await Promise.all([
    readSetting(SETTING_KEYS.provider),
    readSetting(SETTING_KEYS.apiKey),
    readSetting(SETTING_KEYS.model),
    readSetting(SETTING_KEYS.useGoogleSearch),
  ]);

  const provider = normalizeProvider(providerRaw);
  const defaultModel = MODEL_PRESETS[provider][0];
  const trimmedModel = model?.trim() ?? "";
  const resolvedModel =
    trimmedModel.length > 0 && trimmedModel !== "antigravity-free"
      ? trimmedModel
      : defaultModel;

  return {
    provider,
    apiKey: apiKey ?? "",
    model: resolvedModel,
    useGoogleSearch: useGoogleSearchRaw === "true",
  };
}

export async function saveAiSettings(settings: AiSettings): Promise<AiSettings> {
  const clean: AiSettings = {
    provider: settings.provider,
    apiKey: settings.apiKey.trim(),
    model: settings.model.trim() || MODEL_PRESETS[settings.provider][0],
    useGoogleSearch: settings.useGoogleSearch,
  };

  await Promise.all([
    writeSetting(SETTING_KEYS.provider, clean.provider),
    writeSetting(SETTING_KEYS.apiKey, clean.apiKey),
    writeSetting(SETTING_KEYS.model, clean.model),
    writeSetting(
      SETTING_KEYS.useGoogleSearch,
      clean.useGoogleSearch ? "true" : "false",
    ),
  ]);

  return clean;
}

export async function listAiModels(
  provider: AiProvider,
  apiKey: string,
): Promise<string[]> {
  if (!isTauriRuntime()) {
    throw new Error("Runtime Tauri requis pour lister les modèles.");
  }
  return invoke<string[]>("ai_list_models", {
    provider,
    apiKey: apiKey.trim(),
  });
}

function normalizeCategory(raw: unknown): EntryCategory {
  if (typeof raw === "string") {
    const lower = raw.trim().toLowerCase() as EntryCategory;
    if (VALID_CATEGORIES.includes(lower)) {
      return lower;
    }
  }
  return "custom_ai";
}

function parseSellPrice(raw: unknown): number | null {
  if (typeof raw === "number" && Number.isFinite(raw)) {
    return Math.round(raw);
  }
  if (typeof raw === "string" && raw.trim() !== "") {
    const cleaned = raw.replace(/[^\d.-]/g, "");
    const n = Number(cleaned);
    return Number.isFinite(n) ? Math.round(n) : null;
  }
  return null;
}

function parseConfidence(raw: unknown): number {
  const n =
    typeof raw === "number"
      ? raw
      : typeof raw === "string"
        ? Number(raw)
        : Number.NaN;
  if (Number.isFinite(n)) {
    if (n > 1 && n <= 100) return Math.min(1, Math.max(0, n / 100));
    if (n >= 0 && n <= 1) return n;
  }
  return 0.7;
}

function asTrimmedString(raw: unknown): string {
  return typeof raw === "string" ? raw.trim() : "";
}

function extractJsonBlock(raw: string): {
  json: string | null;
  withoutJson: string;
} {
  const fenced = /```json\s*([\s\S]*?)```/i.exec(raw);
  if (fenced) {
    const before = raw.slice(0, fenced.index).trimEnd();
    const after = raw.slice(fenced.index + fenced[0].length).trimStart();
    return {
      json: fenced[1].trim(),
      withoutJson: [before, after].filter(Boolean).join("\n\n").trim(),
    };
  }

  const lastOpen = raw.lastIndexOf("{");
  const lastClose = raw.lastIndexOf("}");
  if (lastOpen !== -1 && lastClose > lastOpen) {
    const candidate = raw.slice(lastOpen, lastClose + 1).trim();
    if (candidate.includes('"name_fr"') || candidate.includes('"category"')) {
      return {
        json: candidate,
        withoutJson: raw.slice(0, lastOpen).trim(),
      };
    }
  }

  return { json: null, withoutJson: raw.trim() };
}

export function parseOracleResponse(raw: string): {
  answerText: string;
  extractedEntry: OracleExtractedEntry | null;
} {
  const { json, withoutJson } = extractJsonBlock(raw);
  if (!json) {
    return { answerText: withoutJson, extractedEntry: null };
  }

  try {
    const parsed = JSON.parse(json) as Record<string, unknown>;
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
      return { answerText: withoutJson, extractedEntry: null };
    }

    const nameFr = asTrimmedString(parsed.name_fr);
    const nameEn = asTrimmedString(parsed.name_en);
    if (!nameFr && !nameEn) {
      return { answerText: withoutJson, extractedEntry: null };
    }

    return {
      answerText: withoutJson,
      extractedEntry: {
        name_fr: nameFr || nameEn,
        name_en: nameEn,
        category: normalizeCategory(parsed.category),
        location: asTrimmedString(parsed.location),
        region: asTrimmedString(parsed.region),
        season: asTrimmedString(parsed.season),
        time_window: asTrimmedString(parsed.time_window),
        weather: asTrimmedString(parsed.weather),
        sell_price: parseSellPrice(parsed.sell_price),
        summary: asTrimmedString(parsed.summary),
        source_url: asTrimmedString(parsed.source_url),
        confidence: parseConfidence(parsed.confidence),
      },
    };
  } catch {
    return { answerText: withoutJson, extractedEntry: null };
  }
}

function slugify(value: string): string {
  return value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 48);
}

export function extractedEntryToUpsertInput(
  entry: OracleExtractedEntry,
): UpsertEntryInput {
  const baseSlug = slugify(entry.name_fr || entry.name_en || "entree");
  const id = `ai-${entry.category}-${baseSlug || Date.now()}`;
  const metadata = {
    summary: entry.summary,
    confidence: entry.confidence,
    origin: "oracle_ai",
  };

  return {
    id,
    category: entry.category,
    nameFr: entry.name_fr.trim() || entry.name_en.trim(),
    nameEn: entry.name_en.trim(),
    location: entry.location.trim(),
    region: entry.region.trim(),
    season: entry.season.trim(),
    timeWindow: entry.time_window.trim(),
    weather: entry.weather.trim(),
    sellPrice: entry.sell_price,
    metadataJson: JSON.stringify(metadata),
    sourceUrl: entry.source_url.trim(),
    isUserVerified: true,
    updatedAt: new Date().toISOString(),
  };
}

function formatRagContext(entries: Entry[]): string {
  if (entries.length === 0) {
    return "Aucune entrée locale correspondante trouvée dans l'herbier SQLite.";
  }

  return entries
    .map((e, idx) => {
      const parts = [
        `[${idx + 1}] ${e.nameFr}${e.nameEn ? ` (${e.nameEn})` : ""} | cat=${e.category}`,
        e.location ? `lieu=${e.location}` : "",
        e.region ? `région=${e.region}` : "",
        e.season ? `saison=${e.season}` : "",
        e.timeWindow ? `horaire=${e.timeWindow}` : "",
        e.weather ? `météo=${e.weather}` : "",
        e.sellPrice !== null ? `prix=${e.sellPrice}` : "",
        e.sourceUrl ? `source=${e.sourceUrl}` : "",
      ].filter(Boolean);
      return parts.join(" · ");
    })
    .join("\n");
}

function buildLocalFallbackAnswer(
  question: string,
  ragEntries: Entry[],
  settings: AiSettings,
  notice: string,
): OracleAnswer {
  const answerText =
    ragEntries.length > 0
      ? [
          `Résultats trouvés dans l'herbier local (${ragEntries.length}) :`,
          ...ragEntries.map((e) => {
            const details = [
              e.location || e.region,
              e.season,
              e.timeWindow,
              e.weather,
              e.sellPrice !== null ? `${e.sellPrice} écus` : "",
            ]
              .filter(Boolean)
              .join(" · ");
            return `• ${e.nameFr}${e.nameEn && e.nameEn.toLowerCase() !== e.nameFr.toLowerCase() ? ` (${e.nameEn})` : ""} [${e.category}]${details ? ` — ${details}` : ""}`;
          }),
        ].join("\n")
      : "Aucune fiche correspondante trouvée dans la base locale SQLite. Ajoutez une clé API dans Paramètres IA ou reformulez avec un nom d'espèce, de voisin ou de zone.";

  const sources: AiSource[] = ragEntries.map((entry) => ({
    title: entry.nameFr || entry.nameEn,
    url: entry.sourceUrl,
    kind: "local",
    entryId: entry.id,
    category: entry.category,
  }));

  return {
    id: `oracle-local-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    question,
    answerText,
    extractedEntry: null,
    sources,
    ragEntries,
    provider: settings.provider,
    model: settings.model,
    createdAt: new Date().toISOString(),
    isLocalFallback: true,
    fallbackNotice: notice,
  };
}

const ORACLE_SYSTEM_PROMPT = `Tu es l'Oracle Stellaire de Petit Planet, assistant d'overlay de jeu.
Règles strictes :
1. Réponds en français, de manière concise, directe et utile en jeu (3 à 6 lignes max).
2. Appuie-toi en priorité sur le contexte local fourni (herbier SQLite). Signale brièvement si l'info vient du web ou reste incertaine.
3. Si la question porte sur une entité précise du jeu (poisson, insecte, ressource côtière, voisin, culture, recette, objet, zone ou îlot), ajoute à la toute fin un bloc JSON entouré de \`\`\`json ... \`\`\` avec exactement ces clés :
{
  "name_fr": "",
  "name_en": "",
  "category": "fish|bug|shore|neighbor|crop|recipe|item|zone|islet|custom_ai",
  "location": "",
  "region": "",
  "season": "",
  "time_window": "",
  "weather": "",
  "sell_price": null,
  "summary": "",
  "source_url": "",
  "confidence": 0.8
}
N'ajoute pas de bloc JSON si la question est purement générale et ne décrit aucune fiche exploitable.`;

async function fetchRagEntries(question: string): Promise<Entry[]> {
  if (!isTauriRuntime()) return [];
  try {
    const direct = await dbClient.searchAll(question, undefined, 8);
    if (direct.length > 0) return direct.slice(0, 8);

    // Fallback sur les mots significatifs (> 3 caractères) si la phrase complète ne matche pas FTS5
    const keywords = question
      .replace(/[^\p{L}\p{N}\s]/gu, " ")
      .split(/\s+/)
      .filter((w) => w.length > 3)
      .slice(0, 4);

    if (keywords.length === 0) return [];
    const fallback = await dbClient.searchAll(keywords.join(" "), undefined, 8);
    return fallback.slice(0, 8);
  } catch {
    return [];
  }
}

export async function askOracle(
  question: string,
  overrideSettings?: AiSettings,
): Promise<OracleAnswer> {
  const trimmed = question.trim();
  if (!trimmed) {
    throw new Error("Question vide.");
  }

  const settings = overrideSettings ?? (await loadAiSettings());
  const ragEntries = await fetchRagEntries(trimmed);

  if (!settings.apiKey.trim()) {
    return buildLocalFallbackAnswer(
      trimmed,
      ragEntries,
      settings,
      "Aucune clé API configurée — résultats issus de la base locale SQLite.",
    );
  }

  if (!isTauriRuntime()) {
    throw new Error(
      "Runtime Tauri requis pour exécuter la commande Rust ai_complete.",
    );
  }

  const userPrompt = [
    "### Contexte local (top 8 SQLite FTS5)",
    formatRagContext(ragEntries),
    "",
    "### Question du joueur",
    trimmed,
  ].join("\n");

  let response: RustAiCompleteResponse;
  try {
    response = await invoke<RustAiCompleteResponse>("ai_complete", {
      provider: settings.provider,
      apiKey: settings.apiKey,
      model: settings.model,
      systemPrompt: ORACLE_SYSTEM_PROMPT,
      userPrompt,
      useGoogleSearch:
        settings.provider === "gemini" ? settings.useGoogleSearch : false,
    });
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    if (/429|quota|rate.?limit/i.test(msg)) {
      return buildLocalFallbackAnswer(
        trimmed,
        ragEntries,
        settings,
        "Quota dépassé (HTTP 429) — affichage des résultats locaux SQLite. Changez de modèle ou de clé dans Paramètres IA.",
      );
    }
    throw new Error(msg);
  }

  const { answerText, extractedEntry } = parseOracleResponse(response.text);

  const sources: AiSource[] = [];
  const seenUrls = new Set<string>();

  for (const entry of ragEntries) {
    sources.push({
      title: entry.nameFr || entry.nameEn,
      url: entry.sourceUrl,
      kind: "local",
      entryId: entry.id,
      category: entry.category,
    });
    if (entry.sourceUrl) seenUrls.add(entry.sourceUrl);
  }

  for (const src of response.sources ?? []) {
    if (src.url && !seenUrls.has(src.url)) {
      seenUrls.add(src.url);
      sources.push({
        title: src.title || src.url,
        url: src.url,
        kind: "web",
      });
    }
  }

  if (extractedEntry?.source_url && !seenUrls.has(extractedEntry.source_url)) {
    seenUrls.add(extractedEntry.source_url);
    sources.push({
      title: extractedEntry.name_fr || extractedEntry.source_url,
      url: extractedEntry.source_url,
      kind: "web",
    });
  }

  return {
    id: `oracle-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    question: trimmed,
    answerText: answerText || response.text.trim(),
    extractedEntry,
    sources,
    ragEntries,
    provider: settings.provider,
    model: settings.model,
    createdAt: new Date().toISOString(),
  };
}
