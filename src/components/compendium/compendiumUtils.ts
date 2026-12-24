import type { Entry } from "../../db/types";

export type CollectionFilter = "all" | "collected" | "missing";

export interface CompendiumFilters {
  season: string;
  weather: string;
  timeWindow: string;
  rarity: string;
  zone: string;
  collection: CollectionFilter;
}

export const EMPTY_FILTERS: CompendiumFilters = {
  season: "",
  weather: "",
  timeWindow: "",
  rarity: "",
  zone: "",
  collection: "all",
};

export interface CompendiumFilterOptions {
  seasons: string[];
  weathers: string[];
  timeWindows: string[];
  rarities: string[];
  zones: string[];
}

export function parseEntryMetadata(
  metadataJson: string,
): Record<string, unknown> {
  if (!metadataJson || metadataJson.trim() === "") {
    return {};
  }
  try {
    const parsed: unknown = JSON.parse(metadataJson);
    if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
      return parsed as Record<string, unknown>;
    }
    return {};
  } catch {
    return {};
  }
}

export function getEntryRarity(entry: Entry): string {
  const meta = parseEntryMetadata(entry.metadataJson);
  const raw = meta.rarity ?? meta.rarete ?? meta.Rarity;
  return typeof raw === "string" ? raw.trim() : "";
}

export function getEntryThumbUrl(entry: Entry): string | null {
  const meta = parseEntryMetadata(entry.metadataJson);
  const candidate = meta.thumbUrl ?? meta.image ?? meta.icon;
  if (typeof candidate !== "string") return null;
  const trimmed = candidate.trim();
  if (!trimmed) return null;
  if (
    trimmed.startsWith("https://") ||
    trimmed.startsWith("http://") ||
    trimmed.startsWith("/") ||
    trimmed.startsWith("data:image/")
  ) {
    return trimmed;
  }
  return null;
}

export function getRarityBadgeClass(rarity: string): string {
  const normalized = rarity.toLowerCase();
  if (
    normalized.includes("légend") ||
    normalized.includes("legend") ||
    normalized.includes("myth")
  ) {
    return "border-plum/55 bg-plum/15 text-plum";
  }
  if (normalized.includes("rare") || normalized.includes("épique") || normalized.includes("epic")) {
    return "border-stellar/55 bg-stellar/15 text-stellar";
  }
  if (normalized.includes("peu commun") || normalized.includes("uncommon")) {
    return "border-bamboo/55 bg-celadon/35 text-bamboo";
  }
  return "border-border-subtle bg-ink-deep/45 text-parchment-muted";
}

function splitTokens(raw: string): string[] {
  return raw
    .split(/[,/;·|]+/)
    .map((part) => part.trim())
    .filter(Boolean);
}

function sortLocale(values: Iterable<string>): string[] {
  return Array.from(new Set(values)).sort((a, b) =>
    a.localeCompare(b, "fr", { sensitivity: "base" }),
  );
}

export function extractFilterOptions(entries: Entry[]): CompendiumFilterOptions {
  const seasons: string[] = [];
  const weathers: string[] = [];
  const timeWindows: string[] = [];
  const rarities: string[] = [];
  const zones: string[] = [];

  for (const entry of entries) {
    if (entry.season.trim()) {
      seasons.push(...splitTokens(entry.season));
    }
    if (entry.weather.trim()) {
      weathers.push(...splitTokens(entry.weather));
    }
    if (entry.timeWindow.trim()) {
      timeWindows.push(entry.timeWindow.trim());
    }
    const rarity = getEntryRarity(entry);
    if (rarity) {
      rarities.push(rarity);
    }
    const zone = entry.location.trim() || entry.region.trim();
    if (zone) {
      zones.push(zone);
    }
  }

  return {
    seasons: sortLocale(seasons),
    weathers: sortLocale(weathers),
    timeWindows: sortLocale(timeWindows),
    rarities: sortLocale(rarities),
    zones: sortLocale(zones),
  };
}

function matchesToken(field: string, selected: string): boolean {
  if (!selected) return true;
  return splitTokens(field).some(
    (token) => token.toLowerCase() === selected.toLowerCase(),
  );
}

export function filterEntries(
  entries: Entry[],
  filters: CompendiumFilters,
  strictCategory?: string,
): Entry[] {
  return entries
    .filter((entry) => {
      if (strictCategory && entry.category !== strictCategory) {
        return false;
      }
      if (filters.collection === "collected" && !entry.isCollected) {
        return false;
      }
      if (filters.collection === "missing" && entry.isCollected) {
        return false;
      }
      if (!matchesToken(entry.season, filters.season)) {
        return false;
      }
      if (!matchesToken(entry.weather, filters.weather)) {
        return false;
      }
      if (
        filters.timeWindow &&
        entry.timeWindow.trim().toLowerCase() !==
          filters.timeWindow.toLowerCase()
      ) {
        return false;
      }
      if (filters.rarity) {
        const rarity = getEntryRarity(entry);
        if (rarity.toLowerCase() !== filters.rarity.toLowerCase()) {
          return false;
        }
      }
      if (filters.zone) {
        const zone = (entry.location.trim() || entry.region.trim()).toLowerCase();
        if (zone !== filters.zone.toLowerCase()) {
          return false;
        }
      }
      return true;
    })
    .sort((a, b) =>
      (a.nameFr || a.nameEn).localeCompare(b.nameFr || b.nameEn, "fr", {
        sensitivity: "base",
      }),
    );
}

export function hasActiveFilters(filters: CompendiumFilters): boolean {
  return (
    filters.season !== "" ||
    filters.weather !== "" ||
    filters.timeWindow !== "" ||
    filters.rarity !== "" ||
    filters.zone !== "" ||
    filters.collection !== "all"
  );
}
