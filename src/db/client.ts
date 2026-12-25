import { invoke } from "@tauri-apps/api/core";
import { listen, type UnlistenFn } from "@tauri-apps/api/event";
import type {
  Entry,
  EntryCategory,
  MapPin,
  MapRecord,
  Note,
  SyncProgress,
  SyncReport,
  Task,
  UpsertEntryInput,
  UpsertMapInput,
  UpsertMapPinInput,
  UpsertNoteInput,
  UpsertTaskInput,
} from "./types";

export const dbClient = {
  searchAll(
    query: string,
    category?: EntryCategory,
    limit?: number,
  ): Promise<Entry[]> {
    return invoke<Entry[]>("search_all", {
      query,
      category: category ?? null,
      limit: limit ?? null,
    });
  },

  upsertEntry(entry: UpsertEntryInput): Promise<Entry> {
    return invoke<Entry>("upsert_entry", { entry });
  },

  toggleCollected(id: string): Promise<boolean> {
    return invoke<boolean>("toggle_collected", { id });
  },

  deleteEntry(id: string): Promise<boolean> {
    return invoke<boolean>("delete_entry", { id });
  },

  listMaps(): Promise<MapRecord[]> {
    return invoke<MapRecord[]>("list_maps");
  },

  upsertMap(map: UpsertMapInput): Promise<MapRecord> {
    return invoke<MapRecord>("upsert_map", { map });
  },

  deleteMap(id: string): Promise<boolean> {
    return invoke<boolean>("delete_map", { id });
  },

  listMapPins(mapId?: string): Promise<MapPin[]> {
    return invoke<MapPin[]>("list_map_pins", { mapId: mapId ?? null });
  },

  upsertMapPin(pin: UpsertMapPinInput): Promise<MapPin> {
    return invoke<MapPin>("upsert_map_pin", { pin });
  },

  deleteMapPin(id: string): Promise<boolean> {
    return invoke<boolean>("delete_map_pin", { id });
  },

  listNotes(): Promise<Note[]> {
    return invoke<Note[]>("list_notes");
  },

  upsertNote(note: UpsertNoteInput): Promise<Note> {
    return invoke<Note>("upsert_note", { note });
  },

  deleteNote(id: string): Promise<boolean> {
    return invoke<boolean>("delete_note", { id });
  },

  listTasks(): Promise<Task[]> {
    return invoke<Task[]>("list_tasks");
  },

  upsertTask(task: UpsertTaskInput): Promise<Task> {
    return invoke<Task>("upsert_task", { task });
  },

  toggleTaskDone(id: string): Promise<boolean> {
    return invoke<boolean>("toggle_task_done", { id });
  },

  deleteTask(id: string): Promise<boolean> {
    return invoke<boolean>("delete_task", { id });
  },

  resetDailyTasksIfNeeded(todayKey: string): Promise<number> {
    return invoke<number>("reset_daily_tasks_if_needed", { todayKey });
  },

  reorderTasks(ids: string[]): Promise<void> {
    return invoke<void>("reorder_tasks", { ids });
  },

  getSetting(key: string): Promise<string | null> {
    return invoke<string | null>("get_setting", { key });
  },

  setSetting(key: string, value: string): Promise<void> {
    return invoke<void>("set_setting", { key, value });
  },

  syncWikis(force?: boolean): Promise<SyncReport> {
    return invoke<SyncReport>("sync_wikis", { force: force ?? null });
  },

  onSyncProgress(
    handler: (progress: SyncProgress) => void,
  ): Promise<UnlistenFn> {
    return listen<SyncProgress>("sync-progress", (event) => {
      handler(event.payload);
    });
  },
};

export function syncWikis(force?: boolean): Promise<SyncReport> {
  return dbClient.syncWikis(force);
}

export function onSyncProgress(
  handler: (progress: SyncProgress) => void,
): Promise<UnlistenFn> {
  return dbClient.onSyncProgress(handler);
}
