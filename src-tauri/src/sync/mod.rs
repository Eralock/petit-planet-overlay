pub mod http;
pub mod models;
pub mod parsers;
pub mod storage;

use std::collections::HashMap;
use std::sync::Mutex;

use rusqlite::Connection;
use tauri::{AppHandle, Emitter, State};

use crate::db::queries;

use self::http::{CachedHeaders, FetchOutcome, SyncHttpClient};
use self::models::{SyncProgress, SyncReport, SyncSourceReport, SyncedEntry};
use self::parsers::{
    deduplicate_entries, enrich_entries_with_fr_titles, enrich_neighbors_with_fr,
    parse_fandom_allpages, parse_fandom_fr_allpages, parse_fandom_fr_gallery, parse_fr_neighbors,
    parse_guide_table, parse_petitplanet_ink_islets, parse_petitplanetdex_wildlife,
    parse_planettender_list, FrNeighborInfo,
};
use self::storage::{
    cleanup_initial_seed_entries, get_cache_headers, now_timestamp, save_cache_headers,
    upsert_synced_entries,
};

struct GuideSource {
    id: &'static str,
    category: &'static str,
    url: &'static str,
}

const GUIDE_SOURCES: &[GuideSource] = &[
    GuideSource {
        id: "guide:fish",
        category: "fish",
        url: "https://petitplanet.guide/wiki/fish",
    },
    GuideSource {
        id: "guide:bugs",
        category: "bug",
        url: "https://petitplanet.guide/wiki/bugs",
    },
    GuideSource {
        id: "guide:shore",
        category: "shore",
        url: "https://petitplanet.guide/wiki/shore-dwellers",
    },
    GuideSource {
        id: "guide:neighbors",
        category: "neighbor",
        url: "https://petitplanet.guide/wiki/neighbors",
    },
    GuideSource {
        id: "guide:crops",
        category: "crop",
        url: "https://petitplanet.guide/wiki/crops",
    },
    GuideSource {
        id: "guide:recipes",
        category: "recipe",
        url: "https://petitplanet.guide/wiki/cooking-recipes",
    },
    GuideSource {
        id: "guide:islets",
        category: "islet",
        url: "https://petitplanet.guide/wiki/islets",
    },
];

const PLANETTENDER_SOURCES: &[GuideSource] = &[
    GuideSource {
        id: "planettender:recipes",
        category: "recipe",
        url: "https://planettender.com/recipes",
    },
    GuideSource {
        id: "planettender:furniture",
        category: "furniture",
        url: "https://planettender.com/furniture",
    },
    GuideSource {
        id: "planettender:neighbors",
        category: "neighbor",
        url: "https://planettender.com/neighbors",
    },
];

const FANDOM_FR_GALLERY_SOURCES: &[GuideSource] = &[
    GuideSource {
        id: "fandom-fr:fish",
        category: "fish",
        url: "https://petit-planet-fr.fandom.com/fr/wiki/Poissons",
    },
    GuideSource {
        id: "fandom-fr:bugs",
        category: "bug",
        url: "https://petit-planet-fr.fandom.com/fr/wiki/Insectes",
    },
    GuideSource {
        id: "fandom-fr:shore",
        category: "shore",
        url: "https://petit-planet-fr.fandom.com/fr/wiki/Rivagiers",
    },
];

const FR_NEIGHBORS_URL: &str = "https://petitplanetinfo.wiki/fr/players/all-neighbors/";
const DEX_WILDLIFE_URL: &str = "https://petitplanetdex.com/guides/wildlife";
const INK_ISLETS_URL: &str = "https://petitplanet.ink/database/islets/";
const FANDOM_FR_ALLPAGES_URL: &str =
    "https://petit-planet-fr.fandom.com/fr/api.php?action=query&list=allpages&aplimit=500&format=json";
const FANDOM_ALLPAGES_URL: &str =
    "https://petit-planet.fandom.com/api.php?action=query&list=allpages&aplimit=50&format=json";

fn emit_progress(app: &AppHandle, source: &str, status: &str, processed: usize, total: usize) {
    let _ = app.emit(
        "sync-progress",
        SyncProgress {
            source: source.to_string(),
            status: status.to_string(),
            processed,
            total,
        },
    );
}

fn read_cached_headers(
    state: &State<'_, Mutex<Connection>>,
    url: &str,
) -> Result<CachedHeaders, String> {
    let conn = state
        .lock()
        .map_err(|_| "Database mutex poisoned".to_string())?;
    get_cache_headers(&conn, url)
}

#[tauri::command]
pub async fn sync_wikis(
    app: AppHandle,
    state: State<'_, Mutex<Connection>>,
    force: Option<bool>,
) -> Result<SyncReport, String> {
    let force = force.unwrap_or(false);
    let mut http = SyncHttpClient::new()?;
    let synced_at = now_timestamp();

    // Total steps: FR neighbors + Fandom FR allpages + guide + dex + planettender + ink + fandom FR galleries + fandom EN
    let total_sources =
        GUIDE_SOURCES.len() + PLANETTENDER_SOURCES.len() + FANDOM_FR_GALLERY_SOURCES.len() + 5;
    let mut processed = 0_usize;
    let mut total_upserted = 0_usize;
    let mut reports: Vec<SyncSourceReport> = Vec::with_capacity(total_sources);
    let mut collected_entries: Vec<SyncedEntry> = Vec::new();
    let mut pending_cache_headers: Vec<(&str, Option<String>, Option<String>)> = Vec::new();

    // 1. Fetch optional FR neighbor enrichment first so neighbor entries can merge it immediately.
    let fr_source_id = "petitplanetinfo:fr-neighbors";
    emit_progress(&app, fr_source_id, "fetching", processed, total_sources);
    let fr_cached = read_cached_headers(&state, FR_NEIGHBORS_URL)?;
    let mut fr_neighbors: HashMap<String, FrNeighborInfo> = HashMap::new();
    let fr_report = match http
        .fetch_conditional(FR_NEIGHBORS_URL, &fr_cached, force)
        .await
    {
        FetchOutcome::Fetched {
            body,
            etag,
            last_modified,
        } => {
            fr_neighbors = parse_fr_neighbors(&body);
            if let Ok(conn) = state.lock() {
                let _ = save_cache_headers(
                    &conn,
                    FR_NEIGHBORS_URL,
                    etag.as_deref(),
                    last_modified.as_deref(),
                );
            }
            if fr_neighbors.is_empty() {
                SyncSourceReport {
                    source: fr_source_id.to_string(),
                    status: "partial".to_string(),
                    count: 0,
                    message: "Aucun voisin FR détecté sur la page".to_string(),
                }
            } else {
                SyncSourceReport {
                    source: fr_source_id.to_string(),
                    status: "ok".to_string(),
                    count: fr_neighbors.len(),
                    message: format!("{} voisins FR indexés", fr_neighbors.len()),
                }
            }
        }
        FetchOutcome::NotModified => SyncSourceReport {
            source: fr_source_id.to_string(),
            status: "skipped".to_string(),
            count: 0,
            message: "Non modifié (304)".to_string(),
        },
        FetchOutcome::Unavailable { reason, .. } => SyncSourceReport {
            source: fr_source_id.to_string(),
            status: "error".to_string(),
            count: 0,
            message: reason,
        },
    };
    processed += 1;
    emit_progress(&app, fr_source_id, &fr_report.status, processed, total_sources);
    reports.push(fr_report);

    // 1b. Fetch Fandom FR allpages index for French name enrichment (silent fallback).
    let fandom_fr_api_id = "fandom-fr:allpages";
    emit_progress(&app, fandom_fr_api_id, "fetching", processed, total_sources);
    let fandom_fr_cached = read_cached_headers(&state, FANDOM_FR_ALLPAGES_URL)?;
    let mut fr_titles: HashMap<String, String> = HashMap::new();
    let fandom_fr_api_report = match http
        .fetch_conditional(FANDOM_FR_ALLPAGES_URL, &fandom_fr_cached, force)
        .await
    {
        FetchOutcome::Fetched {
            body,
            etag,
            last_modified,
        } => {
            fr_titles = parse_fandom_fr_allpages(&body);
            if let Ok(conn) = state.lock() {
                let _ = save_cache_headers(
                    &conn,
                    FANDOM_FR_ALLPAGES_URL,
                    etag.as_deref(),
                    last_modified.as_deref(),
                );
            }
            if fr_titles.is_empty() {
                SyncSourceReport {
                    source: fandom_fr_api_id.to_string(),
                    status: "partial".to_string(),
                    count: 0,
                    message: "Index Fandom FR vide ou indisponible".to_string(),
                }
            } else {
                SyncSourceReport {
                    source: fandom_fr_api_id.to_string(),
                    status: "ok".to_string(),
                    count: fr_titles.len(),
                    message: format!("{} titres FR indexés", fr_titles.len()),
                }
            }
        }
        FetchOutcome::NotModified => SyncSourceReport {
            source: fandom_fr_api_id.to_string(),
            status: "skipped".to_string(),
            count: 0,
            message: "Non modifié (304)".to_string(),
        },
        FetchOutcome::Unavailable { reason, .. } => SyncSourceReport {
            source: fandom_fr_api_id.to_string(),
            status: "error".to_string(),
            count: 0,
            message: reason,
        },
    };
    processed += 1;
    emit_progress(
        &app,
        fandom_fr_api_id,
        &fandom_fr_api_report.status,
        processed,
        total_sources,
    );
    reports.push(fandom_fr_api_report);

    // 2. Sync all petitplanet.guide database tables.
    for src in GUIDE_SOURCES {
        emit_progress(&app, src.id, "fetching", processed, total_sources);
        let cached = read_cached_headers(&state, src.url)?;
        let report = match http.fetch_conditional(src.url, &cached, force).await {
            FetchOutcome::Fetched {
                body,
                etag,
                last_modified,
            } => {
                let entries = parse_guide_table(&body, src.category, src.url);
                if entries.is_empty() {
                    SyncSourceReport {
                        source: src.id.to_string(),
                        status: "partial".to_string(),
                        count: 0,
                        message: "Table HTML vide ou structure modifiée".to_string(),
                    }
                } else {
                    let count = entries.len();
                    collected_entries.extend(entries);
                    pending_cache_headers.push((src.url, etag, last_modified));
                    SyncSourceReport {
                        source: src.id.to_string(),
                        status: "ok".to_string(),
                        count,
                        message: format!("{count} entrées parsées"),
                    }
                }
            }
            FetchOutcome::NotModified => SyncSourceReport {
                source: src.id.to_string(),
                status: "skipped".to_string(),
                count: 0,
                message: "Non modifié (304)".to_string(),
            },
            FetchOutcome::Unavailable { reason, .. } => SyncSourceReport {
                source: src.id.to_string(),
                status: "error".to_string(),
                count: 0,
                message: reason,
            },
        };

        processed += 1;
        emit_progress(&app, src.id, &report.status, processed, total_sources);
        reports.push(report);
    }

    // 3. Sync petitplanetdex.com wildlife (fish, bugs, shore-dwellers & museum sets).
    let dex_source_id = "petitplanetdex:wildlife";
    emit_progress(&app, dex_source_id, "fetching", processed, total_sources);
    let dex_cached = read_cached_headers(&state, DEX_WILDLIFE_URL)?;
    let dex_report = match http
        .fetch_conditional(DEX_WILDLIFE_URL, &dex_cached, force)
        .await
    {
        FetchOutcome::Fetched {
            body,
            etag,
            last_modified,
        } => {
            let entries = parse_petitplanetdex_wildlife(&body, DEX_WILDLIFE_URL);
            if entries.is_empty() {
                SyncSourceReport {
                    source: dex_source_id.to_string(),
                    status: "partial".to_string(),
                    count: 0,
                    message: "Structure petitplanetdex modifiée (fallback silencieux)".to_string(),
                }
            } else {
                let count = entries.len();
                collected_entries.extend(entries);
                pending_cache_headers.push((DEX_WILDLIFE_URL, etag, last_modified));
                SyncSourceReport {
                    source: dex_source_id.to_string(),
                    status: "ok".to_string(),
                    count,
                    message: format!("{count} créatures/sets parsés"),
                }
            }
        }
        FetchOutcome::NotModified => SyncSourceReport {
            source: dex_source_id.to_string(),
            status: "skipped".to_string(),
            count: 0,
            message: "Non modifié (304)".to_string(),
        },
        FetchOutcome::Unavailable { reason, .. } => SyncSourceReport {
            source: dex_source_id.to_string(),
            status: "error".to_string(),
            count: 0,
            message: reason,
        },
    };
    processed += 1;
    emit_progress(&app, dex_source_id, &dex_report.status, processed, total_sources);
    reports.push(dex_report);

    // 4. Sync planettender.com (recipes, furniture, neighbors/gifts).
    for src in PLANETTENDER_SOURCES {
        emit_progress(&app, src.id, "fetching", processed, total_sources);
        let cached = read_cached_headers(&state, src.url)?;
        let report = match http.fetch_conditional(src.url, &cached, force).await {
            FetchOutcome::Fetched {
                body,
                etag,
                last_modified,
            } => {
                let entries = parse_planettender_list(&body, src.category, src.url);
                if entries.is_empty() {
                    SyncSourceReport {
                        source: src.id.to_string(),
                        status: "partial".to_string(),
                        count: 0,
                        message: "Structure planettender modifiée (fallback silencieux)".to_string(),
                    }
                } else {
                    let count = entries.len();
                    collected_entries.extend(entries);
                    pending_cache_headers.push((src.url, etag, last_modified));
                    SyncSourceReport {
                        source: src.id.to_string(),
                        status: "ok".to_string(),
                        count,
                        message: format!("{count} entrées parsées"),
                    }
                }
            }
            FetchOutcome::NotModified => SyncSourceReport {
                source: src.id.to_string(),
                status: "skipped".to_string(),
                count: 0,
                message: "Non modifié (304)".to_string(),
            },
            FetchOutcome::Unavailable { reason, .. } => SyncSourceReport {
                source: src.id.to_string(),
                status: "error".to_string(),
                count: 0,
                message: reason,
            },
        };
        processed += 1;
        emit_progress(&app, src.id, &report.status, processed, total_sources);
        reports.push(report);
    }

    // 5. Sync petitplanet.ink (36 Starsea islets + spawns).
    let ink_source_id = "petitplanetink:islets";
    emit_progress(&app, ink_source_id, "fetching", processed, total_sources);
    let ink_cached = read_cached_headers(&state, INK_ISLETS_URL)?;
    let ink_report = match http
        .fetch_conditional(INK_ISLETS_URL, &ink_cached, force)
        .await
    {
        FetchOutcome::Fetched {
            body,
            etag,
            last_modified,
        } => {
            let entries = parse_petitplanet_ink_islets(&body, INK_ISLETS_URL);
            if entries.is_empty() {
                SyncSourceReport {
                    source: ink_source_id.to_string(),
                    status: "partial".to_string(),
                    count: 0,
                    message: "Structure petitplanet.ink modifiée (fallback silencieux)".to_string(),
                }
            } else {
                let count = entries.len();
                collected_entries.extend(entries);
                pending_cache_headers.push((INK_ISLETS_URL, etag, last_modified));
                SyncSourceReport {
                    source: ink_source_id.to_string(),
                    status: "ok".to_string(),
                    count,
                    message: format!("{count} îlots Starsea parsés"),
                }
            }
        }
        FetchOutcome::NotModified => SyncSourceReport {
            source: ink_source_id.to_string(),
            status: "skipped".to_string(),
            count: 0,
            message: "Non modifié (304)".to_string(),
        },
        FetchOutcome::Unavailable { reason, .. } => SyncSourceReport {
            source: ink_source_id.to_string(),
            status: "error".to_string(),
            count: 0,
            message: reason,
        },
    };
    processed += 1;
    emit_progress(&app, ink_source_id, &ink_report.status, processed, total_sources);
    reports.push(ink_report);

    // 6. Sync petit-planet-fr.fandom.com FR galleries (Poissons, Insectes, Rivagiers).
    for src in FANDOM_FR_GALLERY_SOURCES {
        emit_progress(&app, src.id, "fetching", processed, total_sources);
        let cached = read_cached_headers(&state, src.url)?;
        let report = match http.fetch_conditional(src.url, &cached, force).await {
            FetchOutcome::Fetched {
                body,
                etag,
                last_modified,
            } => {
                let entries = parse_fandom_fr_gallery(&body, src.category, src.url);
                if entries.is_empty() {
                    SyncSourceReport {
                        source: src.id.to_string(),
                        status: "partial".to_string(),
                        count: 0,
                        message: "Galerie Fandom FR vide (fallback silencieux)".to_string(),
                    }
                } else {
                    let count = entries.len();
                    collected_entries.extend(entries);
                    pending_cache_headers.push((src.url, etag, last_modified));
                    SyncSourceReport {
                        source: src.id.to_string(),
                        status: "ok".to_string(),
                        count,
                        message: format!("{count} noms FR parsés"),
                    }
                }
            }
            FetchOutcome::NotModified => SyncSourceReport {
                source: src.id.to_string(),
                status: "skipped".to_string(),
                count: 0,
                message: "Non modifié (304)".to_string(),
            },
            FetchOutcome::Unavailable { reason, .. } => SyncSourceReport {
                source: src.id.to_string(),
                status: "error".to_string(),
                count: 0,
                message: reason,
            },
        };
        processed += 1;
        emit_progress(&app, src.id, &report.status, processed, total_sources);
        reports.push(report);
    }

    // 7. Supplemental Fandom EN MediaWiki API index.
    let fandom_source_id = "fandom:allpages";
    emit_progress(&app, fandom_source_id, "fetching", processed, total_sources);
    let fandom_cached = read_cached_headers(&state, FANDOM_ALLPAGES_URL)?;
    let fandom_report = match http
        .fetch_conditional(FANDOM_ALLPAGES_URL, &fandom_cached, force)
        .await
    {
        FetchOutcome::Fetched {
            body,
            etag,
            last_modified,
        } => match parse_fandom_allpages(&body) {
            Ok(entries) if !entries.is_empty() => {
                let count = entries.len();
                collected_entries.extend(entries);
                pending_cache_headers.push((FANDOM_ALLPAGES_URL, etag, last_modified));
                SyncSourceReport {
                    source: fandom_source_id.to_string(),
                    status: "ok".to_string(),
                    count,
                    message: format!("{count} pages indexées"),
                }
            }
            Ok(_) => SyncSourceReport {
                source: fandom_source_id.to_string(),
                status: "partial".to_string(),
                count: 0,
                message: "Réponse Fandom vide".to_string(),
            },
            Err(err) => SyncSourceReport {
                source: fandom_source_id.to_string(),
                status: "error".to_string(),
                count: 0,
                message: err,
            },
        },
        FetchOutcome::NotModified => SyncSourceReport {
            source: fandom_source_id.to_string(),
            status: "skipped".to_string(),
            count: 0,
            message: "Non modifié (304)".to_string(),
        },
        FetchOutcome::Unavailable { reason, .. } => SyncSourceReport {
            source: fandom_source_id.to_string(),
            status: "error".to_string(),
            count: 0,
            message: reason,
        },
    };
    processed += 1;
    emit_progress(
        &app,
        fandom_source_id,
        &fandom_report.status,
        processed,
        total_sources,
    );
    reports.push(fandom_report);

    // Enrich with FR metadata/titles, deduplicate across all sources, then upsert atomically.
    if !fr_neighbors.is_empty() {
        enrich_neighbors_with_fr(&mut collected_entries, &fr_neighbors, FR_NEIGHBORS_URL);
    }
    if !fr_titles.is_empty() {
        enrich_entries_with_fr_titles(&mut collected_entries, &fr_titles);
    }
    let deduplicated = deduplicate_entries(collected_entries);

    {
        let conn = state
            .lock()
            .map_err(|_| "Database mutex poisoned".to_string())?;
        if !deduplicated.is_empty() {
            total_upserted = upsert_synced_entries(&conn, &deduplicated, &synced_at)?;
            for (url, etag, last_modified) in &pending_cache_headers {
                let _ = save_cache_headers(
                    &conn,
                    url,
                    etag.as_deref(),
                    last_modified.as_deref(),
                );
            }
        }
        if total_upserted > 0 {
            let _ = cleanup_initial_seed_entries(&conn);
        }
        let _ = queries::set_setting(&conn, "last_sync_at", &synced_at);
    }

    Ok(SyncReport {
        sources: reports,
        total_upserted,
        synced_at,
    })
}

#[cfg(test)]
mod tests {
    use super::models::SyncedEntry;
    use super::parsers::{
        enrich_neighbors_with_fr, parse_fandom_allpages, parse_fr_neighbors, parse_guide_table,
    };
    use super::storage::{
        cleanup_initial_seed_entries, load_seed_cache_if_needed, upsert_synced_entries,
        INITIAL_SEED_IDS,
    };
    use crate::db::{self, models::UpsertEntryInput, queries, seed};

    const FISH_HTML: &str = r#"
    <table class="db-table">
      <thead><tr><th>Fish</th><th>Habitat</th><th>Type</th><th>Season</th><th>Time</th><th>Weather</th></tr></thead>
      <tbody>
        <tr class="db-group-row"><th colspan="6">Coastal Waters (52)</th></tr>
        <tr data-db-row="" data-group="Coastal Waters" data-track-id="golden-threadfin-bream">
          <td><div class="db-name-cell"><img class="db-thumb" src="https://petitplanet.guide/m731l/fish-golden-threadfin-bream.webp"><span>Golden Threadfin Bream</span></div></td>
          <td data-label="Habitat">Coastal Waters</td>
          <td data-label="Type">Saltwater Fish</td>
          <td data-label="Season">Year-Round</td>
          <td data-label="Time">Any time</td>
          <td data-label="Weather">Any Weather</td>
        </tr>
      </tbody>
    </table>"#;

    const BUG_HTML: &str = r#"
    <table class="db-table">
      <tbody>
        <tr data-db-row="" data-group="Intertidal Zone" data-track-id="sea-cactus">
          <td><div class="db-name-cell"><span>Sea Cactus</span></div></td>
          <td data-label="Habitat">Intertidal Zone</td>
          <td data-label="Type">Mollusk</td>
          <td data-label="Season">Year-Round</td>
          <td data-label="Time">Any time</td>
          <td data-label="Weather">Rainy</td>
        </tr>
      </tbody>
    </table>"#;

    const SHORE_HTML: &str = r#"
    <table class="db-table">
      <tbody>
        <tr data-db-row="" data-group="Intertidal Zone" data-track-id="true-lobster">
          <td><div class="db-name-cell"><span>True Lobster</span></div></td>
          <td data-label="Habitat">Intertidal Zone</td>
          <td data-label="Type">Crayfish</td>
          <td data-label="Season">Year-Round</td>
          <td data-label="Time">Any time</td>
          <td data-label="Weather">Any Weather</td>
        </tr>
      </tbody>
    </table>"#;

    const NEIGHBOR_HTML: &str = r#"
    <table class="db-table">
      <tbody>
        <tr data-db-row="" data-group="Hexia" data-track-id="dorjelang">
          <td><div class="db-name-cell"><span><a class="db-entity-link" href="https://petitplanet.guide/wiki/neighbors/dorjelang">Dorjelang</a></span></div></td>
          <td data-label="Galaxy / Group">Hexia</td>
          <td data-label="Role">Hatmaker</td>
          <td data-label="Birthday">May 2</td>
          <td data-label="Key Feature / Unlock">Starsea Voyage / Hexia encounter</td>
          <td data-label="Status">Full profile</td>
        </tr>
      </tbody>
    </table>"#;

    const FR_NEIGHBOR_HTML: &str = r#"
    <table>
      <thead><tr><th>Voisin</th><th>Rôle</th><th>Galaxie</th><th>Plat Love</th><th>Set signature</th></tr></thead>
      <tbody>
        <tr><td><strong>Dorjelang</strong></td><td>Hatmaker</td><td>Hexia</td><td>Caterpillar Fungus Herbal Remedy</td><td>Cloudherder</td></tr>
      </tbody>
    </table>"#;

    const CROP_HTML: &str = r#"
    <table class="db-table">
      <tbody>
        <tr data-db-row="" data-group="Flowers" data-track-id="amethyst-dwarf-dahlia">
          <td><div class="db-name-cell"><span>Amethyst Dwarf Dahlia</span></div></td>
          <td data-label="Category">Flowers</td>
          <td data-label="Type">Hybrid Flower</td>
          <td data-label="Quality">Rare</td>
          <td data-label="Subtype">—</td>
          <td data-label="Source">—</td>
        </tr>
      </tbody>
    </table>"#;

    const RECIPE_HTML: &str = r#"
    <table class="db-table">
      <tbody>
        <tr data-db-row="" data-group="Simple Dishes" data-track-id="blissful-floral-fruit-tea">
          <td><div class="db-name-cell"><span>Blissful Floral &amp; Fruit Tea</span></div></td>
          <td data-label="Category">Simple Dishes</td>
          <td data-label="Rank">Rank 1</td>
          <td data-label="Kitchenware">Cooking Pot</td>
          <td data-label="Ingredients">Fruit or Flower + Flower</td>
          <td data-label="Buff Effect">No effect · +30 Str</td>
        </tr>
      </tbody>
    </table>"#;

    const ISLET_HTML: &str = r#"
    <table class="db-table">
      <tbody>
        <tr data-db-row="" data-group="Regional Galaxy Islets" data-track-id="hexia-regional-islets">
          <td><div class="db-name-cell"><span>Hexia Regional Islets</span></div></td>
          <td data-label="Category">Regional Galaxy Islets</td>
          <td data-label="Galaxy / Zone">Hexia</td>
          <td data-label="Primary Resources">Bamboo, timber, eastern flora</td>
          <td data-label="Key Critters &amp; Encounters">Hexia Islet Specialty fish</td>
          <td data-label="Voyage Access">Star Anchor Voyage</td>
        </tr>
      </tbody>
    </table>"#;

    const FANDOM_JSON: &str = r#"{
      "batchcomplete": "",
      "query": {
        "allpages": [
          {"pageid": 647, "ns": 0, "title": "Apple"},
          {"pageid": 692, "ns": 0, "title": "Ashen Ore Islet"}
        ]
      }
    }"#;

    #[test]
    fn parses_all_guide_categories_and_fr_enrichment() {
        let fish = parse_guide_table(FISH_HTML, "fish", "https://petitplanet.guide/wiki/fish");
        assert_eq!(fish.len(), 1);
        assert_eq!(fish[0].id, "guide:fish:golden-threadfin-bream");
        assert_eq!(fish[0].location, "Coastal Waters");
        assert_eq!(fish[0].season, "Year-Round");

        let bugs = parse_guide_table(BUG_HTML, "bug", "https://petitplanet.guide/wiki/bugs");
        assert_eq!(bugs.len(), 1);
        assert_eq!(bugs[0].id, "guide:bug:sea-cactus");
        assert_eq!(bugs[0].weather, "Rainy");

        let shore = parse_guide_table(
            SHORE_HTML,
            "shore",
            "https://petitplanet.guide/wiki/shore-dwellers",
        );
        assert_eq!(shore.len(), 1);
        assert_eq!(shore[0].id, "guide:shore:true-lobster");

        let mut neighbors = parse_guide_table(
            NEIGHBOR_HTML,
            "neighbor",
            "https://petitplanet.guide/wiki/neighbors",
        );
        assert_eq!(neighbors.len(), 1);
        assert_eq!(neighbors[0].id, "guide:neighbor:dorjelang");
        assert_eq!(
            neighbors[0].source_url,
            "https://petitplanet.guide/wiki/neighbors/dorjelang"
        );

        let fr_map = parse_fr_neighbors(FR_NEIGHBOR_HTML);
        let enriched = enrich_neighbors_with_fr(
            &mut neighbors,
            &fr_map,
            "https://petitplanetinfo.wiki/fr/players/all-neighbors/",
        );
        assert_eq!(enriched, 1);
        assert!(neighbors[0]
            .metadata_json
            .contains("Caterpillar Fungus Herbal Remedy"));
        assert!(neighbors[0].metadata_json.contains("Cloudherder"));

        let crops = parse_guide_table(CROP_HTML, "crop", "https://petitplanet.guide/wiki/crops");
        assert_eq!(crops.len(), 1);
        assert_eq!(crops[0].id, "guide:crop:amethyst-dwarf-dahlia");
        assert_eq!(crops[0].region, "Flowers");

        let recipes = parse_guide_table(
            RECIPE_HTML,
            "recipe",
            "https://petitplanet.guide/wiki/cooking-recipes",
        );
        assert_eq!(recipes.len(), 1);
        assert_eq!(recipes[0].id, "guide:recipe:blissful-floral-fruit-tea");
        assert_eq!(recipes[0].location, "Cooking Pot");

        let islets =
            parse_guide_table(ISLET_HTML, "islet", "https://petitplanet.guide/wiki/islets");
        assert_eq!(islets.len(), 1);
        assert_eq!(islets[0].id, "guide:islet:hexia-regional-islets");
        assert_eq!(islets[0].region, "Hexia");
    }

    #[test]
    fn parses_fandom_allpages_json() {
        let entries = parse_fandom_allpages(FANDOM_JSON).unwrap();
        assert_eq!(entries.len(), 2);
        assert_eq!(entries[0].id, "fandom:item:apple");
        assert_eq!(entries[1].id, "fandom:islet:ashen-ore-islet");
        assert_eq!(
            entries[1].source_url,
            "https://petit-planet.fandom.com/wiki/Ashen_Ore_Islet"
        );
    }

    #[test]
    fn sqlite_sync_protects_verified_and_collected_and_cleans_fake_seeds() {
        let conn = db::init_in_memory().unwrap();
        seed::seed_if_empty(&conn).unwrap();

        let entry = SyncedEntry {
            id: "guide:fish:golden-threadfin-bream".to_string(),
            category: "fish".to_string(),
            name_fr: "Golden Threadfin Bream".to_string(),
            name_en: "Golden Threadfin Bream".to_string(),
            location: "Coastal Waters".to_string(),
            region: String::new(),
            season: "Year-Round".to_string(),
            time_window: "Any time".to_string(),
            weather: "Any Weather".to_string(),
            sell_price: None,
            metadata_json: r#"{"type":"Saltwater Fish"}"#.to_string(),
            source_url: "https://petitplanet.guide/wiki/fish".to_string(),
        };

        assert_eq!(upsert_synced_entries(&conn, &[entry.clone()], "100").unwrap(), 1);
        assert_eq!(cleanup_initial_seed_entries(&conn).unwrap(), INITIAL_SEED_IDS.len());

        // Mark entry as collected
        assert!(queries::toggle_collected(&conn, &entry.id).unwrap());

        // Re-sync with updated location must preserve is_collected = true
        let mut updated = entry.clone();
        updated.location = "Deep Coastal Waters".to_string();
        assert_eq!(upsert_synced_entries(&conn, &[updated], "200").unwrap(), 1);
        let res = queries::search_all(&conn, "Threadfin", Some("fish"), None).unwrap();
        assert_eq!(res.len(), 1);
        assert!(res[0].is_collected);
        assert_eq!(res[0].location, "Deep Coastal Waters");

        // User verifies and customizes name_fr -> subsequent sync MUST NOT overwrite it
        queries::upsert_entry(
            &conn,
            UpsertEntryInput {
                id: entry.id.clone(),
                category: "fish".to_string(),
                name_fr: "Dorade Royale Vérifiée".to_string(),
                name_en: Some("Golden Threadfin Bream".to_string()),
                location: Some("Spot Perso".to_string()),
                region: None,
                season: None,
                time_window: None,
                weather: None,
                sell_price: Some(500),
                metadata_json: None,
                source_url: None,
                is_user_verified: Some(true),
                is_collected: None,
                overwrite_collected: None,
                updated_at: Some("300".to_string()),
            },
        )
        .unwrap();

        let mut wiki_attempt = entry.clone();
        wiki_attempt.name_fr = "Overwritten Name".to_string();
        assert_eq!(upsert_synced_entries(&conn, &[wiki_attempt], "400").unwrap(), 0);

        let after = queries::search_all(&conn, "Dorade", Some("fish"), None).unwrap();
        assert_eq!(after.len(), 1);
        assert_eq!(after[0].name_fr, "Dorade Royale Vérifiée");
        assert!(after[0].is_user_verified);
        assert!(after[0].is_collected);
    }

    #[test]
    fn loads_bundled_seed_cache_on_first_start_and_is_idempotent() {
        let conn = db::init_in_memory().unwrap();
        seed::seed_if_empty(&conn).unwrap();

        let loaded = load_seed_cache_if_needed(&conn).unwrap();
        assert!(loaded >= 600, "expected >= 600 seed cache entries, got {loaded}");

        // Second call must be a no-op
        assert_eq!(load_seed_cache_if_needed(&conn).unwrap(), 0);

        // FTS5 search finds real entries from seed_cache.json
        let dorjelang = queries::search_all(&conn, "Dorjelang", Some("neighbor"), None).unwrap();
        assert_eq!(dorjelang.len(), 1);
        assert!(dorjelang[0]
            .metadata_json
            .contains("Caterpillar Fungus Herbal Remedy"));
    }
}
