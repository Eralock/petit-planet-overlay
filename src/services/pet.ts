import { invoke } from "@tauri-apps/api/core";
import { emit, listen, type UnlistenFn } from "@tauri-apps/api/event";
import { dbClient } from "../db/client";
import {
  DEFAULT_PET_SETTINGS,
  clampPetSettings,
  type PetBehavior,
  type PetSettings,
  type WorkArea,
} from "../components/pet/petStateMachine";

export const PET_SETTINGS_EVENT = "pet-settings-changed";
export const PET_FED_EVENT = "pet-fed";
export const PET_CARE_EVENT = "pet-care-changed";

export const PET_XP_PER_LEVEL = 100;
const HUNGER_DECAY_PER_HOUR = 3;
const FEED_HUNGER_GAIN = 25;
const FEED_XP_GAIN = 15;

export interface PetCareState {
  hunger: number;
  xp: number;
  level: number;
  treats: number;
  totalFed: number;
  lastFedAt: number;
  autoFeedOnTask: boolean;
  rewardedTaskKeys: string[];
}

export interface PetFedEventPayload {
  source: "task" | "manual";
  taskTitle?: string;
  hunger: number;
  level: number;
  leveledUp: boolean;
  treats: number;
}

export interface TaskPetRewardResult {
  rewarded: boolean;
  fed: boolean;
  treatsAdded: number;
  hunger: number;
  level: number;
  leveledUp: boolean;
  treats: number;
  care: PetCareState;
}

export interface ManualFeedResult {
  fed: boolean;
  hunger: number;
  level: number;
  leveledUp: boolean;
  treats: number;
  care: PetCareState;
}

const KEYS = {
  enabled: "pet.enabled",
  scale: "pet.scale",
  speed: "pet.speed",
  clickThrough: "pet.click_through",
  behavior: "pet.behavior",
  care: "pet.care",
} as const;

const LOCAL_STORAGE_KEY = "petit-planet-pet-settings-v1";
const CARE_LOCAL_STORAGE_KEY = "petit-planet-pet-care-v1";

export function getTodayDateKey(now: Date = new Date()): string {
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, "0");
  const d = String(now.getDate()).padStart(2, "0");
  return `${y}${m}${d}`;
}

export function createDefaultPetCare(nowMs: number = Date.now()): PetCareState {
  return {
    hunger: 80,
    xp: 0,
    level: 1,
    treats: 1,
    totalFed: 0,
    lastFedAt: nowMs,
    autoFeedOnTask: true,
    rewardedTaskKeys: [],
  };
}

function clampHunger(value: number): number {
  if (!Number.isFinite(value)) return 80;
  return Math.max(0, Math.min(100, Math.round(value)));
}

function normalizePetCare(
  raw: Partial<PetCareState> | null | undefined,
  nowMs: number = Date.now(),
): PetCareState {
  const base = createDefaultPetCare(nowMs);
  if (!raw || typeof raw !== "object") return base;

  const xp = Number.isFinite(raw.xp) ? Math.max(0, Math.floor(raw.xp!)) : base.xp;
  const level = Math.floor(xp / PET_XP_PER_LEVEL) + 1;
  const treats = Number.isFinite(raw.treats)
    ? Math.max(0, Math.floor(raw.treats!))
    : base.treats;
  const totalFed = Number.isFinite(raw.totalFed)
    ? Math.max(0, Math.floor(raw.totalFed!))
    : base.totalFed;
  const lastFedAt =
    Number.isFinite(raw.lastFedAt) && (raw.lastFedAt ?? 0) > 0
      ? raw.lastFedAt!
      : nowMs;
  const todayPrefix = `${getTodayDateKey(new Date(nowMs))}:`;
  const rewardedTaskKeys = Array.isArray(raw.rewardedTaskKeys)
    ? Array.from(
        new Set(
          raw.rewardedTaskKeys.filter(
            (k): k is string => typeof k === "string" && k.startsWith(todayPrefix),
          ),
        ),
      )
    : [];

  return {
    hunger: clampHunger(raw.hunger ?? base.hunger),
    xp,
    level,
    treats,
    totalFed,
    lastFedAt,
    autoFeedOnTask:
      typeof raw.autoFeedOnTask === "boolean"
        ? raw.autoFeedOnTask
        : base.autoFeedOnTask,
    rewardedTaskKeys,
  };
}

export function computeEffectiveHunger(
  care: Pick<PetCareState, "hunger" | "lastFedAt">,
  nowMs: number = Date.now(),
): number {
  const elapsedMs = Math.max(0, nowMs - care.lastFedAt);
  const elapsedHours = elapsedMs / 3_600_000;
  const decayed = care.hunger - elapsedHours * HUNGER_DECAY_PER_HOUR;
  return clampHunger(decayed);
}

function dispatchBrowserEvent<T>(name: string, detail: T): void {
  if (typeof window === "undefined") return;
  window.dispatchEvent(new CustomEvent<T>(name, { detail }));
}

export function isTauriRuntime(): boolean {
  return typeof window !== "undefined" && "__TAURI_INTERNALS__" in window;
}

function parseBool(raw: string | null, fallback: boolean): boolean {
  if (raw == null) return fallback;
  return raw === "true" || raw === "1";
}

function parseNumber(raw: string | null, fallback: number): number {
  if (raw == null) return fallback;
  const parsed = Number(raw);
  return Number.isFinite(parsed) ? parsed : fallback;
}

function parseBehavior(raw: string | null): PetBehavior {
  if (raw === "sit" || raw === "sleep") return raw;
  return "auto";
}

export async function loadPetSettings(): Promise<PetSettings> {
  if (!isTauriRuntime()) {
    try {
      const raw = window.localStorage.getItem(LOCAL_STORAGE_KEY);
      if (raw) {
        return clampPetSettings(JSON.parse(raw) as Partial<PetSettings>);
      }
    } catch {
      // ignore storage errors
    }
    return { ...DEFAULT_PET_SETTINGS };
  }

  const [enabledRaw, scaleRaw, speedRaw, clickRaw, behaviorRaw] =
    await Promise.all([
      dbClient.getSetting(KEYS.enabled).catch(() => null),
      dbClient.getSetting(KEYS.scale).catch(() => null),
      dbClient.getSetting(KEYS.speed).catch(() => null),
      dbClient.getSetting(KEYS.clickThrough).catch(() => null),
      dbClient.getSetting(KEYS.behavior).catch(() => null),
    ]);

  return clampPetSettings({
    enabled: parseBool(enabledRaw, DEFAULT_PET_SETTINGS.enabled),
    scale: parseNumber(scaleRaw, DEFAULT_PET_SETTINGS.scale),
    speed: parseNumber(speedRaw, DEFAULT_PET_SETTINGS.speed),
    clickThrough: parseBool(clickRaw, DEFAULT_PET_SETTINGS.clickThrough),
    behavior: parseBehavior(behaviorRaw),
  });
}

export async function savePetSettings(
  next: Partial<PetSettings>,
  previous?: PetSettings,
): Promise<PetSettings> {
  const clamped = clampPetSettings({ ...(previous ?? {}), ...next });

  if (!isTauriRuntime()) {
    try {
      window.localStorage.setItem(LOCAL_STORAGE_KEY, JSON.stringify(clamped));
    } catch {
      // ignore storage errors
    }
    return clamped;
  }

  await Promise.all([
    dbClient.setSetting(KEYS.enabled, String(clamped.enabled)),
    dbClient.setSetting(KEYS.scale, String(clamped.scale)),
    dbClient.setSetting(KEYS.speed, String(clamped.speed)),
    dbClient.setSetting(KEYS.clickThrough, String(clamped.clickThrough)),
    dbClient.setSetting(KEYS.behavior, clamped.behavior),
  ]);

  await setPetVisible(clamped.enabled).catch(() => undefined);
  await setPetClickThrough(clamped.clickThrough).catch(() => undefined);

  await emit(PET_SETTINGS_EVENT, clamped).catch(() => undefined);
  return clamped;
}

export function onPetSettingsChanged(
  handler: (settings: PetSettings) => void,
): Promise<UnlistenFn> {
  if (!isTauriRuntime()) {
    return Promise.resolve(() => undefined);
  }
  return listen<PetSettings>(PET_SETTINGS_EVENT, (event) => {
    handler(clampPetSettings(event.payload));
  });
}

export async function setPetVisible(visible: boolean): Promise<void> {
  if (!isTauriRuntime()) return;
  await invoke<void>("pet_set_visible", { visible });
}

export async function setPetPosition(x: number, y: number): Promise<void> {
  if (!isTauriRuntime()) return;
  await invoke<void>("pet_set_position", { x, y });
}

export interface PetDragResult {
  x: number;
  y: number;
  workArea: WorkArea;
}

export async function dragPetToCursor(
  grabOffsetX: number,
  grabOffsetY: number,
): Promise<PetDragResult | null> {
  if (!isTauriRuntime()) return null;
  const res = await invoke<{
    x: number;
    y: number;
    workArea: WorkArea & { scaleFactor?: number };
  }>("pet_drag_to_cursor", {
    grabOffsetX,
    grabOffsetY,
  });
  return {
    x: res.x,
    y: res.y,
    workArea: {
      x: res.workArea.x,
      y: res.workArea.y,
      width: res.workArea.width,
      height: res.workArea.height,
    },
  };
}

export async function getPetWorkArea(): Promise<WorkArea> {
  if (!isTauriRuntime()) {
    return {
      x: 0,
      y: 0,
      width: typeof window !== "undefined" ? window.innerWidth : 1280,
      height: typeof window !== "undefined" ? window.innerHeight : 720,
    };
  }
  const area = await invoke<WorkArea & { scaleFactor?: number }>(
    "pet_get_work_area",
  );
  return {
    x: area.x,
    y: area.y,
    width: area.width,
    height: area.height,
  };
}

export async function setPetClickThrough(enabled: boolean): Promise<void> {
  if (!isTauriRuntime()) return;
  await invoke<void>("pet_set_click_through", { enabled });
}

export async function setPetEasterEggFullscreen(
  active: boolean,
  restoreX: number,
  restoreY: number,
  restoreClickThrough: boolean,
): Promise<void> {
  if (!isTauriRuntime()) return;
  await invoke<void>("pet_set_easter_egg_fullscreen", {
    active,
    restoreX,
    restoreY,
    restoreClickThrough,
  });
}

async function loadRawPetCare(nowMs: number = Date.now()): Promise<PetCareState> {
  if (!isTauriRuntime()) {
    try {
      const raw = window.localStorage.getItem(CARE_LOCAL_STORAGE_KEY);
      if (raw) {
        return normalizePetCare(JSON.parse(raw) as Partial<PetCareState>, nowMs);
      }
    } catch {
      // ignore storage errors
    }
    return createDefaultPetCare(nowMs);
  }

  const raw = await dbClient.getSetting(KEYS.care).catch(() => null);
  if (!raw) return createDefaultPetCare(nowMs);
  try {
    return normalizePetCare(JSON.parse(raw) as Partial<PetCareState>, nowMs);
  } catch {
    return createDefaultPetCare(nowMs);
  }
}

export async function loadPetCare(nowMs: number = Date.now()): Promise<PetCareState> {
  const stored = await loadRawPetCare(nowMs);
  return {
    ...stored,
    hunger: computeEffectiveHunger(stored, nowMs),
  };
}

export async function savePetCare(
  next: Partial<PetCareState>,
  previous?: PetCareState,
): Promise<PetCareState> {
  const nowMs = Date.now();
  const base = previous ?? (await loadRawPetCare(nowMs));
  const merged = normalizePetCare({ ...base, ...next }, nowMs);

  if (!isTauriRuntime()) {
    try {
      window.localStorage.setItem(CARE_LOCAL_STORAGE_KEY, JSON.stringify(merged));
    } catch {
      // ignore storage errors
    }
    dispatchBrowserEvent(PET_CARE_EVENT, merged);
    return merged;
  }

  await dbClient.setSetting(KEYS.care, JSON.stringify(merged));
  await emit(PET_CARE_EVENT, merged).catch(() => undefined);
  return merged;
}

async function emitPetFed(payload: PetFedEventPayload): Promise<void> {
  if (!isTauriRuntime()) {
    dispatchBrowserEvent(PET_FED_EVENT, payload);
    return;
  }
  await emit(PET_FED_EVENT, payload).catch(() => undefined);
}

export async function rewardPetForTask(
  taskId: string,
  taskTitle: string,
): Promise<TaskPetRewardResult> {
  const nowMs = Date.now();
  const current = await loadPetCare(nowMs);
  const rewardKey = `${getTodayDateKey(new Date(nowMs))}:${taskId}`;

  if (current.rewardedTaskKeys.includes(rewardKey)) {
    return {
      rewarded: false,
      fed: false,
      treatsAdded: 0,
      hunger: current.hunger,
      level: current.level,
      leveledUp: false,
      treats: current.treats,
      care: current,
    };
  }

  const nextKeys = [...current.rewardedTaskKeys, rewardKey];

  if (current.autoFeedOnTask) {
    const nextHunger = clampHunger(current.hunger + FEED_HUNGER_GAIN);
    const nextXp = current.xp + FEED_XP_GAIN;
    const nextLevel = Math.floor(nextXp / PET_XP_PER_LEVEL) + 1;
    const leveledUp = nextLevel > current.level;

    const saved = await savePetCare(
      {
        hunger: nextHunger,
        xp: nextXp,
        level: nextLevel,
        totalFed: current.totalFed + 1,
        lastFedAt: nowMs,
        rewardedTaskKeys: nextKeys,
      },
      current,
    );

    await emitPetFed({
      source: "task",
      taskTitle,
      hunger: saved.hunger,
      level: saved.level,
      leveledUp,
      treats: saved.treats,
    });

    return {
      rewarded: true,
      fed: true,
      treatsAdded: 0,
      hunger: saved.hunger,
      level: saved.level,
      leveledUp,
      treats: saved.treats,
      care: saved,
    };
  }

  const saved = await savePetCare(
    {
      treats: current.treats + 1,
      rewardedTaskKeys: nextKeys,
    },
    current,
  );

  return {
    rewarded: true,
    fed: false,
    treatsAdded: 1,
    hunger: saved.hunger,
    level: saved.level,
    leveledUp: false,
    treats: saved.treats,
    care: saved,
  };
}

export async function feedPetManual(): Promise<ManualFeedResult> {
  const nowMs = Date.now();
  const current = await loadPetCare(nowMs);

  if (current.treats <= 0) {
    return {
      fed: false,
      hunger: current.hunger,
      level: current.level,
      leveledUp: false,
      treats: current.treats,
      care: current,
    };
  }

  const nextHunger = clampHunger(current.hunger + FEED_HUNGER_GAIN);
  const nextXp = current.xp + FEED_XP_GAIN;
  const nextLevel = Math.floor(nextXp / PET_XP_PER_LEVEL) + 1;
  const leveledUp = nextLevel > current.level;

  const saved = await savePetCare(
    {
      hunger: nextHunger,
      xp: nextXp,
      level: nextLevel,
      treats: current.treats - 1,
      totalFed: current.totalFed + 1,
      lastFedAt: nowMs,
    },
    current,
  );

  await emitPetFed({
    source: "manual",
    hunger: saved.hunger,
    level: saved.level,
    leveledUp,
    treats: saved.treats,
  });

  return {
    fed: true,
    hunger: saved.hunger,
    level: saved.level,
    leveledUp,
    treats: saved.treats,
    care: saved,
  };
}

export function onPetFed(
  handler: (payload: PetFedEventPayload) => void,
): Promise<UnlistenFn> {
  if (!isTauriRuntime()) {
    if (typeof window === "undefined") {
      return Promise.resolve(() => undefined);
    }
    const listener = (event: Event) => {
      const custom = event as CustomEvent<PetFedEventPayload>;
      if (custom.detail) handler(custom.detail);
    };
    window.addEventListener(PET_FED_EVENT, listener);
    return Promise.resolve(() =>
      window.removeEventListener(PET_FED_EVENT, listener),
    );
  }
  return listen<PetFedEventPayload>(PET_FED_EVENT, (event) => {
    if (event.payload) handler(event.payload);
  });
}

export function onPetCareChanged(
  handler: (care: PetCareState) => void,
): Promise<UnlistenFn> {
  if (!isTauriRuntime()) {
    if (typeof window === "undefined") {
      return Promise.resolve(() => undefined);
    }
    const listener = (event: Event) => {
      const custom = event as CustomEvent<PetCareState>;
      if (custom.detail) {
        const normalized = normalizePetCare(custom.detail);
        handler({
          ...normalized,
          hunger: computeEffectiveHunger(normalized),
        });
      }
    };
    window.addEventListener(PET_CARE_EVENT, listener);
    return Promise.resolve(() =>
      window.removeEventListener(PET_CARE_EVENT, listener),
    );
  }
  return listen<PetCareState>(PET_CARE_EVENT, (event) => {
    const normalized = normalizePetCare(event.payload);
    handler({
      ...normalized,
      hunger: computeEffectiveHunger(normalized),
    });
  });
}
