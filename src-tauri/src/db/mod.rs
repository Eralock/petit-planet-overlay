pub mod commands;
pub mod models;
pub mod queries;
pub mod schema;
pub mod seed;

use std::fs;
use std::path::Path;

use rusqlite::Connection;

pub fn init_db_at(path: &Path) -> Result<Connection, String> {
    if let Some(parent) = path.parent() {
        fs::create_dir_all(parent)
            .map_err(|e| format!("Failed to create database directory: {e}"))?;
    }

    let conn = Connection::open(path)
        .map_err(|e| format!("Failed to open SQLite database at {}: {e}", path.display()))?;

    conn.execute_batch(
        "PRAGMA journal_mode = WAL;
         PRAGMA foreign_keys = ON;
         PRAGMA synchronous = NORMAL;",
    )
    .map_err(|e| format!("Failed to configure SQLite PRAGMA: {e}"))?;

    schema::migrate(&conn)?;
    seed::seed_if_empty(&conn)?;
    crate::sync::storage::load_seed_cache_if_needed(&conn)?;
    queries::reclassify_misplaced_entries(&conn)?;

    Ok(conn)
}

#[cfg(test)]
pub fn init_in_memory() -> Result<Connection, String> {
    let conn = Connection::open_in_memory()
        .map_err(|e| format!("Failed to open in-memory SQLite database: {e}"))?;

    conn.execute_batch("PRAGMA foreign_keys = ON;")
        .map_err(|e| format!("Failed to enable foreign_keys: {e}"))?;

    schema::migrate(&conn)?;
    Ok(conn)
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::db::models::{UpsertEntryInput, UpsertMapInput, UpsertMapPinInput, UpsertTaskInput};

    fn sample_entry(id: &str, category: &str, name_fr: &str) -> UpsertEntryInput {
        UpsertEntryInput {
            id: id.to_string(),
            category: category.to_string(),
            name_fr: name_fr.to_string(),
            name_en: Some("Sample".to_string()),
            location: Some("Rivière Claire".to_string()),
            region: Some("Hexia".to_string()),
            season: Some("Printemps".to_string()),
            time_window: Some("08:00 - 18:00".to_string()),
            weather: Some("Clair".to_string()),
            sell_price: Some(150),
            metadata_json: Some(r#"{"note":"poisson rare"}"#.to_string()),
            source_url: None,
            is_user_verified: None,
            is_collected: None,
            overwrite_collected: None,
            updated_at: Some("2026-01-01".to_string()),
        }
    }

    #[test]
    fn fts5_search_and_triggers_work_with_special_chars() {
        let conn = init_in_memory().expect("in-memory db init");

        // Insert -> trigger entries_ai
        queries::upsert_entry(&conn, sample_entry("e1", "fish", "Truite Étoilée")).unwrap();
        queries::upsert_entry(&conn, sample_entry("e2", "bug", "Scarabée Doré")).unwrap();

        // Prefix + diacritics insensitive matching
        let res = queries::search_all(&conn, "truit", None, None).unwrap();
        assert_eq!(res.len(), 1);
        assert_eq!(res[0].id, "e1");

        // Special characters in user query must not crash FTS5
        let res_special = queries::search_all(&conn, "-truit: \"etoil\"*", None, None).unwrap();
        assert_eq!(res_special.len(), 1);
        assert_eq!(res_special[0].id, "e1");

        // FTS5 keywords / unbalanced parens must not cause syntax errors
        assert!(queries::search_all(&conn, "OR (AND) NOT \"\" NEAR:", None, None).is_ok());

        // Only punctuation returns empty cleanly without error
        let res_punct = queries::search_all(&conn, "---:\"\"*", None, None).unwrap();
        assert!(res_punct.is_empty());

        // Update -> trigger entries_au
        let mut updated = sample_entry("e1", "fish", "Saumon Astral");
        updated.location = Some("Cascade Céleste".to_string());
        queries::upsert_entry(&conn, updated).unwrap();

        assert!(queries::search_all(&conn, "truite", None, None).unwrap().is_empty());
        let res_new = queries::search_all(&conn, "cascad", Some("fish"), None).unwrap();
        assert_eq!(res_new.len(), 1);
        assert_eq!(res_new[0].name_fr, "Saumon Astral");

        // Delete -> trigger entries_ad
        assert!(queries::delete_entry(&conn, "e1").unwrap());
        assert!(queries::search_all(&conn, "saumon", None, None).unwrap().is_empty());
    }

    #[test]
    fn toggle_collected_and_upsert_preserves_collected_state() {
        let conn = init_in_memory().expect("in-memory db init");

        queries::upsert_entry(&conn, sample_entry("e1", "fish", "Carpe Céladon")).unwrap();

        let state1 = queries::toggle_collected(&conn, "e1").unwrap();
        assert!(state1);

        // Wiki update without overwrite_collected must keep is_collected = true
        let mut wiki_update = sample_entry("e1", "fish", "Carpe Céladon Royale");
        wiki_update.is_collected = Some(false);
        wiki_update.overwrite_collected = Some(false);
        let after_wiki = queries::upsert_entry(&conn, wiki_update).unwrap();
        assert!(after_wiki.is_collected);
        assert_eq!(after_wiki.name_fr, "Carpe Céladon Royale");

        // Explicit overwrite_collected = true updates it
        let mut explicit_update = sample_entry("e1", "fish", "Carpe Céladon Royale");
        explicit_update.is_collected = Some(false);
        explicit_update.overwrite_collected = Some(true);
        let after_explicit = queries::upsert_entry(&conn, explicit_update).unwrap();
        assert!(!after_explicit.is_collected);

        // Toggle back true then false
        assert!(queries::toggle_collected(&conn, "e1").unwrap());
        assert!(!queries::toggle_collected(&conn, "e1").unwrap());
    }

    #[test]
    fn map_pins_cascade_on_map_delete_and_set_null_on_entry_delete() {
        let conn = init_in_memory().expect("in-memory db init");

        queries::upsert_map(
            &conn,
            UpsertMapInput {
                id: "m1".to_string(),
                slug: "test-map".to_string(),
                name: "Carte Test".to_string(),
                category: "custom".to_string(),
                image_source: None,
                web_embed_url: None,
                width: None,
                height: None,
            },
        )
        .unwrap();

        queries::upsert_entry(&conn, sample_entry("e1", "fish", "Carpe")).unwrap();

        queries::upsert_map_pin(
            &conn,
            UpsertMapPinInput {
                id: "p1".to_string(),
                map_id: "m1".to_string(),
                entry_id: Some("e1".to_string()),
                label: "Spot Carpe".to_string(),
                category: "fish".to_string(),
                x: 0.42,
                y: 0.65,
                icon_type: None,
                notes: None,
            },
        )
        .unwrap();

        // Deleting entry sets entry_id to NULL on map_pins
        assert!(queries::delete_entry(&conn, "e1").unwrap());
        let pins = queries::list_map_pins(&conn, Some("m1")).unwrap();
        assert_eq!(pins.len(), 1);
        assert_eq!(pins[0].entry_id, None);

        // Deleting map cascades and removes its pins
        assert!(queries::delete_map(&conn, "m1").unwrap());
        let pins_after = queries::list_map_pins(&conn, None).unwrap();
        assert!(pins_after.is_empty());
    }

    #[test]
    fn daily_tasks_reset_and_seed_idempotency() {
        let conn = init_in_memory().expect("in-memory db init");

        seed::seed_if_empty(&conn).unwrap();
        seed::seed_if_empty(&conn).unwrap();

        assert_eq!(queries::list_maps(&conn).unwrap().len(), 4);
        assert_eq!(queries::search_all(&conn, "", None, None).unwrap().len(), 5);
        assert_eq!(queries::list_tasks(&conn).unwrap().len(), 3);

        // Add a non-daily completed task
        queries::upsert_task(
            &conn,
            UpsertTaskInput {
                id: "t-once".to_string(),
                title: "Construire le pont".to_string(),
                is_daily: Some(false),
                is_done: Some(true),
                category: Some("project".to_string()),
                last_reset_date: Some("2026-12-17".to_string()),
                sort_order: None,
            },
        )
        .unwrap();

        // Mark one daily task as done
        assert!(queries::toggle_task_done(&conn, "task-daily-water").unwrap());

        // Reset for 2026-12-18: only the 3 daily tasks are reset
        let reset_count = queries::reset_daily_tasks_if_needed(&conn, "2026-12-18").unwrap();
        assert_eq!(reset_count, 3);

        // Calling again on the same day resets 0 tasks
        let second_reset = queries::reset_daily_tasks_if_needed(&conn, "2026-12-18").unwrap();
        assert_eq!(second_reset, 0);

        let tasks = queries::list_tasks(&conn).unwrap();
        let daily_water = tasks.iter().find(|t| t.id == "task-daily-water").unwrap();
        assert!(!daily_water.is_done);
        assert_eq!(daily_water.last_reset_date, "2026-12-18");

        let one_off = tasks.iter().find(|t| t.id == "t-once").unwrap();
        assert!(one_off.is_done);

        // Settings roundtrip
        queries::set_setting(&conn, "theme", "botanical").unwrap();
        assert_eq!(
            queries::get_setting(&conn, "theme").unwrap(),
            Some("botanical".to_string())
        );
    }

    #[test]
    fn reclassify_misplaced_entries_moves_shore_and_preserves_bugs() {
        let conn = init_in_memory().expect("in-memory db init");

        let mut crab = sample_entry("guide:bug:blue-crab", "bug", "Blue Crab");
        crab.name_en = Some("Blue Crab".to_string());
        crab.location = Some("Intertidal Zone".to_string());
        crab.metadata_json = Some(r#"{"type":"Crustacean"}"#.to_string());
        queries::upsert_entry(&conn, crab).unwrap();

        let mut mantis_shrimp =
            sample_entry("guide:bug:keeltail-mantis-shrimp", "bug", "Keeltail Mantis Shrimp");
        mantis_shrimp.name_en = Some("Keeltail Mantis Shrimp".to_string());
        mantis_shrimp.location = Some("Intertidal Zone".to_string());
        queries::upsert_entry(&conn, mantis_shrimp).unwrap();

        let mut isopod = sample_entry("guide:bug:jupiter-isopod", "bug", "Jupiter Isopod");
        isopod.name_en = Some("Jupiter Isopod".to_string());
        isopod.location = Some("Ore".to_string());
        isopod.metadata_json = Some(r#"{"type":"Woodlouse"}"#.to_string());
        queries::upsert_entry(&conn, isopod).unwrap();

        let changed = queries::reclassify_misplaced_entries(&conn).unwrap();
        assert_eq!(changed, 2);

        // Idempotent second run
        assert_eq!(queries::reclassify_misplaced_entries(&conn).unwrap(), 0);

        let shores = queries::search_all(&conn, "", Some("shore"), None).unwrap();
        assert_eq!(shores.len(), 2);

        let bugs = queries::search_all(&conn, "", Some("bug"), None).unwrap();
        assert_eq!(bugs.len(), 1);
        assert_eq!(bugs[0].id, "guide:bug:jupiter-isopod");
    }
}
