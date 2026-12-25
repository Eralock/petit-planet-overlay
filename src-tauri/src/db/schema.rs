use rusqlite::Connection;

pub fn migrate(conn: &Connection) -> Result<(), String> {
    conn.execute_batch(
        "
        CREATE TABLE IF NOT EXISTS entries (
            id TEXT PRIMARY KEY,
            category TEXT NOT NULL CHECK (
                category IN (
                    'fish', 'bug', 'shore', 'neighbor', 'crop',
                    'recipe', 'item', 'zone', 'islet', 'custom_ai'
                )
            ),
            name_fr TEXT NOT NULL,
            name_en TEXT NOT NULL DEFAULT '',
            location TEXT DEFAULT '',
            region TEXT DEFAULT '',
            season TEXT DEFAULT '',
            time_window TEXT DEFAULT '',
            weather TEXT DEFAULT '',
            sell_price INTEGER,
            metadata_json TEXT DEFAULT '{}',
            source_url TEXT DEFAULT '',
            is_user_verified INTEGER NOT NULL DEFAULT 0,
            is_collected INTEGER NOT NULL DEFAULT 0,
            updated_at TEXT NOT NULL
        );

        CREATE INDEX IF NOT EXISTS idx_entries_category ON entries(category);

        CREATE VIRTUAL TABLE IF NOT EXISTS entries_fts USING fts5(
            name_fr,
            name_en,
            location,
            region,
            metadata_json,
            content='entries',
            content_rowid='rowid',
            tokenize='unicode61 remove_diacritics 2'
        );

        CREATE TRIGGER IF NOT EXISTS entries_ai AFTER INSERT ON entries BEGIN
            INSERT INTO entries_fts(rowid, name_fr, name_en, location, region, metadata_json)
            VALUES (new.rowid, new.name_fr, new.name_en, new.location, new.region, new.metadata_json);
        END;

        CREATE TRIGGER IF NOT EXISTS entries_ad AFTER DELETE ON entries BEGIN
            INSERT INTO entries_fts(entries_fts, rowid, name_fr, name_en, location, region, metadata_json)
            VALUES ('delete', old.rowid, old.name_fr, old.name_en, old.location, old.region, old.metadata_json);
        END;

        CREATE TRIGGER IF NOT EXISTS entries_au AFTER UPDATE ON entries BEGIN
            INSERT INTO entries_fts(entries_fts, rowid, name_fr, name_en, location, region, metadata_json)
            VALUES ('delete', old.rowid, old.name_fr, old.name_en, old.location, old.region, old.metadata_json);
            INSERT INTO entries_fts(rowid, name_fr, name_en, location, region, metadata_json)
            VALUES (new.rowid, new.name_fr, new.name_en, new.location, new.region, new.metadata_json);
        END;

        CREATE TABLE IF NOT EXISTS maps (
            id TEXT PRIMARY KEY,
            slug TEXT UNIQUE NOT NULL,
            name TEXT NOT NULL,
            category TEXT NOT NULL CHECK (
                category IN ('home', 'bazaar', 'islet', 'seasonal', 'custom')
            ),
            image_source TEXT DEFAULT '',
            web_embed_url TEXT DEFAULT '',
            width INTEGER DEFAULT 1024,
            height INTEGER DEFAULT 1024
        );

        CREATE TABLE IF NOT EXISTS map_pins (
            id TEXT PRIMARY KEY,
            map_id TEXT NOT NULL REFERENCES maps(id) ON DELETE CASCADE,
            entry_id TEXT REFERENCES entries(id) ON DELETE SET NULL,
            label TEXT NOT NULL,
            category TEXT NOT NULL,
            x REAL NOT NULL,
            y REAL NOT NULL,
            icon_type TEXT DEFAULT 'pin',
            notes TEXT DEFAULT ''
        );

        CREATE INDEX IF NOT EXISTS idx_map_pins_map_id ON map_pins(map_id);

        CREATE TABLE IF NOT EXISTS notes (
            id TEXT PRIMARY KEY,
            title TEXT NOT NULL,
            content TEXT NOT NULL DEFAULT '',
            is_pinned INTEGER NOT NULL DEFAULT 0,
            updated_at TEXT NOT NULL
        );

        CREATE TABLE IF NOT EXISTS tasks (
            id TEXT PRIMARY KEY,
            title TEXT NOT NULL,
            is_daily INTEGER NOT NULL DEFAULT 0,
            is_done INTEGER NOT NULL DEFAULT 0,
            category TEXT DEFAULT 'general',
            last_reset_date TEXT DEFAULT '',
            sort_order INTEGER NOT NULL DEFAULT 0
        );

        CREATE TABLE IF NOT EXISTS settings (
            key TEXT PRIMARY KEY,
            value TEXT NOT NULL
        );
        ",
    )
    .map_err(|e| format!("Database migration failed: {e}"))?;

    ensure_column(conn, "tasks", "sort_order", "INTEGER NOT NULL DEFAULT 0")
}

fn ensure_column(
    conn: &Connection,
    table: &str,
    column: &str,
    definition: &str,
) -> Result<(), String> {
    let pragma = format!("PRAGMA table_info({table})");
    let mut stmt = conn
        .prepare(&pragma)
        .map_err(|e| format!("Failed to inspect {table} schema: {e}"))?;
    let mut rows = stmt
        .query([])
        .map_err(|e| format!("Failed to query {table} schema: {e}"))?;

    while let Some(row) = rows
        .next()
        .map_err(|e| format!("Failed to read {table} schema row: {e}"))?
    {
        let name: String = row
            .get(1)
            .map_err(|e| format!("Failed to read column name: {e}"))?;
        if name == column {
            return Ok(());
        }
    }

    let alter = format!("ALTER TABLE {table} ADD COLUMN {column} {definition}");
    conn.execute(&alter, [])
        .map_err(|e| format!("Failed to add column {table}.{column}: {e}"))?;
    Ok(())
}
