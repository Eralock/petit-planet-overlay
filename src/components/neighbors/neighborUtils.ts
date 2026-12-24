import type { Entry } from "../../db/types";

export interface NeighborMetadata {
  species?: string;
  role?: string;
  galaxy?: string;
  birthday?: string;
  status?: string;
  favoriteGifts?: string[];
  signatureSet?: string;
  summary?: string;
  thumbUrl?: string;
  region?: string;
  location?: string;
}

export interface ZoneMetadata {
  category?: string;
  resources?: string[];
  critters?: string[];
  findsCount?: number;
  thumbUrl?: string;
  source?: string;
  sector?: string;
  region?: string;
  location?: string;
}

export type ZoneSectorId =
  | "planet"
  | "bazaar"
  | "hexia"
  | "taffeh"
  | "starsea";

export interface ZoneSectorMeta {
  id: ZoneSectorId;
  label: string;
  subtitle: string;
}

export const ZONE_SECTORS: readonly ZoneSectorMeta[] = [
  {
    id: "planet",
    label: "Planète Natale",
    subtitle: "Foyer, rivages et clairières principales",
  },
  {
    id: "bazaar",
    label: "Grand Bazar",
    subtitle: "Échoppes, places marchandes et échanges",
  },
  {
    id: "hexia",
    label: "Hexia",
    subtitle: "Région d'Hexia et biomes associés",
  },
  {
    id: "taffeh",
    label: "Taffeh",
    subtitle: "Région de Taffeh et zones désertiques",
  },
  {
    id: "starsea",
    label: "36 îlots Starsea",
    subtitle: "Archipel stellaire et expéditions en mer d'étoiles",
  },
] as const;

/**
 * Parse JSON string safely. Never throws; returns {} if invalid or non-object.
 */
export function safeParseJsonRecord(raw: string): Record<string, unknown> {
  if (!raw || raw.trim() === "") {
    return {};
  }
  try {
    const parsed: unknown = JSON.parse(raw);
    if (parsed !== null && typeof parsed === "object" && !Array.isArray(parsed)) {
      return parsed as Record<string, unknown>;
    }
  } catch {
    // JSON invalide ignoré
  }
  return {};
}

function getString(
  rec: Record<string, unknown>,
  ...keys: string[]
): string | undefined {
  for (const key of keys) {
    const val = rec[key];
    if (typeof val === "string") {
      const trimmed = val.trim();
      if (trimmed.length > 0) return trimmed;
    }
  }
  return undefined;
}

function getNumber(
  rec: Record<string, unknown>,
  ...keys: string[]
): number | undefined {
  for (const key of keys) {
    const val = rec[key];
    if (typeof val === "number" && Number.isFinite(val)) {
      return val;
    }
    if (typeof val === "string" && val.trim() !== "") {
      const parsed = Number(val.trim());
      if (Number.isFinite(parsed)) return parsed;
    }
  }
  return undefined;
}

function getStringArray(
  rec: Record<string, unknown>,
  ...keys: string[]
): string[] | undefined {
  for (const key of keys) {
    const val = rec[key];
    if (Array.isArray(val)) {
      const items = val
        .filter((item): item is string => typeof item === "string")
        .map((item) => item.trim())
        .filter(Boolean);
      if (items.length > 0) return items;
    }
    if (typeof val === "string" && val.trim() !== "") {
      const items = val
        .split(/[;,·|]+/)
        .map((item) => item.trim())
        .filter(Boolean);
      if (items.length > 0) return items;
    }
  }
  return undefined;
}

export function parseNeighborMetadata(entry: {
  metadataJson: string;
  region?: string;
  location?: string;
}): NeighborMetadata {
  const raw = safeParseJsonRecord(entry.metadataJson);

  return {
    species: getString(raw, "species", "espece", "Species"),
    role: getString(raw, "roleFr", "role", "Role"),
    galaxy: getString(raw, "galaxyFr", "galaxy", "Galaxy"),
    birthday: getString(raw, "birthday", "anniversaire", "Birthday"),
    status: getString(raw, "status", "Status"),
    favoriteGifts: getStringArray(
      raw,
      "favoriteGift",
      "favoriteGifts",
      "gifts",
      "cadeaux",
    ),
    signatureSet: getString(raw, "signatureSet"),
    summary: getString(raw, "summaryFr", "summary", "description", "notes"),
    thumbUrl: getString(raw, "thumbUrl", "image"),
    region: entry.region?.trim() || undefined,
    location: entry.location?.trim() || undefined,
  };
}

export function parseZoneMetadata(entry: {
  metadataJson: string;
  region?: string;
  location?: string;
}): ZoneMetadata {
  const raw = safeParseJsonRecord(entry.metadataJson);

  return {
    category: getString(raw, "category"),
    resources: getStringArray(raw, "resources", "primaryResources"),
    critters: getStringArray(raw, "critters", "spawns"),
    findsCount: getNumber(raw, "findsCount"),
    thumbUrl: getString(raw, "thumbUrl", "image"),
    source: getString(raw, "source"),
    sector: getString(raw, "sector", "region"),
    region: entry.region?.trim() || undefined,
    location: entry.location?.trim() || undefined,
  };
}

function monthNameToNumber(name: string): number {
  const map: Record<string, number> = {
    january: 1,
    jan: 1,
    janvier: 1,
    janv: 1,
    february: 2,
    feb: 2,
    fevrier: 2,
    février: 2,
    fevr: 2,
    févr: 2,
    march: 3,
    mar: 3,
    mars: 3,
    april: 4,
    apr: 4,
    avril: 4,
    avr: 4,
    may: 5,
    mai: 5,
    june: 6,
    jun: 6,
    juin: 6,
    july: 7,
    jul: 7,
    juillet: 7,
    juil: 7,
    august: 8,
    aug: 8,
    aout: 8,
    août: 8,
    september: 9,
    sep: 9,
    sept: 9,
    septembre: 9,
    october: 10,
    oct: 10,
    octobre: 10,
    november: 11,
    nov: 11,
    novembre: 11,
    december: 12,
    dec: 12,
    decembre: 12,
    décembre: 12,
    déc: 12,
  };
  return map[name.toLowerCase().replace(/\.$/, "")] ?? 0;
}

export interface BirthdayStatus {
  isToday: boolean;
  formatted: string;
  daysUntil: number | null;
}

export function isBirthdayToday(
  birthdayRaw: string | undefined,
  now: Date = new Date(),
): BirthdayStatus {
  if (!birthdayRaw || !birthdayRaw.trim()) {
    return { isToday: false, formatted: "", daysUntil: null };
  }

  const trimmed = birthdayRaw.trim();
  let month = 0;
  let day = 0;

  const isoMatch = trimmed.match(/^(\d{4})[-/](\d{1,2})[-/](\d{1,2})$/);
  const slashMatch = trimmed.match(/^(\d{1,2})[-/](\d{1,2})$/);
  const enMatch = trimmed.match(/^([A-Za-zÀ-ÿ.]+)\s+(\d{1,2})$/);
  const frMatch = trimmed.match(/^(\d{1,2})\s+([A-Za-zÀ-ÿ.]+)$/);

  if (isoMatch) {
    month = Number(isoMatch[2]);
    day = Number(isoMatch[3]);
  } else if (slashMatch) {
    const first = Number(slashMatch[1]);
    const second = Number(slashMatch[2]);
    if (first > 12) {
      day = first;
      month = second;
    } else if (second > 12) {
      month = first;
      day = second;
    } else {
      // Convention FR JJ/MM par défaut
      day = first;
      month = second;
    }
  } else if (enMatch) {
    month = monthNameToNumber(enMatch[1]);
    day = Number(enMatch[2]);
  } else if (frMatch) {
    day = Number(frMatch[1]);
    month = monthNameToNumber(frMatch[2]);
  }

  if (month < 1 || month > 12 || day < 1 || day > 31) {
    return { isToday: false, formatted: trimmed, daysUntil: null };
  }

  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const thisYear = new Date(now.getFullYear(), month - 1, day);
  if (
    thisYear.getMonth() !== month - 1 ||
    thisYear.getDate() !== day
  ) {
    return { isToday: false, formatted: trimmed, daysUntil: null };
  }

  const nextOccurrence =
    thisYear.getTime() < today.getTime()
      ? new Date(now.getFullYear() + 1, month - 1, day)
      : thisYear;

  const diffDays = Math.round(
    (nextOccurrence.getTime() - today.getTime()) / (1000 * 60 * 60 * 24),
  );

  const formatted = thisYear.toLocaleDateString("fr-FR", {
    day: "2-digit",
    month: "short",
  });

  return {
    isToday: diffDays === 0,
    formatted,
    daysUntil: diffDays,
  };
}

export function resolveZoneSector(
  entry: Entry,
  meta: ZoneMetadata,
): ZoneSectorId {
  const haystack = [
    entry.region,
    entry.location,
    entry.nameFr,
    entry.nameEn,
    meta.sector ?? "",
    meta.category ?? "",
    meta.source ?? "",
  ]
    .join(" ")
    .toLowerCase();

  if (haystack.includes("hexia")) return "hexia";
  if (haystack.includes("taffeh")) return "taffeh";
  if (haystack.includes("bazar") || haystack.includes("bazaar")) return "bazaar";
  if (
    haystack.includes("natale") ||
    haystack.includes("home") ||
    haystack.includes("planet")
  ) {
    return "planet";
  }
  if (
    entry.category === "islet" ||
    entry.id.startsWith("ink:islet:") ||
    haystack.includes("starsea") ||
    haystack.includes("îlot") ||
    haystack.includes("islet")
  ) {
    return "starsea";
  }
  return "planet";
}

export function extractZoneCrossSearchTerms(
  entry: Entry,
  meta: ZoneMetadata,
): string[] {
  const terms = new Set<string>();
  const addTokens = (raw?: string) => {
    if (!raw) return;
    for (const part of raw.split(/[,;/·|]+/)) {
      const cleaned = part.trim();
      if (cleaned.length >= 3) {
        terms.add(cleaned);
      }
    }
  };

  for (const item of meta.critters ?? []) {
    if (item.length >= 3) terms.add(item);
  }
  for (const res of meta.resources ?? []) {
    if (res.length >= 3) terms.add(res);
  }
  addTokens(entry.nameEn);
  addTokens(entry.nameFr);
  addTokens(entry.region);

  return Array.from(terms).slice(0, 6);
}
