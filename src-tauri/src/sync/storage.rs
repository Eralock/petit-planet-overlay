use std::time::{SystemTime, UNIX_EPOCH};

use rusqlite::{params, Connection};

use crate::db::queries;

use super::http::CachedHeaders;
use super::models::SyncedEntry;

pub const INITIAL_SEED_IDS: [&str; 5] = [
    "fish-celadon-carp",
    "fish-starlight-goby",
    "bug-plum-butterfly",
    "neighbor-milo",
    "islet-hexia-glade",
];

const EMBEDDED_SEED_CACHE: &str = include_str!("../../resources/seed_cache.json");

pub fn now_timestamp() -> String {
    let secs = SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map(|d| d.as_secs())
        .unwrap_or(0);
    format!("{secs}")
}

/// Upserts wiki entries in one atomic savepoint.
/// - Never overwrites rows where `is_user_verified = 1`.
/// - Never overwrites `is_collected` on existing rows.
pub fn upsert_synced_entries(
    conn: &Connection,
    entries: &[SyncedEntry],
    updated_at: &str,
) -> Result<usize, String> {
    if entries.is_empty() {
        return Ok(0);
    }

    conn.execute_batch("SAVEPOINT sync_upsert;")
        .map_err(|e| format!("Failed to begin sync savepoint: {e}"))?;

    let result = (|| -> Result<usize, String> {
        let mut stmt = conn
            .prepare(
                "INSERT INTO entries (
                    id, category, name_fr, name_en, location, region, season,
                    time_window, weather, sell_price, metadata_json, source_url,
                    is_user_verified, is_collected, updated_at
                ) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11, ?12, 0, 0, ?13)
                ON CONFLICT(id) DO UPDATE SET
                    category = excluded.category,
                    name_fr = excluded.name_fr,
                    name_en = excluded.name_en,
                    location = excluded.location,
                    region = excluded.region,
                    season = excluded.season,
                    time_window = excluded.time_window,
                    weather = excluded.weather,
                    sell_price = COALESCE(excluded.sell_price, entries.sell_price),
                    metadata_json = excluded.metadata_json,
                    source_url = excluded.source_url,
                    updated_at = excluded.updated_at
                WHERE entries.is_user_verified = 0",
            )
            .map_err(|e| format!("Failed to prepare sync upsert statement: {e}"))?;

        let mut affected = 0_usize;
        for entry in entries {
            let changed = stmt
                .execute(params![
                    entry.id,
                    entry.category,
                    entry.name_fr,
                    entry.name_en,
                    entry.location,
                    entry.region,
                    entry.season,
                    entry.time_window,
                    entry.weather,
                    entry.sell_price,
                    entry.metadata_json,
                    entry.source_url,
                    updated_at,
                ])
                .map_err(|e| format!("Failed to upsert synced entry '{}': {e}", entry.id))?;
            affected += changed;
        }
        Ok(affected)
    })();

    match result {
        Ok(count) => {
            conn.execute_batch("RELEASE SAVEPOINT sync_upsert;")
                .map_err(|e| format!("Failed to commit sync savepoint: {e}"))?;
            Ok(count)
        }
        Err(err) => {
            let _ = conn.execute_batch("ROLLBACK TO SAVEPOINT sync_upsert; RELEASE SAVEPOINT sync_upsert;");
            Err(err)
        }
    }
}

/// Removes the 5 initial fake seed entries once real synced data is present.
/// Preserves any seed entry that the user explicitly verified.
pub fn cleanup_initial_seed_entries(conn: &Connection) -> Result<usize, String> {
    let mut removed = 0_usize;
    for id in INITIAL_SEED_IDS {
        let changed = conn
            .execute(
                "DELETE FROM entries WHERE id = ?1 AND is_user_verified = 0",
                params![id],
            )
            .map_err(|e| format!("Failed to cleanup initial seed entry '{id}': {e}"))?;
        removed += changed;
    }
    Ok(removed)
}

pub fn has_synced_entries(conn: &Connection) -> Result<bool, String> {
    let exists: i64 = conn
        .query_row(
            "SELECT EXISTS(
                SELECT 1 FROM entries
                WHERE source_url != '' OR id LIKE 'guide:%' OR id LIKE 'fandom:%'
            )",
            [],
            |r| r.get(0),
        )
        .map_err(|e| format!("Failed to check synced entries: {e}"))?;
    Ok(exists != 0)
}

/// Loads the bundled offline `seed_cache.json` snapshot on first launch if no synced data exists yet.
pub fn load_seed_cache_if_needed(conn: &Connection) -> Result<usize, String> {
    if has_synced_entries(conn)? {
        return Ok(0);
    }

    let entries: Vec<SyncedEntry> = serde_json::from_str(EMBEDDED_SEED_CACHE)
        .map_err(|e| format!("Failed to parse bundled seed_cache.json: {e}"))?;
    if entries.is_empty() {
        return Ok(0);
    }

    let ts = now_timestamp();
    let count = upsert_synced_entries(conn, &entries, &ts)?;
    if count > 0 {
        cleanup_initial_seed_entries(conn)?;
        let _ = queries::set_setting(conn, "seed_cache_loaded_at", &ts);
    }
    Ok(count)
}

pub fn get_cache_headers(conn: &Connection, url: &str) -> Result<CachedHeaders, String> {
    let etag = queries::get_setting(conn, &format!("sync:etag:{url}"))?;
    let last_modified = queries::get_setting(conn, &format!("sync:last_modified:{url}"))?;
    Ok(CachedHeaders {
        etag,
        last_modified,
    })
}

pub fn save_cache_headers(
    conn: &Connection,
    url: &str,
    etag: Option<&str>,
    last_modified: Option<&str>,
) -> Result<(), String> {
    if let Some(val) = etag {
        queries::set_setting(conn, &format!("sync:etag:{url}"), val)?;
    }
    if let Some(val) = last_modified {
        queries::set_setting(conn, &format!("sync:last_modified:{url}"), val)?;
    }
    Ok(())
}
