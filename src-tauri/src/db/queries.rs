use std::time::{SystemTime, UNIX_EPOCH};

use rusqlite::{params, Connection, OptionalExtension, Row};

use super::models::{
    Entry, MapPin, MapRecord, Note, Task, UpsertEntryInput, UpsertMapInput, UpsertMapPinInput,
    UpsertNoteInput, UpsertTaskInput,
};

const DEFAULT_LIMIT: u32 = 50;
const MAX_LIMIT: u32 = 250;

fn current_timestamp() -> String {
    let secs = SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map(|d| d.as_secs())
        .unwrap_or(0);
    format!("{secs}")
}

/// Nettoie une requête utilisateur en tokens FTS5 sûrs avec prefix matching.
/// Élimine tous les opérateurs/caractères spéciaux (`-`, `:`, `"`, `*`, etc.).
pub fn sanitize_fts_query(raw: &str) -> Option<String> {
    let mut tokens = Vec::new();
    let mut current = String::new();

    for ch in raw.chars() {
        if ch.is_alphanumeric() {
            current.push(ch);
        } else if !current.is_empty() {
            tokens.push(format!("\"{current}\"*"));
            current.clear();
        }
    }

    if !current.is_empty() {
        tokens.push(format!("\"{current}\"*"));
    }

    if tokens.is_empty() {
        None
    } else {
        Some(tokens.join(" "))
    }
}

fn map_entry_row(row: &Row<'_>) -> rusqlite::Result<Entry> {
    Ok(Entry {
        id: row.get(0)?,
        category: row.get(1)?,
        name_fr: row.get(2)?,
        name_en: row.get(3)?,
        location: row.get(4)?,
        region: row.get(5)?,
        season: row.get(6)?,
        time_window: row.get(7)?,
        weather: row.get(8)?,
        sell_price: row.get(9)?,
        metadata_json: row.get(10)?,
        source_url: row.get(11)?,
        is_user_verified: row.get::<_, i64>(12)? != 0,
        is_collected: row.get::<_, i64>(13)? != 0,
        updated_at: row.get(14)?,
    })
}

fn get_entry_by_id(conn: &Connection, id: &str) -> Result<Entry, String> {
    conn.query_row(
        "SELECT id, category, name_fr, name_en, location, region, season,
                time_window, weather, sell_price, metadata_json, source_url,
                is_user_verified, is_collected, updated_at
         FROM entries
         WHERE id = ?1",
        params![id],
        map_entry_row,
    )
    .map_err(|e| format!("Failed to fetch entry '{id}': {e}"))
}

pub fn search_all(
    conn: &Connection,
    query: &str,
    category: Option<&str>,
    limit: Option<u32>,
) -> Result<Vec<Entry>, String> {
    let limit = limit.unwrap_or(DEFAULT_LIMIT).clamp(1, MAX_LIMIT) as i64;
    let trimmed = query.trim();
    let cat_filter = category.map(str::trim).filter(|c| !c.is_empty());

    if trimmed.is_empty() {
        return match cat_filter {
            Some(cat) => {
                let mut stmt = conn
                    .prepare(
                        "SELECT id, category, name_fr, name_en, location, region, season,
                                time_window, weather, sell_price, metadata_json, source_url,
                                is_user_verified, is_collected, updated_at
                         FROM entries
                         WHERE category = ?1
                         ORDER BY name_fr COLLATE NOCASE ASC
                         LIMIT ?2",
                    )
                    .map_err(|e| format!("Failed to prepare list entries query: {e}"))?;

                let rows = stmt
                    .query_map(params![cat, limit], map_entry_row)
                    .map_err(|e| format!("Failed to query entries by category: {e}"))?;

                rows.collect::<Result<Vec<_>, _>>()
                    .map_err(|e| format!("Failed to decode entries: {e}"))
            }
            None => {
                let mut stmt = conn
                    .prepare(
                        "SELECT id, category, name_fr, name_en, location, region, season,
                                time_window, weather, sell_price, metadata_json, source_url,
                                is_user_verified, is_collected, updated_at
                         FROM entries
                         ORDER BY category ASC, name_fr COLLATE NOCASE ASC
                         LIMIT ?1",
                    )
                    .map_err(|e| format!("Failed to prepare list all entries query: {e}"))?;

                let rows = stmt
                    .query_map(params![limit], map_entry_row)
                    .map_err(|e| format!("Failed to query all entries: {e}"))?;

                rows.collect::<Result<Vec<_>, _>>()
                    .map_err(|e| format!("Failed to decode entries: {e}"))
            }
        };
    }

    let Some(fts_query) = sanitize_fts_query(trimmed) else {
        return Ok(Vec::new());
    };

    match cat_filter {
        Some(cat) => {
            let mut stmt = conn
                .prepare(
                    "SELECT e.id, e.category, e.name_fr, e.name_en, e.location, e.region, e.season,
                            e.time_window, e.weather, e.sell_price, e.metadata_json, e.source_url,
                            e.is_user_verified, e.is_collected, e.updated_at
                     FROM entries e
                     JOIN entries_fts fts ON e.rowid = fts.rowid
                     WHERE entries_fts MATCH ?1 AND e.category = ?2
                     ORDER BY bm25(entries_fts), e.name_fr COLLATE NOCASE ASC
                     LIMIT ?3",
                )
                .map_err(|e| format!("Failed to prepare FTS category search: {e}"))?;

            let rows = stmt
                .query_map(params![fts_query, cat, limit], map_entry_row)
                .map_err(|e| format!("Failed to execute FTS category search: {e}"))?;

            rows.collect::<Result<Vec<_>, _>>()
                .map_err(|e| format!("Failed to decode FTS results: {e}"))
        }
        None => {
            let mut stmt = conn
                .prepare(
                    "SELECT e.id, e.category, e.name_fr, e.name_en, e.location, e.region, e.season,
                            e.time_window, e.weather, e.sell_price, e.metadata_json, e.source_url,
                            e.is_user_verified, e.is_collected, e.updated_at
                     FROM entries e
                     JOIN entries_fts fts ON e.rowid = fts.rowid
                     WHERE entries_fts MATCH ?1
                     ORDER BY bm25(entries_fts), e.name_fr COLLATE NOCASE ASC
                     LIMIT ?2",
                )
                .map_err(|e| format!("Failed to prepare FTS search: {e}"))?;

            let rows = stmt
                .query_map(params![fts_query, limit], map_entry_row)
                .map_err(|e| format!("Failed to execute FTS search: {e}"))?;

            rows.collect::<Result<Vec<_>, _>>()
                .map_err(|e| format!("Failed to decode FTS results: {e}"))
        }
    }
}

pub fn upsert_entry(conn: &Connection, input: UpsertEntryInput) -> Result<Entry, String> {
    let overwrite_collected = input.overwrite_collected.unwrap_or(false);
    let has_verified_override = input.is_user_verified.is_some();
    let is_user_verified_val = if input.is_user_verified.unwrap_or(false) {
        1_i64
    } else {
        0_i64
    };
    let is_collected_val = if input.is_collected.unwrap_or(false) {
        1_i64
    } else {
        0_i64
    };
    let updated_at = input.updated_at.unwrap_or_else(current_timestamp);

    conn.execute(
        "INSERT INTO entries (
            id, category, name_fr, name_en, location, region, season,
            time_window, weather, sell_price, metadata_json, source_url,
            is_user_verified, is_collected, updated_at
        ) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11, ?12, ?13, ?14, ?15)
        ON CONFLICT(id) DO UPDATE SET
            category = excluded.category,
            name_fr = excluded.name_fr,
            name_en = excluded.name_en,
            location = excluded.location,
            region = excluded.region,
            season = excluded.season,
            time_window = excluded.time_window,
            weather = excluded.weather,
            sell_price = excluded.sell_price,
            metadata_json = excluded.metadata_json,
            source_url = excluded.source_url,
            is_user_verified = CASE WHEN ?16 = 1 THEN excluded.is_user_verified ELSE entries.is_user_verified END,
            is_collected = CASE WHEN ?17 = 1 THEN excluded.is_collected ELSE entries.is_collected END,
            updated_at = excluded.updated_at",
        params![
            input.id,
            input.category,
            input.name_fr,
            input.name_en.unwrap_or_default(),
            input.location.unwrap_or_default(),
            input.region.unwrap_or_default(),
            input.season.unwrap_or_default(),
            input.time_window.unwrap_or_default(),
            input.weather.unwrap_or_default(),
            input.sell_price,
            input.metadata_json.unwrap_or_else(|| "{}".to_string()),
            input.source_url.unwrap_or_default(),
            is_user_verified_val,
            is_collected_val,
            updated_at,
            if has_verified_override { 1_i64 } else { 0_i64 },
            if overwrite_collected { 1_i64 } else { 0_i64 },
        ],
    )
    .map_err(|e| format!("Failed to upsert entry '{}': {e}", input.id))?;

    get_entry_by_id(conn, &input.id)
}

pub fn toggle_collected(conn: &Connection, id: &str) -> Result<bool, String> {
    let changed = conn
        .execute(
            "UPDATE entries
             SET is_collected = CASE WHEN is_collected = 0 THEN 1 ELSE 0 END
             WHERE id = ?1",
            params![id],
        )
        .map_err(|e| format!("Failed to toggle collected for '{id}': {e}"))?;

    if changed == 0 {
        return Err(format!("Entry '{id}' not found"));
    }

    let collected: i64 = conn
        .query_row(
            "SELECT is_collected FROM entries WHERE id = ?1",
            params![id],
            |row| row.get(0),
        )
        .map_err(|e| format!("Failed to read collected state for '{id}': {e}"))?;

    Ok(collected != 0)
}

pub fn delete_entry(conn: &Connection, id: &str) -> Result<bool, String> {
    let changed = conn
        .execute("DELETE FROM entries WHERE id = ?1", params![id])
        .map_err(|e| format!("Failed to delete entry '{id}': {e}"))?;
    Ok(changed > 0)
}

fn map_record_row(row: &Row<'_>) -> rusqlite::Result<MapRecord> {
    Ok(MapRecord {
        id: row.get(0)?,
        slug: row.get(1)?,
        name: row.get(2)?,
        category: row.get(3)?,
        image_source: row.get(4)?,
        web_embed_url: row.get(5)?,
        width: row.get(6)?,
        height: row.get(7)?,
    })
}

pub fn list_maps(conn: &Connection) -> Result<Vec<MapRecord>, String> {
    let mut stmt = conn
        .prepare(
            "SELECT id, slug, name, category, image_source, web_embed_url, width, height
             FROM maps
             ORDER BY category ASC, name COLLATE NOCASE ASC",
        )
        .map_err(|e| format!("Failed to prepare list_maps: {e}"))?;

    let rows = stmt
        .query_map([], map_record_row)
        .map_err(|e| format!("Failed to query maps: {e}"))?;

    rows.collect::<Result<Vec<_>, _>>()
        .map_err(|e| format!("Failed to decode maps: {e}"))
}

pub fn upsert_map(conn: &Connection, input: UpsertMapInput) -> Result<MapRecord, String> {
    conn.execute(
        "INSERT INTO maps (id, slug, name, category, image_source, web_embed_url, width, height)
         VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8)
         ON CONFLICT(id) DO UPDATE SET
            slug = excluded.slug,
            name = excluded.name,
            category = excluded.category,
            image_source = excluded.image_source,
            web_embed_url = excluded.web_embed_url,
            width = excluded.width,
            height = excluded.height",
        params![
            input.id,
            input.slug,
            input.name,
            input.category,
            input.image_source.unwrap_or_default(),
            input.web_embed_url.unwrap_or_default(),
            input.width.unwrap_or(1024),
            input.height.unwrap_or(1024),
        ],
    )
    .map_err(|e| format!("Failed to upsert map '{}': {e}", input.id))?;

    conn.query_row(
        "SELECT id, slug, name, category, image_source, web_embed_url, width, height
         FROM maps WHERE id = ?1",
        params![input.id],
        map_record_row,
    )
    .map_err(|e| format!("Failed to fetch map '{}': {e}", input.id))
}

pub fn delete_map(conn: &Connection, id: &str) -> Result<bool, String> {
    let changed = conn
        .execute("DELETE FROM maps WHERE id = ?1", params![id])
        .map_err(|e| format!("Failed to delete map '{id}': {e}"))?;
    Ok(changed > 0)
}

fn map_pin_row(row: &Row<'_>) -> rusqlite::Result<MapPin> {
    Ok(MapPin {
        id: row.get(0)?,
        map_id: row.get(1)?,
        entry_id: row.get(2)?,
        label: row.get(3)?,
        category: row.get(4)?,
        x: row.get(5)?,
        y: row.get(6)?,
        icon_type: row.get(7)?,
        notes: row.get(8)?,
    })
}

pub fn list_map_pins(conn: &Connection, map_id: Option<&str>) -> Result<Vec<MapPin>, String> {
    match map_id.map(str::trim).filter(|m| !m.is_empty()) {
        Some(id) => {
            let mut stmt = conn
                .prepare(
                    "SELECT id, map_id, entry_id, label, category, x, y, icon_type, notes
                     FROM map_pins
                     WHERE map_id = ?1
                     ORDER BY label COLLATE NOCASE ASC",
                )
                .map_err(|e| format!("Failed to prepare list_map_pins: {e}"))?;

            let rows = stmt
                .query_map(params![id], map_pin_row)
                .map_err(|e| format!("Failed to query map_pins: {e}"))?;

            rows.collect::<Result<Vec<_>, _>>()
                .map_err(|e| format!("Failed to decode map_pins: {e}"))
        }
        None => {
            let mut stmt = conn
                .prepare(
                    "SELECT id, map_id, entry_id, label, category, x, y, icon_type, notes
                     FROM map_pins
                     ORDER BY map_id ASC, label COLLATE NOCASE ASC",
                )
                .map_err(|e| format!("Failed to prepare list_map_pins: {e}"))?;

            let rows = stmt
                .query_map([], map_pin_row)
                .map_err(|e| format!("Failed to query map_pins: {e}"))?;

            rows.collect::<Result<Vec<_>, _>>()
                .map_err(|e| format!("Failed to decode map_pins: {e}"))
        }
    }
}

pub fn upsert_map_pin(conn: &Connection, input: UpsertMapPinInput) -> Result<MapPin, String> {
    conn.execute(
        "INSERT INTO map_pins (id, map_id, entry_id, label, category, x, y, icon_type, notes)
         VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9)
         ON CONFLICT(id) DO UPDATE SET
            map_id = excluded.map_id,
            entry_id = excluded.entry_id,
            label = excluded.label,
            category = excluded.category,
            x = excluded.x,
            y = excluded.y,
            icon_type = excluded.icon_type,
            notes = excluded.notes",
        params![
            input.id,
            input.map_id,
            input.entry_id,
            input.label,
            input.category,
            input.x,
            input.y,
            input.icon_type.unwrap_or_else(|| "pin".to_string()),
            input.notes.unwrap_or_default(),
        ],
    )
    .map_err(|e| format!("Failed to upsert map_pin '{}': {e}", input.id))?;

    conn.query_row(
        "SELECT id, map_id, entry_id, label, category, x, y, icon_type, notes
         FROM map_pins WHERE id = ?1",
        params![input.id],
        map_pin_row,
    )
    .map_err(|e| format!("Failed to fetch map_pin '{}': {e}", input.id))
}

pub fn delete_map_pin(conn: &Connection, id: &str) -> Result<bool, String> {
    let changed = conn
        .execute("DELETE FROM map_pins WHERE id = ?1", params![id])
        .map_err(|e| format!("Failed to delete map_pin '{id}': {e}"))?;
    Ok(changed > 0)
}

fn note_row(row: &Row<'_>) -> rusqlite::Result<Note> {
    Ok(Note {
        id: row.get(0)?,
        title: row.get(1)?,
        content: row.get(2)?,
        is_pinned: row.get::<_, i64>(3)? != 0,
        updated_at: row.get(4)?,
    })
}

pub fn list_notes(conn: &Connection) -> Result<Vec<Note>, String> {
    let mut stmt = conn
        .prepare(
            "SELECT id, title, content, is_pinned, updated_at
             FROM notes
             ORDER BY is_pinned DESC, updated_at DESC, title COLLATE NOCASE ASC",
        )
        .map_err(|e| format!("Failed to prepare list_notes: {e}"))?;

    let rows = stmt
        .query_map([], note_row)
        .map_err(|e| format!("Failed to query notes: {e}"))?;

    rows.collect::<Result<Vec<_>, _>>()
        .map_err(|e| format!("Failed to decode notes: {e}"))
}

pub fn upsert_note(conn: &Connection, input: UpsertNoteInput) -> Result<Note, String> {
    let is_pinned = if input.is_pinned.unwrap_or(false) {
        1_i64
    } else {
        0_i64
    };
    let updated_at = input.updated_at.unwrap_or_else(current_timestamp);

    conn.execute(
        "INSERT INTO notes (id, title, content, is_pinned, updated_at)
         VALUES (?1, ?2, ?3, ?4, ?5)
         ON CONFLICT(id) DO UPDATE SET
            title = excluded.title,
            content = excluded.content,
            is_pinned = excluded.is_pinned,
            updated_at = excluded.updated_at",
        params![
            input.id,
            input.title,
            input.content.unwrap_or_default(),
            is_pinned,
            updated_at,
        ],
    )
    .map_err(|e| format!("Failed to upsert note '{}': {e}", input.id))?;

    conn.query_row(
        "SELECT id, title, content, is_pinned, updated_at FROM notes WHERE id = ?1",
        params![input.id],
        note_row,
    )
    .map_err(|e| format!("Failed to fetch note '{}': {e}", input.id))
}

pub fn delete_note(conn: &Connection, id: &str) -> Result<bool, String> {
    let changed = conn
        .execute("DELETE FROM notes WHERE id = ?1", params![id])
        .map_err(|e| format!("Failed to delete note '{id}': {e}"))?;
    Ok(changed > 0)
}

fn task_row(row: &Row<'_>) -> rusqlite::Result<Task> {
    Ok(Task {
        id: row.get(0)?,
        title: row.get(1)?,
        is_daily: row.get::<_, i64>(2)? != 0,
        is_done: row.get::<_, i64>(3)? != 0,
        category: row.get(4)?,
        last_reset_date: row.get(5)?,
        sort_order: row.get(6)?,
    })
}

pub fn list_tasks(conn: &Connection) -> Result<Vec<Task>, String> {
    let mut stmt = conn
        .prepare(
            "SELECT id, title, is_daily, is_done, category, last_reset_date, sort_order
             FROM tasks
             ORDER BY is_done ASC, sort_order ASC, id ASC",
        )
        .map_err(|e| format!("Failed to prepare list_tasks: {e}"))?;

    let rows = stmt
        .query_map([], task_row)
        .map_err(|e| format!("Failed to query tasks: {e}"))?;

    rows.collect::<Result<Vec<_>, _>>()
        .map_err(|e| format!("Failed to decode tasks: {e}"))
}

pub fn upsert_task(conn: &Connection, input: UpsertTaskInput) -> Result<Task, String> {
    let is_daily = if input.is_daily.unwrap_or(false) {
        1_i64
    } else {
        0_i64
    };
    let is_done = if input.is_done.unwrap_or(false) {
        1_i64
    } else {
        0_i64
    };

    conn.execute(
        "INSERT INTO tasks (id, title, is_daily, is_done, category, last_reset_date, sort_order)
         VALUES (?1, ?2, ?3, ?4, ?5, ?6, COALESCE(?7, 0))
         ON CONFLICT(id) DO UPDATE SET
            title = excluded.title,
            is_daily = excluded.is_daily,
            is_done = excluded.is_done,
            category = excluded.category,
            last_reset_date = excluded.last_reset_date,
            sort_order = COALESCE(?7, tasks.sort_order)",
        params![
            input.id,
            input.title,
            is_daily,
            is_done,
            input.category.unwrap_or_else(|| "general".to_string()),
            input.last_reset_date.unwrap_or_default(),
            input.sort_order,
        ],
    )
    .map_err(|e| format!("Failed to upsert task '{}': {e}", input.id))?;

    conn.query_row(
        "SELECT id, title, is_daily, is_done, category, last_reset_date, sort_order FROM tasks WHERE id = ?1",
        params![input.id],
        task_row,
    )
    .map_err(|e| format!("Failed to fetch task '{}': {e}", input.id))
}

pub fn reorder_tasks(conn: &Connection, ids: Vec<String>) -> Result<(), String> {
    let tx = conn
        .unchecked_transaction()
        .map_err(|e| format!("Failed to start reorder_tasks transaction: {e}"))?;
    {
        let mut stmt = tx
            .prepare("UPDATE tasks SET sort_order = ?1 WHERE id = ?2")
            .map_err(|e| format!("Failed to prepare reorder_tasks: {e}"))?;
        for (idx, id) in ids.iter().enumerate() {
            stmt.execute(params![idx as i64, id])
                .map_err(|e| format!("Failed to update sort_order for '{id}': {e}"))?;
        }
    }
    tx.commit()
        .map_err(|e| format!("Failed to commit reorder_tasks: {e}"))
}

pub fn toggle_task_done(conn: &Connection, id: &str) -> Result<bool, String> {
    let changed = conn
        .execute(
            "UPDATE tasks
             SET is_done = CASE WHEN is_done = 0 THEN 1 ELSE 0 END
             WHERE id = ?1",
            params![id],
        )
        .map_err(|e| format!("Failed to toggle task '{id}': {e}"))?;

    if changed == 0 {
        return Err(format!("Task '{id}' not found"));
    }

    let done: i64 = conn
        .query_row(
            "SELECT is_done FROM tasks WHERE id = ?1",
            params![id],
            |row| row.get(0),
        )
        .map_err(|e| format!("Failed to read task state '{id}': {e}"))?;

    Ok(done != 0)
}

pub fn delete_task(conn: &Connection, id: &str) -> Result<bool, String> {
    let changed = conn
        .execute("DELETE FROM tasks WHERE id = ?1", params![id])
        .map_err(|e| format!("Failed to delete task '{id}': {e}"))?;
    Ok(changed > 0)
}

pub fn reset_daily_tasks_if_needed(conn: &Connection, today_key: &str) -> Result<u32, String> {
    let changed = conn
        .execute(
            "UPDATE tasks
             SET is_done = 0,
                 last_reset_date = ?1
             WHERE is_daily = 1 AND last_reset_date != ?1",
            params![today_key],
        )
        .map_err(|e| format!("Failed to reset daily tasks: {e}"))?;

    Ok(changed as u32)
}

pub fn get_setting(conn: &Connection, key: &str) -> Result<Option<String>, String> {
    conn.query_row(
        "SELECT value FROM settings WHERE key = ?1",
        params![key],
        |row| row.get(0),
    )
    .optional()
    .map_err(|e| format!("Failed to get setting '{key}': {e}"))
}

pub fn set_setting(conn: &Connection, key: &str, value: &str) -> Result<(), String> {
    conn.execute(
        "INSERT INTO settings (key, value) VALUES (?1, ?2)
         ON CONFLICT(key) DO UPDATE SET value = excluded.value",
        params![key, value],
    )
    .map_err(|e| format!("Failed to set setting '{key}': {e}"))?;
    Ok(())
}

/// Idempotent startup migration that fixes misplaced wildlife entries (`fish` / `bug` / `shore`)
/// already stored in SQLite and rebuilds the FTS5 index if any rows changed.
pub fn reclassify_misplaced_entries(conn: &Connection) -> Result<usize, String> {
    let mut stmt = conn
        .prepare(
            "SELECT id, category, name_fr, name_en, location, metadata_json
             FROM entries
             WHERE category IN ('fish', 'bug', 'shore')",
        )
        .map_err(|e| format!("Failed to prepare wildlife reclassification query: {e}"))?;

    let rows = stmt
        .query_map([], |row| {
            Ok((
                row.get::<_, String>(0)?,
                row.get::<_, String>(1)?,
                row.get::<_, String>(2)?,
                row.get::<_, String>(3)?,
                row.get::<_, String>(4)?,
                row.get::<_, String>(5)?,
            ))
        })
        .map_err(|e| format!("Failed to query wildlife entries: {e}"))?;

    let mut updates: Vec<(String, &'static str)> = Vec::new();
    for row in rows {
        let (id, category, name_fr, name_en, location, metadata_json) =
            row.map_err(|e| format!("Failed to read wildlife entry: {e}"))?;
        let next_category = crate::sync::parsers::classify_wildlife_category(
            &category,
            &name_fr,
            &name_en,
            &location,
            &metadata_json,
        );
        if next_category != category {
            updates.push((id, next_category));
        }
    }
    drop(stmt);

    if updates.is_empty() {
        return Ok(0);
    }

    let mut update_stmt = conn
        .prepare("UPDATE entries SET category = ?1 WHERE id = ?2")
        .map_err(|e| format!("Failed to prepare wildlife category update: {e}"))?;

    for (id, next_category) in &updates {
        update_stmt
            .execute(params![next_category, id])
            .map_err(|e| format!("Failed to reclassify entry '{id}': {e}"))?;
    }
    drop(update_stmt);

    conn.execute("INSERT INTO entries_fts(entries_fts) VALUES('rebuild')", [])
        .map_err(|e| format!("Failed to rebuild FTS5 after reclassification: {e}"))?;

    Ok(updates.len())
}
