use rusqlite::Connection;

pub fn seed_if_empty(conn: &Connection) -> Result<(), String> {
    let map_count: i64 = conn
        .query_row("SELECT COUNT(*) FROM maps", [], |r| r.get(0))
        .map_err(|e| format!("Failed to count maps: {e}"))?;

    let maps = [
        (
            "map-home",
            "home",
            "Planète Natale",
            "home",
            "https://img.petitplanet.guide/s_3v38401a1f3y61/launch-gameplay-planet.4ceb3d2042.webp",
            "https://petitplanet.eu/",
        ),
        (
            "map-bazaar",
            "bazaar",
            "Grand Bazar",
            "bazaar",
            "https://img.petitplanet.guide/s_3v38401a1f3y61/hub-starsea.0767603a1d.webp",
            "https://petitplanet.eu/",
        ),
        (
            "map-starsea-hexia",
            "starsea-hexia",
            "Mer Stellaire · Hexia",
            "islet",
            "https://img.petitplanet.guide/s_3v38401a1f3y61/galaxy-hexia.2d6ef8d05a.webp",
            "https://petitplanet.ink/database/islets/#s-hexia-zone-h83",
        ),
        (
            "map-starsea-taffeh",
            "starsea-taffeh",
            "Mer Stellaire · Taffeh",
            "islet",
            "https://img.petitplanet.guide/s_3v38401a1f3y61/galaxy-taffeh.317c3f2144.webp",
            "https://petitplanet.ink/database/islets/#s-taffeh-zone-t31",
        ),
        (
            "map-starsea-atlas",
            "starsea-atlas",
            "Mer Stellaire · Atlas Complet (36 Îlots)",
            "islet",
            "https://img.petitplanet.guide/s_3v38401a1f3y61/launch-gameplay-starsea.f2acac4023.webp",
            "https://petitplanet.ink/database/islets/",
        ),
        (
            "map-community-eu",
            "community-eu",
            "Carte Interactive Communautaire",
            "custom",
            "https://petitplanet.eu/images/og/islets-en.png",
            "https://petitplanet.eu/islets",
        ),
    ];

    if map_count == 0 {
        let mut stmt = conn
            .prepare(
                "INSERT INTO maps (id, slug, name, category, image_source, web_embed_url, width, height)
                 VALUES (?1, ?2, ?3, ?4, ?5, ?6, 1024, 1024)",
            )
            .map_err(|e| format!("Failed to prepare map seed: {e}"))?;

        for (id, slug, name, category, image_source, web_embed_url) in maps {
            stmt.execute(rusqlite::params![
                id,
                slug,
                name,
                category,
                image_source,
                web_embed_url
            ])
            .map_err(|e| format!("Failed to seed map {id}: {e}"))?;
        }
    } else {
        let mut insert_stmt = conn
            .prepare(
                "INSERT OR IGNORE INTO maps (id, slug, name, category, image_source, web_embed_url, width, height)
                 VALUES (?1, ?2, ?3, ?4, ?5, ?6, 1024, 1024)",
            )
            .map_err(|e| format!("Failed to prepare map backfill insert: {e}"))?;
        let mut update_img_stmt = conn
            .prepare("UPDATE maps SET image_source = ?2 WHERE id = ?1 AND image_source = ''")
            .map_err(|e| format!("Failed to prepare map image backfill: {e}"))?;
        let mut update_embed_stmt = conn
            .prepare("UPDATE maps SET web_embed_url = ?2 WHERE id = ?1 AND web_embed_url = ''")
            .map_err(|e| format!("Failed to prepare map embed backfill: {e}"))?;

        for (id, slug, name, category, image_source, web_embed_url) in maps {
            let _ = insert_stmt.execute(rusqlite::params![
                id,
                slug,
                name,
                category,
                image_source,
                web_embed_url
            ]);
            let _ = update_img_stmt.execute(rusqlite::params![id, image_source]);
            let _ = update_embed_stmt.execute(rusqlite::params![id, web_embed_url]);
        }
    }

    let entry_count: i64 = conn
        .query_row("SELECT COUNT(*) FROM entries", [], |r| r.get(0))
        .map_err(|e| format!("Failed to count entries: {e}"))?;

    if entry_count == 0 {
        let mut stmt = conn
            .prepare(
                "INSERT INTO entries (
                    id, category, name_fr, name_en, location, region, season,
                    time_window, weather, sell_price, metadata_json, source_url,
                    is_user_verified, is_collected, updated_at
                ) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11, '', 0, 0, ?12)",
            )
            .map_err(|e| format!("Failed to prepare entry seed: {e}"))?;

        let entries = [
            (
                "fish-celadon-carp",
                "fish",
                "Carpe Céladon",
                "Celadon Carp",
                "Rivière des Roseaux",
                "Planète Natale",
                "Toutes",
                "06:00 - 19:00",
                "Clair",
                Some(280_i64),
                r#"{"rarity":"commun","shadow":"moyenne"}"#,
                "2026-01-01T00:00:00Z",
            ),
            (
                "fish-starlight-goby",
                "fish",
                "Gobie Stellaire",
                "Starlight Goby",
                "Lagon d'Hexia",
                "Mer Stellaire · Hexia",
                "Été, Automne",
                "20:00 - 04:00",
                "Étoilé",
                Some(640_i64),
                r#"{"rarity":"rare","shadow":"petite"}"#,
                "2026-01-01T00:00:00Z",
            ),
            (
                "bug-plum-butterfly",
                "bug",
                "Papillon Prunier",
                "Plum Blossom Butterfly",
                "Verger de Bambou",
                "Planète Natale",
                "Printemps",
                "08:00 - 17:00",
                "Ensoleillé",
                Some(320_i64),
                r#"{"rarity":"peu commun","tool":"filet"}"#,
                "2026-01-01T00:00:00Z",
            ),
            (
                "neighbor-milo",
                "neighbor",
                "Milo le Botaniste",
                "Milo",
                "Serre du Coteau",
                "Planète Natale",
                "Toutes",
                "07:00 - 22:00",
                "Toutes",
                None,
                r#"{"favoriteGift":"Thé au jasmin","personality":"calme"}"#,
                "2026-01-01T00:00:00Z",
            ),
            (
                "islet-hexia-glade",
                "islet",
                "Clairière d'Hexia",
                "Hexia Glade",
                "Secteur Nord-Est",
                "Mer Stellaire · Hexia",
                "Toutes",
                "Toute la journée",
                "Toutes",
                None,
                r#"{"biome":"herbier","resources":["bambou argenté","lucioles"]}"#,
                "2026-01-01T00:00:00Z",
            ),
        ];

        for (
            id,
            category,
            name_fr,
            name_en,
            location,
            region,
            season,
            time_window,
            weather,
            sell_price,
            metadata_json,
            updated_at,
        ) in entries
        {
            stmt.execute(rusqlite::params![
                id,
                category,
                name_fr,
                name_en,
                location,
                region,
                season,
                time_window,
                weather,
                sell_price,
                metadata_json,
                updated_at
            ])
            .map_err(|e| format!("Failed to seed entry {id}: {e}"))?;
        }
    }

    let task_count: i64 = conn
        .query_row("SELECT COUNT(*) FROM tasks", [], |r| r.get(0))
        .map_err(|e| format!("Failed to count tasks: {e}"))?;

    if task_count == 0 {
        let mut stmt = conn
            .prepare(
                "INSERT INTO tasks (id, title, is_daily, is_done, category, last_reset_date)
                 VALUES (?1, ?2, 1, 0, ?3, '')",
            )
            .map_err(|e| format!("Failed to prepare task seed: {e}"))?;

        let tasks = [
            ("task-daily-water", "Arroser les parcelles botaniques", "garden"),
            ("task-daily-neighbors", "Saluer et offrir un cadeau aux voisins", "social"),
            ("task-daily-shore", "Inspecter les coquillages de la marée basse", "coast"),
        ];

        for (id, title, category) in tasks {
            stmt.execute(rusqlite::params![id, title, category])
                .map_err(|e| format!("Failed to seed task {id}: {e}"))?;
        }
    }

    Ok(())
}
