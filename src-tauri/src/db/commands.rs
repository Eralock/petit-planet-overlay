use std::sync::Mutex;

use rusqlite::Connection;
use tauri::State;

use super::models::{
    Entry, MapPin, MapRecord, Note, Task, UpsertEntryInput, UpsertMapInput, UpsertMapPinInput,
    UpsertNoteInput, UpsertTaskInput,
};
use super::queries;

fn lock_db<'a>(state: &'a State<'_, Mutex<Connection>>) -> Result<std::sync::MutexGuard<'a, Connection>, String> {
    state
        .lock()
        .map_err(|_| "Database mutex poisoned".to_string())
}

#[tauri::command]
pub fn search_all(
    state: State<'_, Mutex<Connection>>,
    query: String,
    category: Option<String>,
    limit: Option<u32>,
) -> Result<Vec<Entry>, String> {
    let conn = lock_db(&state)?;
    queries::search_all(&conn, &query, category.as_deref(), limit)
}

#[tauri::command]
pub fn upsert_entry(
    state: State<'_, Mutex<Connection>>,
    entry: UpsertEntryInput,
) -> Result<Entry, String> {
    let conn = lock_db(&state)?;
    queries::upsert_entry(&conn, entry)
}

#[tauri::command]
pub fn toggle_collected(
    state: State<'_, Mutex<Connection>>,
    id: String,
) -> Result<bool, String> {
    let conn = lock_db(&state)?;
    queries::toggle_collected(&conn, &id)
}

#[tauri::command]
pub fn delete_entry(
    state: State<'_, Mutex<Connection>>,
    id: String,
) -> Result<bool, String> {
    let conn = lock_db(&state)?;
    queries::delete_entry(&conn, &id)
}

#[tauri::command]
pub fn list_maps(state: State<'_, Mutex<Connection>>) -> Result<Vec<MapRecord>, String> {
    let conn = lock_db(&state)?;
    queries::list_maps(&conn)
}

#[tauri::command]
pub fn upsert_map(
    state: State<'_, Mutex<Connection>>,
    map: UpsertMapInput,
) -> Result<MapRecord, String> {
    let conn = lock_db(&state)?;
    queries::upsert_map(&conn, map)
}

#[tauri::command]
pub fn delete_map(
    state: State<'_, Mutex<Connection>>,
    id: String,
) -> Result<bool, String> {
    let conn = lock_db(&state)?;
    queries::delete_map(&conn, &id)
}

#[tauri::command]
pub fn list_map_pins(
    state: State<'_, Mutex<Connection>>,
    map_id: Option<String>,
) -> Result<Vec<MapPin>, String> {
    let conn = lock_db(&state)?;
    queries::list_map_pins(&conn, map_id.as_deref())
}

#[tauri::command]
pub fn upsert_map_pin(
    state: State<'_, Mutex<Connection>>,
    pin: UpsertMapPinInput,
) -> Result<MapPin, String> {
    let conn = lock_db(&state)?;
    queries::upsert_map_pin(&conn, pin)
}

#[tauri::command]
pub fn delete_map_pin(
    state: State<'_, Mutex<Connection>>,
    id: String,
) -> Result<bool, String> {
    let conn = lock_db(&state)?;
    queries::delete_map_pin(&conn, &id)
}

#[tauri::command]
pub fn list_notes(state: State<'_, Mutex<Connection>>) -> Result<Vec<Note>, String> {
    let conn = lock_db(&state)?;
    queries::list_notes(&conn)
}

#[tauri::command]
pub fn upsert_note(
    state: State<'_, Mutex<Connection>>,
    note: UpsertNoteInput,
) -> Result<Note, String> {
    let conn = lock_db(&state)?;
    queries::upsert_note(&conn, note)
}

#[tauri::command]
pub fn delete_note(
    state: State<'_, Mutex<Connection>>,
    id: String,
) -> Result<bool, String> {
    let conn = lock_db(&state)?;
    queries::delete_note(&conn, &id)
}

#[tauri::command]
pub fn list_tasks(state: State<'_, Mutex<Connection>>) -> Result<Vec<Task>, String> {
    let conn = lock_db(&state)?;
    queries::list_tasks(&conn)
}

#[tauri::command]
pub fn upsert_task(
    state: State<'_, Mutex<Connection>>,
    task: UpsertTaskInput,
) -> Result<Task, String> {
    let conn = lock_db(&state)?;
    queries::upsert_task(&conn, task)
}

#[tauri::command]
pub fn toggle_task_done(
    state: State<'_, Mutex<Connection>>,
    id: String,
) -> Result<bool, String> {
    let conn = lock_db(&state)?;
    queries::toggle_task_done(&conn, &id)
}

#[tauri::command]
pub fn delete_task(
    state: State<'_, Mutex<Connection>>,
    id: String,
) -> Result<bool, String> {
    let conn = lock_db(&state)?;
    queries::delete_task(&conn, &id)
}

#[tauri::command]
pub fn reset_daily_tasks_if_needed(
    state: State<'_, Mutex<Connection>>,
    today_key: String,
) -> Result<u32, String> {
    let conn = lock_db(&state)?;
    queries::reset_daily_tasks_if_needed(&conn, &today_key)
}

#[tauri::command]
pub fn reorder_tasks(
    state: State<'_, Mutex<Connection>>,
    ids: Vec<String>,
) -> Result<(), String> {
    let conn = lock_db(&state)?;
    queries::reorder_tasks(&conn, ids)
}

#[tauri::command]
pub fn get_setting(
    state: State<'_, Mutex<Connection>>,
    key: String,
) -> Result<Option<String>, String> {
    let conn = lock_db(&state)?;
    queries::get_setting(&conn, &key)
}

#[tauri::command]
pub fn set_setting(
    state: State<'_, Mutex<Connection>>,
    key: String,
    value: String,
) -> Result<(), String> {
    let conn = lock_db(&state)?;
    queries::set_setting(&conn, &key, &value)
}
