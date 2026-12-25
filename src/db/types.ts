export type EntryCategory =
  | "fish"
  | "bug"
  | "shore"
  | "neighbor"
  | "crop"
  | "recipe"
  | "item"
  | "zone"
  | "islet"
  | "custom_ai";

export interface Entry {
  id: string;
  category: EntryCategory;
  nameFr: string;
  nameEn: string;
  location: string;
  region: string;
  season: string;
  timeWindow: string;
  weather: string;
  sellPrice: number | null;
  metadataJson: string;
  sourceUrl: string;
  isUserVerified: boolean;
  isCollected: boolean;
  updatedAt: string;
}

export interface UpsertEntryInput {
  id: string;
  category: EntryCategory;
  nameFr: string;
  nameEn?: string;
  location?: string;
  region?: string;
  season?: string;
  timeWindow?: string;
  weather?: string;
  sellPrice?: number | null;
  metadataJson?: string;
  sourceUrl?: string;
  isUserVerified?: boolean;
  isCollected?: boolean;
  overwriteCollected?: boolean;
  updatedAt?: string;
}

export type MapCategory = "home" | "bazaar" | "islet" | "seasonal" | "custom";

export interface MapRecord {
  id: string;
  slug: string;
  name: string;
  category: MapCategory;
  imageSource: string;
  webEmbedUrl: string;
  width: number;
  height: number;
}

export interface UpsertMapInput {
  id: string;
  slug: string;
  name: string;
  category: MapCategory;
  imageSource?: string;
  webEmbedUrl?: string;
  width?: number;
  height?: number;
}

export interface MapPin {
  id: string;
  mapId: string;
  entryId: string | null;
  label: string;
  category: string;
  x: number;
  y: number;
  iconType: string;
  notes: string;
}

export interface UpsertMapPinInput {
  id: string;
  mapId: string;
  entryId?: string | null;
  label: string;
  category: string;
  x: number;
  y: number;
  iconType?: string;
  notes?: string;
}

export interface Note {
  id: string;
  title: string;
  content: string;
  isPinned: boolean;
  updatedAt: string;
}

export interface UpsertNoteInput {
  id: string;
  title: string;
  content?: string;
  isPinned?: boolean;
  updatedAt?: string;
}

export interface Task {
  id: string;
  title: string;
  isDaily: boolean;
  isDone: boolean;
  category: string;
  lastResetDate: string;
  sortOrder: number;
}

export interface UpsertTaskInput {
  id: string;
  title: string;
  isDaily?: boolean;
  isDone?: boolean;
  category?: string;
  lastResetDate?: string;
  sortOrder?: number;
}

export type SyncSourceStatus = "ok" | "partial" | "skipped" | "error";

export interface SyncProgress {
  source: string;
  status: string;
  processed: number;
  total: number;
}

export interface SyncSourceReport {
  source: string;
  status: SyncSourceStatus;
  count: number;
  message: string;
}

export interface SyncReport {
  sources: SyncSourceReport[];
  totalUpserted: number;
  syncedAt: string;
}
