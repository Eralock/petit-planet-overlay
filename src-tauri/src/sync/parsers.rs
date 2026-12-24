use std::collections::{HashMap, HashSet};

use scraper::{ElementRef, Html, Selector};
use serde::Deserialize;
use serde_json::{Map, Value};

use super::models::SyncedEntry;

pub fn slugify(raw: &str) -> String {
    let mut out = String::with_capacity(raw.len());
    let mut prev_dash = false;
    for ch in raw.trim().to_lowercase().chars() {
        if ch.is_ascii_alphanumeric() {
            out.push(ch);
            prev_dash = false;
        } else if !prev_dash && !out.is_empty() {
            out.push('-');
            prev_dash = true;
        }
    }
    while out.ends_with('-') {
        out.pop();
    }
    out
}

fn clean_text(raw: &str) -> String {
    raw.split_whitespace().collect::<Vec<_>>().join(" ")
}

fn clean_dash(raw: &str) -> String {
    let trimmed = clean_text(raw);
    match trimmed.as_str() {
        "" | "—" | "–" | "-" | "N/A" | "TBD" => String::new(),
        _ => trimmed,
    }
}

fn origin_of(url: &str) -> Option<&str> {
    let scheme_end = url.find("://")?;
    let rest = &url[scheme_end + 3..];
    let host_end = rest.find('/').unwrap_or(rest.len());
    Some(&url[..scheme_end + 3 + host_end])
}

fn base_dir_of(url: &str) -> Option<&str> {
    let clean = url.split(['?', '#']).next().unwrap_or(url);
    let scheme_end = clean.find("://")?;
    let after_scheme = &clean[scheme_end + 3..];
    if let Some(last_slash) = after_scheme.rfind('/') {
        Some(&clean[..scheme_end + 3 + last_slash + 1])
    } else {
        Some(clean)
    }
}

fn normalize_fandom_image_url(url: &str) -> String {
    if !url.contains("static.wikia.nocookie.net") {
        return url.to_string();
    }
    let (base_part, query_part) = match url.find('?') {
        Some(idx) => (&url[..idx], Some(&url[idx..])),
        None => (url, None),
    };
    let Some(rev_idx) = base_part.find("/revision/latest") else {
        return url.to_string();
    };
    let prefix = &base_part[..rev_idx + "/revision/latest".len()];
    let suffix = &base_part[rev_idx + "/revision/latest".len()..];

    let needs_upgrade = if let Some(rest) = suffix.strip_prefix("/scale-to-width-down/") {
        let width: u32 = rest
            .split('/')
            .next()
            .and_then(|s| s.parse().ok())
            .unwrap_or(0);
        width < 240
    } else {
        suffix.contains("/smart/") || suffix.contains("/window-crop/")
    };

    if needs_upgrade {
        match query_part {
            Some(q) => format!("{prefix}/scale-to-width-down/320{q}"),
            None => format!("{prefix}/scale-to-width-down/320"),
        }
    } else {
        url.to_string()
    }
}

pub fn resolve_image_url(raw: &str, page_url: &str) -> Option<String> {
    let trimmed = raw.trim();
    if trimmed.is_empty() {
        return None;
    }
    let lower = trimmed.to_ascii_lowercase();
    if lower.starts_with("data:")
        || lower.starts_with("javascript:")
        || lower.starts_with("blob:")
        || lower.starts_with("about:")
    {
        return None;
    }

    let resolved = if lower.starts_with("https://") || lower.starts_with("http://") {
        trimmed.to_string()
    } else if trimmed.starts_with("//") {
        format!("https:{trimmed}")
    } else if trimmed.starts_with('/') {
        let origin = origin_of(page_url)?;
        format!("{origin}{trimmed}")
    } else {
        let dir = base_dir_of(page_url)?;
        if dir.ends_with('/') {
            format!("{dir}{trimmed}")
        } else {
            format!("{dir}/{trimmed}")
        }
    };

    Some(normalize_fandom_image_url(&resolved))
}

fn parse_srcset_best(srcset: &str, page_url: &str) -> Option<String> {
    let mut best: Option<(u32, String)> = None;
    for part in srcset.split(',') {
        let mut tokens = part.split_whitespace();
        let Some(candidate) = tokens.next() else {
            continue;
        };
        let Some(url) = resolve_image_url(candidate, page_url) else {
            continue;
        };
        let score: u32 = tokens
            .next()
            .and_then(|desc| {
                desc.strip_suffix('w')
                    .and_then(|n| n.parse::<u32>().ok())
                    .or_else(|| {
                        desc.strip_suffix('x')
                            .and_then(|n| n.parse::<f32>().ok())
                            .map(|f| (f * 100.0) as u32)
                    })
            })
            .unwrap_or(100);
        if best.as_ref().map(|(s, _)| score >= *s).unwrap_or(true) {
            best = Some((score, url));
        }
    }
    best.map(|(_, url)| url)
}

fn extract_img_url(img: ElementRef<'_>, page_url: &str) -> Option<String> {
    for attr in ["data-src", "data-original", "data-lazy-src", "src"] {
        if let Some(val) = img.attr(attr) {
            if let Some(resolved) = resolve_image_url(val, page_url) {
                return Some(resolved);
            }
        }
    }
    for attr in ["data-srcset", "srcset"] {
        if let Some(val) = img.attr(attr) {
            if let Some(resolved) = parse_srcset_best(val, page_url) {
                return Some(resolved);
            }
        }
    }
    None
}

/// Parses any `petitplanet.guide` database page (`<table class="db-table">`).
pub fn parse_guide_table(html: &str, category: &str, page_url: &str) -> Vec<SyncedEntry> {
    let doc = Html::parse_document(html);
    let table_sel = Selector::parse("table.db-table").unwrap();
    let row_sel = Selector::parse("tr[data-db-row]").unwrap();
    let fallback_row_sel = Selector::parse("tbody tr").unwrap();
    let td_sel = Selector::parse("td").unwrap();
    let name_span_sel = Selector::parse("div.db-name-cell span").unwrap();
    let thumb_sel = Selector::parse("img.db-thumb, img").unwrap();
    let link_sel = Selector::parse("a.db-entity-link, div.db-name-cell a").unwrap();

    let Some(table) = doc.select(&table_sel).next() else {
        return Vec::new();
    };

    let mut rows: Vec<_> = table.select(&row_sel).collect();
    if rows.is_empty() {
        rows = table
            .select(&fallback_row_sel)
            .filter(|tr| tr.select(&td_sel).next().is_some())
            .collect();
    }

    let mut seen = HashSet::new();
    let mut entries = Vec::with_capacity(rows.len());

    for row in rows {
        let tds: Vec<_> = row.select(&td_sel).collect();
        if tds.is_empty() {
            continue;
        }

        let first_td = tds[0];
        let name = first_td
            .select(&name_span_sel)
            .next()
            .map(|el| clean_text(&el.text().collect::<String>()))
            .filter(|s| !s.is_empty())
            .unwrap_or_else(|| clean_text(&first_td.text().collect::<String>()));

        if name.is_empty() {
            continue;
        }

        let track_id = row.attr("data-track-id").unwrap_or("").trim();
        let slug = slugify(if !track_id.is_empty() {
            track_id
        } else {
            &name
        });
        if slug.is_empty() {
            continue;
        }

        let id = format!("guide:{category}:{slug}");
        if !seen.insert(id.clone()) {
            continue;
        }

        let group = row.attr("data-group").map(clean_dash).unwrap_or_default();
        let thumb_url = first_td
            .select(&thumb_sel)
            .next()
            .and_then(|img| extract_img_url(img, page_url))
            .or_else(|| {
                row.select(&thumb_sel)
                    .next()
                    .and_then(|img| extract_img_url(img, page_url))
            });
        let entity_url = first_td
            .select(&link_sel)
            .next()
            .and_then(|a| a.attr("href"))
            .map(|s| s.trim().to_string())
            .filter(|s| !s.is_empty());

        let mut cells: HashMap<String, String> = HashMap::new();
        for td in tds.iter().skip(1) {
            if let Some(label) = td.attr("data-label") {
                let key = clean_text(label);
                let val = clean_dash(&td.text().collect::<String>());
                if !key.is_empty() {
                    cells.insert(key, val);
                }
            }
        }

        let cell = |k: &str| cells.get(k).cloned().unwrap_or_default();

        let mut meta = Map::new();
        meta.insert("source".to_string(), Value::String("petitplanet.guide".to_string()));
        if let Some(thumb) = thumb_url {
            meta.insert("thumbUrl".to_string(), Value::String(thumb));
        }

        let location;
        let mut region = String::new();
        let mut season = String::new();
        let mut time_window = String::new();
        let mut weather = String::new();

        match category {
            "fish" | "bug" | "shore" => {
                location = {
                    let h = cell("Habitat");
                    if h.is_empty() { group } else { h }
                };
                season = cell("Season");
                time_window = cell("Time");
                weather = cell("Weather");
                let typ = cell("Type");
                if !typ.is_empty() {
                    meta.insert("type".to_string(), Value::String(typ));
                }
            }
            "neighbor" => {
                region = {
                    let g = cell("Galaxy / Group");
                    if g.is_empty() { group } else { g }
                };
                location = cell("Key Feature / Unlock");
                for (col, key) in [
                    ("Role", "role"),
                    ("Birthday", "birthday"),
                    ("Status", "status"),
                ] {
                    let v = cell(col);
                    if !v.is_empty() {
                        meta.insert(key.to_string(), Value::String(v));
                    }
                }
            }
            "crop" => {
                region = {
                    let c = cell("Category");
                    if c.is_empty() { group } else { c }
                };
                location = cell("Source");
                for (col, key) in [
                    ("Type", "type"),
                    ("Quality", "quality"),
                    ("Subtype", "subtype"),
                ] {
                    let v = cell(col);
                    if !v.is_empty() {
                        meta.insert(key.to_string(), Value::String(v));
                    }
                }
            }
            "recipe" => {
                region = {
                    let c = cell("Category");
                    if c.is_empty() { group } else { c }
                };
                location = cell("Kitchenware");
                for (col, key) in [
                    ("Rank", "rank"),
                    ("Ingredients", "ingredients"),
                    ("Buff Effect", "buffEffect"),
                ] {
                    let v = cell(col);
                    if !v.is_empty() {
                        meta.insert(key.to_string(), Value::String(v));
                    }
                }
            }
            "islet" => {
                region = cell("Galaxy / Zone");
                location = cell("Voyage Access");
                for (col, key) in [
                    ("Category", "category"),
                    ("Primary Resources", "resources"),
                    ("Key Critters & Encounters", "critters"),
                ] {
                    let v = cell(col);
                    if !v.is_empty() {
                        meta.insert(key.to_string(), Value::String(v));
                    }
                }
            }
            _ => {
                location = group;
            }
        }

        let metadata_json = serde_json::to_string(&Value::Object(meta))
            .unwrap_or_else(|_| "{}".to_string());

        let final_category = if matches!(category, "fish" | "bug" | "shore") {
            classify_wildlife_category(category, &name, &name, &location, &metadata_json)
        } else {
            category
        };

        entries.push(SyncedEntry {
            id,
            category: final_category.to_string(),
            name_fr: name.clone(),
            name_en: name,
            location,
            region,
            season,
            time_window,
            weather,
            sell_price: None,
            metadata_json,
            source_url: entity_url.unwrap_or_else(|| page_url.to_string()),
        });
    }

    entries
}

#[derive(Debug, Clone, Default, PartialEq)]
pub struct FrNeighborInfo {
    pub name_fr: String,
    pub role_fr: Option<String>,
    pub galaxy_fr: Option<String>,
    pub favorite_gift: Option<String>,
    pub signature_set: Option<String>,
    pub summary_fr: Option<String>,
    pub thumb_url: Option<String>,
}

/// Parses `https://petitplanetinfo.wiki/fr/players/all-neighbors/` tables for FR neighbor metadata & gifts.
pub fn parse_fr_neighbors(html: &str) -> HashMap<String, FrNeighborInfo> {
    const FR_NEIGHBORS_BASE: &str = "https://petitplanetinfo.wiki/fr/players/all-neighbors/";
    let doc = Html::parse_document(html);
    let table_sel = Selector::parse("table").unwrap();
    let tr_sel = Selector::parse("tr").unwrap();
    let th_sel = Selector::parse("th").unwrap();
    let td_sel = Selector::parse("td").unwrap();
    let img_sel = Selector::parse("img").ok();

    let mut map = HashMap::new();

    for table in doc.select(&table_sel) {
        let mut trs = table.select(&tr_sel);
        let Some(header_row) = trs.next() else {
            continue;
        };
        let headers: Vec<String> = header_row
            .select(&th_sel)
            .map(|th| clean_text(&th.text().collect::<String>()).to_lowercase())
            .collect();

        if !headers.iter().any(|h| h.contains("voisin")) {
            continue;
        }

        for row in trs {
            let cells: Vec<String> = row
                .select(&td_sel)
                .map(|td| clean_text(&td.text().collect::<String>()))
                .collect();
            if cells.is_empty() || cells[0].is_empty() {
                continue;
            }

            let name_fr = cells[0].clone();
            let key = slugify(&name_fr);
            if key.is_empty() {
                continue;
            }

            let thumb_url = img_sel
                .as_ref()
                .and_then(|sel| row.select(sel).next())
                .and_then(|img| extract_img_url(img, FR_NEIGHBORS_BASE));

            let mut info = FrNeighborInfo {
                name_fr,
                thumb_url,
                ..Default::default()
            };

            for (idx, header) in headers.iter().enumerate() {
                let Some(val) = cells.get(idx).filter(|s| !s.is_empty()) else {
                    continue;
                };
                if header.contains("rôle") || header.contains("role") {
                    info.role_fr = Some(val.clone());
                } else if header.contains("galaxie") {
                    info.galaxy_fr = Some(val.clone());
                } else if header.contains("plat love") || header.contains("cadeau") {
                    info.favorite_gift = Some(val.clone());
                } else if header.contains("set") {
                    info.signature_set = Some(val.clone());
                } else if header.contains("ce qu") {
                    info.summary_fr = Some(val.clone());
                }
            }

            map.insert(key, info);
        }
    }

    map
}

pub fn enrich_neighbors_with_fr(
    entries: &mut [SyncedEntry],
    fr_map: &HashMap<String, FrNeighborInfo>,
    fr_source_url: &str,
) -> usize {
    let mut enriched = 0;
    for entry in entries.iter_mut().filter(|e| e.category == "neighbor") {
        let slug = entry
            .id
            .rsplit(':')
            .next()
            .map(slugify)
            .unwrap_or_else(|| slugify(&entry.name_en));

        let Some(fr) = fr_map.get(&slug) else {
            continue;
        };

        if !fr.name_fr.is_empty() {
            entry.name_fr = fr.name_fr.clone();
        }
        if entry.region.is_empty() {
            if let Some(g) = &fr.galaxy_fr {
                entry.region = g.clone();
            }
        }

        let mut meta = serde_json::from_str::<Map<String, Value>>(&entry.metadata_json)
            .unwrap_or_default();
        if let Some(v) = &fr.role_fr {
            meta.insert("roleFr".to_string(), Value::String(v.clone()));
        }
        if let Some(v) = &fr.galaxy_fr {
            meta.insert("galaxyFr".to_string(), Value::String(v.clone()));
        }
        if let Some(v) = &fr.favorite_gift {
            meta.insert("favoriteGift".to_string(), Value::String(v.clone()));
        }
        if let Some(v) = &fr.signature_set {
            meta.insert("signatureSet".to_string(), Value::String(v.clone()));
        }
        if let Some(v) = &fr.summary_fr {
            meta.insert("summaryFr".to_string(), Value::String(v.clone()));
        }
        if let Some(v) = &fr.thumb_url {
            let has_thumb = meta
                .get("thumbUrl")
                .and_then(|t| t.as_str())
                .map(|s| !s.trim().is_empty())
                .unwrap_or(false);
            if !has_thumb {
                meta.insert("thumbUrl".to_string(), Value::String(v.clone()));
            }
        }
        meta.insert("frSource".to_string(), Value::String(fr_source_url.to_string()));

        if let Ok(serialized) = serde_json::to_string(&Value::Object(meta)) {
            entry.metadata_json = serialized;
        }
        enriched += 1;
    }
    enriched
}

#[derive(Debug, Deserialize)]
struct FandomAllPagesResponse {
    query: Option<FandomQuery>,
}

#[derive(Debug, Deserialize)]
struct FandomQuery {
    #[serde(default)]
    allpages: Vec<FandomPage>,
}

#[derive(Debug, Deserialize)]
struct FandomPage {
    pageid: i64,
    title: String,
}

/// Parses Fandom MediaWiki `action=query&list=allpages&format=json` into supplemental entries.
pub fn parse_fandom_allpages(json_body: &str) -> Result<Vec<SyncedEntry>, String> {
    let parsed: FandomAllPagesResponse = serde_json::from_str(json_body)
        .map_err(|e| format!("Invalid Fandom API JSON: {e}"))?;

    let pages = parsed.query.map(|q| q.allpages).unwrap_or_default();
    let mut seen = HashSet::new();
    let mut entries = Vec::with_capacity(pages.len());

    for page in pages {
        let title = clean_text(&page.title);
        if title.is_empty() {
            continue;
        }
        let slug = slugify(&title);
        if slug.is_empty() {
            continue;
        }

        let category = if title.to_lowercase().ends_with("islet") {
            "islet"
        } else {
            "item"
        };

        let id = format!("fandom:{category}:{slug}");
        if !seen.insert(id.clone()) {
            continue;
        }

        let wiki_slug = title.replace(' ', "_");
        let source_url = format!("https://petit-planet.fandom.com/wiki/{wiki_slug}");
        let metadata_json = serde_json::json!({
            "source": "petit-planet.fandom.com",
            "pageId": page.pageid,
        })
        .to_string();

        entries.push(SyncedEntry {
            id,
            category: category.to_string(),
            name_fr: title.clone(),
            name_en: title,
            location: String::new(),
            region: String::new(),
            season: String::new(),
            time_window: String::new(),
            weather: String::new(),
            sell_price: None,
            metadata_json,
            source_url,
        });
    }

    Ok(entries)
}

fn clean_opt(raw: Option<&str>) -> String {
    raw.map(clean_dash).unwrap_or_default()
}

fn normalize_name_key(raw: &str) -> String {
    let mut out = String::with_capacity(raw.len());
    let mut prev_space = false;
    for ch in raw.trim().to_lowercase().chars() {
        let mapped = match ch {
            'à' | 'á' | 'â' | 'ä' | 'ã' | 'å' => 'a',
            'ç' => 'c',
            'è' | 'é' | 'ê' | 'ë' => 'e',
            'ì' | 'í' | 'î' | 'ï' => 'i',
            'ñ' => 'n',
            'ò' | 'ó' | 'ô' | 'ö' | 'õ' => 'o',
            'ù' | 'ú' | 'û' | 'ü' => 'u',
            'ý' | 'ÿ' => 'y',
            'œ' => 'o',
            'æ' => 'a',
            c if c.is_ascii_alphanumeric() => c,
            _ => ' ',
        };
        if mapped == ' ' {
            if !prev_space && !out.is_empty() {
                out.push(' ');
                prev_space = true;
            }
        } else {
            out.push(mapped);
            prev_space = false;
        }
    }
    out.trim().to_string()
}

fn tokenize_words(raw: &str) -> Vec<String> {
    normalize_name_key(raw)
        .split_whitespace()
        .map(str::to_string)
        .collect()
}

fn has_exact_word(words: &[String], candidates: &[&str]) -> bool {
    words
        .iter()
        .any(|w| candidates.iter().any(|c| w == c))
}

fn has_word_prefix(words: &[String], prefixes: &[&str]) -> bool {
    words
        .iter()
        .any(|w| prefixes.iter().any(|p| w.starts_with(p)))
}

const SHORE_WORDS: &[&str] = &[
    "shore",
    "coast",
    "coastal",
    "beach",
    "tidal",
    "intertidal",
    "rivagier",
    "crab",
    "crabs",
    "crabe",
    "crabes",
    "hermit",
    "lobster",
    "lobsters",
    "homard",
    "homards",
    "shrimp",
    "shrimps",
    "crevette",
    "crevettes",
    "prawn",
    "prawns",
    "crayfish",
    "shell",
    "shells",
    "coquillage",
    "coquillages",
    "clam",
    "clams",
    "palourde",
    "palourdes",
    "mussel",
    "mussels",
    "moule",
    "moules",
    "oyster",
    "oysters",
    "huitre",
    "huitres",
    "scallop",
    "scallops",
    "abalone",
    "urchin",
    "urchins",
    "oursin",
    "oursins",
    "starfish",
    "barnacle",
    "barnacles",
    "anemone",
    "anemones",
    "coral",
    "corals",
    "corail",
    "jellyfish",
    "octopus",
    "poulpe",
    "squid",
    "calmar",
    "seahorse",
    "kelp",
    "mollusk",
    "mollusque",
    "squirt",
];

const SHORE_PREFIXES: &[&str] = &["crustac", "langoust", "medus"];

const FISH_WORDS: &[&str] = &[
    "fish",
    "aquatic",
    "poisson",
    "poissons",
    "carp",
    "carpe",
    "salmon",
    "saumon",
    "trout",
    "truite",
    "shark",
    "requin",
    "eel",
    "anguille",
    "bass",
    "tuna",
    "thon",
    "koi",
    "goby",
    "gobie",
    "perch",
    "perche",
];

const BUG_WORDS: &[&str] = &[
    "insect",
    "insects",
    "insecte",
    "insectes",
    "bug",
    "bugs",
    "beetle",
    "beetles",
    "scarab",
    "scarabee",
    "butterfly",
    "papillon",
    "moth",
    "bee",
    "abeille",
    "bumblebee",
    "wasp",
    "guepe",
    "hornet",
    "ant",
    "fourmi",
    "mantis",
    "mante",
    "dragonfly",
    "libellule",
    "cricket",
    "grillon",
    "cicada",
    "cigale",
    "firefly",
    "luciole",
    "ladybug",
    "coccinelle",
    "spider",
    "araignee",
    "snail",
    "escargot",
    "slug",
    "limace",
    "caterpillar",
    "chenille",
    "woodlouse",
    "millipede",
];

fn classify_words(words: &[String]) -> Option<&'static str> {
    if has_exact_word(words, SHORE_WORDS) || has_word_prefix(words, SHORE_PREFIXES) {
        return Some("shore");
    }
    if has_exact_word(words, FISH_WORDS) {
        return Some("fish");
    }
    if has_exact_word(words, BUG_WORDS) {
        return Some("bug");
    }
    None
}

/// Classifies wildlife entries using strict whole-word matching (`shore` tested before `fish` and `bug`).
/// Preserves explicit non-ambiguous source categories when no stronger signal overrides them.
pub fn classify_wildlife_category(
    source_category: &str,
    name_fr: &str,
    name_en: &str,
    location: &str,
    metadata_json: &str,
) -> &'static str {
    let src = source_category.trim();
    if !matches!(src, "fish" | "bug" | "shore" | "item" | "") {
        return match src {
            "neighbor" => "neighbor",
            "crop" => "crop",
            "recipe" => "recipe",
            "zone" => "zone",
            "islet" => "islet",
            "custom_ai" => "custom_ai",
            _ => "item",
        };
    }

    let mut combined = String::new();
    for part in [name_fr, name_en, location] {
        if !part.trim().is_empty() {
            combined.push(' ');
            combined.push_str(part);
        }
    }

    if let Ok(Value::Object(map)) = serde_json::from_str::<Value>(metadata_json) {
        for key in ["type", "badge", "category", "habitat"] {
            if let Some(val) = map.get(key).and_then(|v| v.as_str()) {
                if !val.trim().is_empty() {
                    combined.push(' ');
                    combined.push_str(val);
                }
            }
        }
    }

    let name_words = tokenize_words(&format!("{name_fr} {name_en}"));
    if let Some(from_name) = classify_words(&name_words) {
        return from_name;
    }

    let words = tokenize_words(&combined);
    if let Some(detected) = classify_words(&words) {
        // Never let a habitat word (e.g. "Beach"/"Coast") override an explicit category
        // when the creature name itself does not indicate the other category.
        if matches!(src, "fish" | "bug" | "shore") && detected != src {
            return match src {
                "fish" => "fish",
                "bug" => "bug",
                "shore" => "shore",
                _ => detected,
            };
        }
        return detected;
    }

    match src {
        "fish" => "fish",
        "bug" => "bug",
        "shore" => "shore",
        _ => "item",
    }
}

fn map_dex_category(raw: &str) -> &'static str {
    let words = tokenize_words(raw);
    if let Some(cat) = classify_words(&words) {
        return cat;
    }
    if has_exact_word(&words, &["land"]) {
        return "bug";
    }
    "item"
}

fn split_spawn_window(raw: &str) -> (String, String, String, String) {
    let parts: Vec<String> = raw
        .split('·')
        .map(clean_dash)
        .filter(|s| !s.is_empty())
        .collect();
    let mut location = String::new();
    let mut season = String::new();
    let mut time_window = String::new();
    let mut weather = String::new();

    for (idx, part) in parts.iter().enumerate() {
        let low = part.to_lowercase();
        if low.contains("spring")
            || low.contains("summer")
            || low.contains("autumn")
            || low.contains("fall")
            || low.contains("winter")
            || low.contains("season")
        {
            season = part.clone();
        } else if low.contains("day")
            || low.contains("night")
            || low.contains("morning")
            || low.contains("evening")
            || low.contains("am")
            || low.contains("pm")
            || low.contains(':')
        {
            time_window = part.clone();
        } else if low.contains("rain")
            || low.contains("sun")
            || low.contains("clear")
            || low.contains("snow")
            || low.contains("storm")
            || low.contains("cloud")
        {
            weather = part.clone();
        } else if idx == 0 || location.is_empty() {
            location = part.clone();
        }
    }

    (location, season, time_window, weather)
}

/// Parses `petitplanetdex.com/guides/wildlife` (fish, bugs, shore-dwellers & museum sets).
/// Falls back silently to an empty Vec if the page structure changes.
pub fn parse_petitplanetdex_wildlife(html: &str, page_url: &str) -> Vec<SyncedEntry> {
    let doc = Html::parse_document(html);
    let mut entries: Vec<SyncedEntry> = Vec::new();
    let mut seen: HashSet<String> = HashSet::new();

    // 1. Optional embedded JSON dataset (`<script id="wildlife-dataset" type="application/json">`)
    if let Ok(json_sel) = Selector::parse("script#wildlife-dataset") {
        if let Some(script) = doc.select(&json_sel).next() {
            let raw_json = script.text().collect::<String>();
            if let Ok(val) = serde_json::from_str::<Value>(raw_json.trim()) {
                let items = val
                    .as_array()
                    .or_else(|| val.get("creatures").and_then(|v| v.as_array()))
                    .or_else(|| val.get("items").and_then(|v| v.as_array()));
                if let Some(arr) = items {
                    for item in arr {
                        let name = item
                            .get("name")
                            .and_then(|v| v.as_str())
                            .map(clean_text)
                            .unwrap_or_default();
                        if name.is_empty() {
                            continue;
                        }
                        let slug = item
                            .get("slug")
                            .and_then(|v| v.as_str())
                            .map(slugify)
                            .filter(|s| !s.is_empty())
                            .unwrap_or_else(|| slugify(&name));
                        if slug.is_empty() {
                            continue;
                        }
                        let cat_raw = item
                            .get("category")
                            .or_else(|| item.get("kind"))
                            .and_then(|v| v.as_str())
                            .unwrap_or("");
                        let habitat = clean_opt(item.get("habitat").and_then(|v| v.as_str()));
                        let initial_category = map_dex_category(cat_raw);
                        let category = classify_wildlife_category(
                            initial_category,
                            &name,
                            &name,
                            &habitat,
                            "{}",
                        );
                        let id = format!("dex:{category}:{slug}");
                        if !seen.insert(id.clone()) {
                            continue;
                        }
                        let mut meta = Map::new();
                        meta.insert(
                            "source".to_string(),
                            Value::String("petitplanetdex.com".to_string()),
                        );
                        if let Some(set_name) = item
                            .get("set")
                            .or_else(|| item.get("museumSet"))
                            .and_then(|v| v.as_str())
                            .map(clean_dash)
                            .filter(|s| !s.is_empty())
                        {
                            meta.insert("museumSet".to_string(), Value::String(set_name));
                        }
                        if let Some(q) = item
                            .get("quality")
                            .and_then(|v| v.as_str())
                            .map(clean_dash)
                            .filter(|s| !s.is_empty())
                        {
                            meta.insert("quality".to_string(), Value::String(q));
                        }
                        if let Some(thumb) = item
                            .get("thumbUrl")
                            .or_else(|| item.get("thumb"))
                            .or_else(|| item.get("image"))
                            .or_else(|| item.get("icon"))
                            .or_else(|| item.get("img"))
                            .and_then(|v| v.as_str())
                            .and_then(|raw| resolve_image_url(raw, page_url))
                        {
                            meta.insert("thumbUrl".to_string(), Value::String(thumb));
                        }
                        let sell_price = item
                            .get("price")
                            .or_else(|| item.get("sellPrice"))
                            .and_then(|v| v.as_i64());

                        entries.push(SyncedEntry {
                            id,
                            category: category.to_string(),
                            name_fr: name.clone(),
                            name_en: name,
                            location: clean_opt(item.get("habitat").and_then(|v| v.as_str())),
                            region: clean_opt(item.get("region").and_then(|v| v.as_str())),
                            season: clean_opt(item.get("season").and_then(|v| v.as_str())),
                            time_window: clean_opt(item.get("time").and_then(|v| v.as_str())),
                            weather: clean_opt(item.get("weather").and_then(|v| v.as_str())),
                            sell_price,
                            metadata_json: serde_json::to_string(&Value::Object(meta))
                                .unwrap_or_else(|_| "{}".to_string()),
                            source_url: format!(
                                "https://petitplanetdex.com/guides/wildlife/creatures/{slug}"
                            ),
                        });
                    }
                }
            }
        }
    }

    // 2. Collect facts from `table.wl-facts-tbl` (Habitat & Spawn Window) to enrich cards
    let mut facts_by_slug: HashMap<String, (String, String, String, String)> = HashMap::new();
    if let (Ok(tbl_sel), Ok(tr_sel), Ok(td_sel)) = (
        Selector::parse("table.wl-facts-tbl"),
        Selector::parse("tbody tr, tr"),
        Selector::parse("td"),
    ) {
        for table in doc.select(&tbl_sel) {
            for tr in table.select(&tr_sel) {
                let tds: Vec<String> = tr
                    .select(&td_sel)
                    .map(|td| clean_text(&td.text().collect::<String>()))
                    .collect();
                if tds.len() >= 3 && !tds[0].is_empty() {
                    let s = slugify(&tds[0]);
                    if !s.is_empty() {
                        facts_by_slug.insert(s, split_spawn_window(&tds[2]));
                    }
                }
            }
        }
    }

    // 3. Static SSR creature cards (`a[data-creature]`)
    let card_img_sel = Selector::parse("img").ok();
    if let (Ok(card_sel), Ok(badge_sel), Ok(strong_sel)) = (
        Selector::parse("a[data-creature]"),
        Selector::parse(".wl-badge"),
        Selector::parse("strong"),
    ) {
        for card in doc.select(&card_sel) {
            let slug = card
                .attr("data-creature")
                .map(slugify)
                .unwrap_or_default();
            let name = card
                .select(&strong_sel)
                .next()
                .map(|el| clean_text(&el.text().collect::<String>()))
                .filter(|s| !s.is_empty())
                .unwrap_or_else(|| clean_text(&card.text().collect::<String>()));
            if name.is_empty() {
                continue;
            }
            let slug = if slug.is_empty() { slugify(&name) } else { slug };
            if slug.is_empty() {
                continue;
            }
            let badge = card
                .select(&badge_sel)
                .next()
                .map(|el| clean_text(&el.text().collect::<String>()))
                .unwrap_or_default();
            let (location, season, time_window, weather) = facts_by_slug
                .get(&slug)
                .cloned()
                .unwrap_or_default();
            let initial_category = map_dex_category(&badge);
            let category = classify_wildlife_category(
                initial_category,
                &name,
                &name,
                &location,
                "{}",
            );
            let id = format!("dex:{category}:{slug}");
            if !seen.insert(id.clone()) {
                continue;
            }

            let mut meta = Map::new();
            meta.insert(
                "source".to_string(),
                Value::String("petitplanetdex.com".to_string()),
            );
            if !badge.is_empty() {
                meta.insert("badge".to_string(), Value::String(badge));
            }
            if let Some(set_attr) = card.attr("data-set").map(clean_dash).filter(|s| !s.is_empty()) {
                meta.insert("museumSet".to_string(), Value::String(set_attr));
            }
            if let Some(thumb) = card_img_sel
                .as_ref()
                .and_then(|sel| card.select(sel).next())
                .and_then(|img| extract_img_url(img, page_url))
            {
                meta.insert("thumbUrl".to_string(), Value::String(thumb));
            }

            let source_url = card
                .attr("href")
                .map(|s| s.trim().to_string())
                .filter(|s| !s.is_empty())
                .unwrap_or_else(|| page_url.to_string());

            entries.push(SyncedEntry {
                id,
                category: category.to_string(),
                name_fr: name.clone(),
                name_en: name,
                location,
                region: String::new(),
                season,
                time_window,
                weather,
                sell_price: None,
                metadata_json: serde_json::to_string(&Value::Object(meta))
                    .unwrap_or_else(|_| "{}".to_string()),
                source_url,
            });
        }
    }

    // 4. Museum sets if rendered as cards (`a[data-set], .wl-set-card`)
    if let Ok(set_sel) = Selector::parse("a[data-set], [data-set-id], .wl-set-card") {
        let title_sel = Selector::parse("strong, h3, .wl-set-name").ok();
        for el in doc.select(&set_sel) {
            let name = title_sel
                .as_ref()
                .and_then(|sel| el.select(sel).next())
                .map(|n| clean_text(&n.text().collect::<String>()))
                .filter(|s| !s.is_empty())
                .or_else(|| el.attr("data-set").map(clean_text))
                .unwrap_or_default();
            if name.is_empty() {
                continue;
            }
            let slug = slugify(&name);
            if slug.is_empty() {
                continue;
            }
            let id = format!("dex:museum_set:{slug}");
            if !seen.insert(id.clone()) {
                continue;
            }
            let source_url = el
                .attr("href")
                .map(|s| s.trim().to_string())
                .filter(|s| !s.is_empty())
                .unwrap_or_else(|| page_url.to_string());
            let mut meta = Map::new();
            meta.insert(
                "source".to_string(),
                Value::String("petitplanetdex.com".to_string()),
            );
            meta.insert("type".to_string(), Value::String("museum_set".to_string()));
            if let Some(thumb) = card_img_sel
                .as_ref()
                .and_then(|sel| el.select(sel).next())
                .and_then(|img| extract_img_url(img, page_url))
            {
                meta.insert("thumbUrl".to_string(), Value::String(thumb));
            }
            let metadata_json = serde_json::to_string(&Value::Object(meta))
                .unwrap_or_else(|_| "{}".to_string());

            entries.push(SyncedEntry {
                id,
                category: "item".to_string(),
                name_fr: name.clone(),
                name_en: name,
                location: "Musée".to_string(),
                region: String::new(),
                season: String::new(),
                time_window: String::new(),
                weather: String::new(),
                sell_price: None,
                metadata_json,
                source_url,
            });
        }
    }

    entries
}

/// Parses `planettender.com` list pages (`/recipes`, `/furniture`, `/neighbors` for gifts).
/// Matches `<ol class="rows"><li class="row" id="..." data-cat="..." ...>`.
pub fn parse_planettender_list(html: &str, category: &str, page_url: &str) -> Vec<SyncedEntry> {
    let doc = Html::parse_document(html);
    let Ok(row_sel) = Selector::parse("ol.rows > li.row, ul.rows > li.row, li.row[data-cat]") else {
        return Vec::new();
    };
    let name_sel = Selector::parse(".row-name, strong, h3").ok();
    let thumb_sel = Selector::parse("img.row-thumb, img").ok();

    let mut seen: HashSet<String> = HashSet::new();
    let mut entries: Vec<SyncedEntry> = Vec::new();

    for row in doc.select(&row_sel) {
        let name = name_sel
            .as_ref()
            .and_then(|sel| row.select(sel).next())
            .map(|el| clean_text(&el.text().collect::<String>()))
            .filter(|s| !s.is_empty())
            .unwrap_or_default();
        if name.is_empty() {
            continue;
        }

        let raw_id = row
            .attr("id")
            .and_then(|v| v.split(':').next_back())
            .unwrap_or("");
        let slug = slugify(if !raw_id.is_empty() { raw_id } else { &name });
        if slug.is_empty() {
            continue;
        }

        let id = format!("tender:{category}:{slug}");
        if !seen.insert(id.clone()) {
            continue;
        }

        let cat = clean_opt(row.attr("data-cat"));
        let tool = clean_opt(row.attr("data-tool"));
        let ing = clean_opt(row.attr("data-ing"));
        let level = clean_opt(row.attr("data-level").or_else(|| row.attr("data-lv")));
        let effect = clean_opt(row.attr("data-eff"));
        let strength = clean_opt(row.attr("data-enn"));
        let gift = clean_opt(row.attr("data-gift").or_else(|| row.attr("data-gifts")));
        let thumb_url = thumb_sel
            .as_ref()
            .and_then(|sel| row.select(sel).next())
            .and_then(|img| extract_img_url(img, page_url));

        let mut meta = Map::new();
        meta.insert(
            "source".to_string(),
            Value::String("planettender.com".to_string()),
        );
        if let Some(thumb) = thumb_url {
            meta.insert("thumbUrl".to_string(), Value::String(thumb));
        }
        if !ing.is_empty() {
            meta.insert(
                "ingredients".to_string(),
                Value::String(ing.replace('|', ", ")),
            );
        }
        if !level.is_empty() {
            meta.insert("level".to_string(), Value::String(level));
        }
        if !effect.is_empty() {
            meta.insert("buffEffect".to_string(), Value::String(effect));
        }
        if !strength.is_empty() {
            meta.insert("strength".to_string(), Value::String(strength));
        }
        if !gift.is_empty() {
            meta.insert("favoriteGift".to_string(), Value::String(gift));
        }

        let source_url = match row.attr("id") {
            Some(anchor) if !anchor.is_empty() => format!("{page_url}#{anchor}"),
            _ => page_url.to_string(),
        };

        entries.push(SyncedEntry {
            id,
            category: category.to_string(),
            name_fr: name.clone(),
            name_en: name,
            location: tool,
            region: cat,
            season: String::new(),
            time_window: String::new(),
            weather: String::new(),
            sell_price: None,
            metadata_json: serde_json::to_string(&Value::Object(meta))
                .unwrap_or_else(|_| "{}".to_string()),
            source_url,
        });
    }

    entries
}

/// Parses `petitplanet.ink/database/islets/` (`<table class="s2-table">`) for all 36 Starsea islets + spawns.
pub fn parse_petitplanet_ink_islets(html: &str, page_url: &str) -> Vec<SyncedEntry> {
    let doc = Html::parse_document(html);
    let Ok(row_sel) = Selector::parse("table.s2-table tbody tr") else {
        return Vec::new();
    };
    let Ok(td_sel) = Selector::parse("td") else {
        return Vec::new();
    };
    let link_sel = Selector::parse("a").ok();
    let img_sel = Selector::parse("img").ok();

    let mut seen: HashSet<String> = HashSet::new();
    let mut entries: Vec<SyncedEntry> = Vec::new();

    for row in doc.select(&row_sel) {
        let tds: Vec<_> = row.select(&td_sel).collect();
        if tds.is_empty() {
            continue;
        }

        let name = link_sel
            .as_ref()
            .and_then(|sel| tds[0].select(sel).next())
            .map(|a| clean_text(&a.text().collect::<String>()))
            .filter(|s| !s.is_empty())
            .unwrap_or_else(|| clean_text(&tds[0].text().collect::<String>()));
        if name.is_empty() {
            continue;
        }

        let data_slug = row.attr("data-e").unwrap_or("").trim();
        let slug = slugify(if !data_slug.is_empty() { data_slug } else { &name });
        if slug.is_empty() {
            continue;
        }

        let id = format!("ink:islet:{slug}");
        if !seen.insert(id.clone()) {
            continue;
        }

        let spawns = tds
            .get(1)
            .map(|td| clean_dash(&td.text().collect::<String>()))
            .unwrap_or_default();
        let zone = tds
            .get(2)
            .map(|td| clean_dash(&td.text().collect::<String>()))
            .unwrap_or_default();
        let finds_count = tds
            .get(3)
            .and_then(|td| td.attr("data-n").or(None))
            .map(clean_dash)
            .filter(|s| !s.is_empty())
            .or_else(|| tds.get(3).map(|td| clean_dash(&td.text().collect::<String>())))
            .unwrap_or_default();

        let source_url = link_sel
            .as_ref()
            .and_then(|sel| tds[0].select(sel).next())
            .and_then(|a| a.attr("href"))
            .map(|s| s.trim().to_string())
            .filter(|s| !s.is_empty())
            .unwrap_or_else(|| page_url.to_string());

        let thumb_url = img_sel
            .as_ref()
            .and_then(|sel| tds[0].select(sel).next())
            .and_then(|img| extract_img_url(img, page_url));

        let mut meta = Map::new();
        meta.insert(
            "source".to_string(),
            Value::String("petitplanet.ink".to_string()),
        );
        if !spawns.is_empty() {
            meta.insert("spawns".to_string(), Value::String(spawns.clone()));
        }
        if !finds_count.is_empty() {
            meta.insert("findsCount".to_string(), Value::String(finds_count));
        }
        if let Some(thumb) = thumb_url {
            meta.insert("thumbUrl".to_string(), Value::String(thumb));
        }

        entries.push(SyncedEntry {
            id,
            category: "islet".to_string(),
            name_fr: name.clone(),
            name_en: name,
            location: spawns,
            region: zone,
            season: String::new(),
            time_window: String::new(),
            weather: String::new(),
            sell_price: None,
            metadata_json: serde_json::to_string(&Value::Object(meta))
                .unwrap_or_else(|_| "{}".to_string()),
            source_url,
        });
    }

    entries
}

/// Parses `petit-planet-fr.fandom.com` gallery pages (`/fr/wiki/Poissons`, `/fr/wiki/Insectes`, etc.)
/// to extract French names and wiki links.
pub fn parse_fandom_fr_gallery(html: &str, category: &str, page_url: &str) -> Vec<SyncedEntry> {
    let doc = Html::parse_document(html);
    let Ok(item_sel) = Selector::parse(".wikia-gallery-item") else {
        return Vec::new();
    };
    let caption_sel = Selector::parse(".lightbox-caption a, .lightbox-caption").ok();
    let link_sel = Selector::parse("a.image[href], a[href*='/fr/wiki/']").ok();
    let img_sel = Selector::parse("img").ok();

    let mut seen: HashSet<String> = HashSet::new();
    let mut entries: Vec<SyncedEntry> = Vec::new();

    for item in doc.select(&item_sel) {
        let mut name_fr = caption_sel
            .as_ref()
            .and_then(|sel| item.select(sel).next())
            .map(|el| clean_text(&el.text().collect::<String>()))
            .filter(|s| !s.is_empty())
            .unwrap_or_default();

        let link = link_sel.as_ref().and_then(|sel| item.select(sel).next());
        if name_fr.is_empty() {
            if let Some(a) = link {
                if let Some(title) = a.attr("title") {
                    // Strip trailing file size annotations like "Carpe herbivore (7 kio)"
                    let stripped = title.split('(').next().unwrap_or(title);
                    name_fr = clean_text(stripped);
                }
            }
        }
        if name_fr.is_empty() {
            continue;
        }

        let slug = slugify(&name_fr);
        if slug.is_empty() {
            continue;
        }
        let id = format!("fandom-fr:{category}:{slug}");
        if !seen.insert(id.clone()) {
            continue;
        }

        let source_url = link
            .and_then(|a| a.attr("href"))
            .map(|s| s.trim().to_string())
            .filter(|s| !s.is_empty())
            .unwrap_or_else(|| page_url.to_string());

        let thumb_url = img_sel
            .as_ref()
            .and_then(|sel| item.select(sel).next())
            .and_then(|img| extract_img_url(img, page_url));

        let mut meta = Map::new();
        meta.insert(
            "source".to_string(),
            Value::String("petit-planet-fr.fandom.com".to_string()),
        );
        meta.insert("lang".to_string(), Value::String("fr".to_string()));
        if let Some(thumb) = thumb_url {
            meta.insert("thumbUrl".to_string(), Value::String(thumb));
        }
        let metadata_json = serde_json::to_string(&Value::Object(meta))
            .unwrap_or_else(|_| "{}".to_string());

        entries.push(SyncedEntry {
            id,
            category: category.to_string(),
            name_fr: name_fr.clone(),
            name_en: name_fr,
            location: String::new(),
            region: String::new(),
            season: String::new(),
            time_window: String::new(),
            weather: String::new(),
            sell_price: None,
            metadata_json,
            source_url,
        });
    }

    entries
}

/// Parses `petit-planet-fr.fandom.com/fr/api.php?action=query&list=allpages&format=json`
/// into a map of normalized slug -> French title.
pub fn parse_fandom_fr_allpages(json_body: &str) -> HashMap<String, String> {
    let Ok(parsed) = serde_json::from_str::<FandomAllPagesResponse>(json_body) else {
        return HashMap::new();
    };
    let pages = parsed.query.map(|q| q.allpages).unwrap_or_default();
    let mut map = HashMap::with_capacity(pages.len());
    for page in pages {
        let title = clean_text(&page.title);
        if title.is_empty() || title.contains(':') {
            continue;
        }
        let slug = slugify(&title);
        if !slug.is_empty() {
            map.insert(slug, title.clone());
        }
        let norm = normalize_name_key(&title);
        if !norm.is_empty() {
            map.entry(norm).or_insert(title);
        }
    }
    map
}

/// Enriches entries with French names when a matching slug or normalized name exists in `fr_titles`.
pub fn enrich_entries_with_fr_titles(
    entries: &mut [SyncedEntry],
    fr_titles: &HashMap<String, String>,
) -> usize {
    if fr_titles.is_empty() {
        return 0;
    }
    let mut enriched = 0_usize;
    for entry in entries.iter_mut() {
        if entry.name_fr != entry.name_en && !entry.name_fr.is_empty() {
            continue;
        }
        let slug = entry
            .id
            .rsplit(':')
            .next()
            .map(slugify)
            .unwrap_or_else(|| slugify(&entry.name_en));
        let norm_en = normalize_name_key(&entry.name_en);
        if let Some(fr_name) = fr_titles.get(&slug).or_else(|| fr_titles.get(&norm_en)) {
            if !fr_name.is_empty() {
                entry.name_fr = fr_name.clone();
                enriched += 1;
            }
        }
    }
    enriched
}

fn merge_metadata_json(base_json: &str, incoming_json: &str) -> String {
    let mut base = serde_json::from_str::<Map<String, Value>>(base_json).unwrap_or_default();
    let incoming = serde_json::from_str::<Map<String, Value>>(incoming_json).unwrap_or_default();
    for (k, v) in incoming {
        if k == "source" {
            let mut sources: Vec<String> = base
                .get("sources")
                .and_then(|s| s.as_array())
                .map(|arr| {
                    arr.iter()
                        .filter_map(|x| x.as_str().map(|s| s.to_string()))
                        .collect()
                })
                .unwrap_or_default();
            if let Some(existing) = base.get("source").and_then(|s| s.as_str()) {
                if !sources.iter().any(|s| s == existing) {
                    sources.push(existing.to_string());
                }
            }
            if let Some(inc) = v.as_str() {
                if !sources.iter().any(|s| s == inc) {
                    sources.push(inc.to_string());
                }
            }
            if !sources.is_empty() {
                base.insert(
                    "sources".to_string(),
                    Value::Array(sources.into_iter().map(Value::String).collect()),
                );
            }
            continue;
        }
        let should_fill = match base.get(&k) {
            None | Some(Value::Null) => true,
            Some(Value::String(s)) => s.trim().is_empty(),
            _ => false,
        };
        if should_fill {
            base.insert(k, v);
        }
    }
    serde_json::to_string(&Value::Object(base)).unwrap_or_else(|_| base_json.to_string())
}

/// Deduplicates synced entries across sources by `(category, slug)` and normalized `(category, name_fr/name_en)`.
/// Preserves the first entry's canonical ID while merging non-empty fields from duplicates.
pub fn deduplicate_entries(entries: Vec<SyncedEntry>) -> Vec<SyncedEntry> {
    let mut out: Vec<SyncedEntry> = Vec::with_capacity(entries.len());
    let mut index_by_key: HashMap<(String, String), usize> = HashMap::new();

    for entry in entries {
        let slug = entry
            .id
            .rsplit(':')
            .next()
            .map(slugify)
            .filter(|s| !s.is_empty())
            .unwrap_or_else(|| slugify(&entry.name_en));
        let norm_en = normalize_name_key(&entry.name_en);
        let norm_fr = normalize_name_key(&entry.name_fr);

        let keys: Vec<(String, String)> = [
            (!slug.is_empty()).then(|| (entry.category.clone(), format!("slug:{slug}"))),
            (!norm_en.is_empty()).then(|| (entry.category.clone(), format!("name:{norm_en}"))),
            (!norm_fr.is_empty()).then(|| (entry.category.clone(), format!("name:{norm_fr}"))),
        ]
        .into_iter()
        .flatten()
        .collect();

        let existing_idx = keys.iter().find_map(|k| index_by_key.get(k).copied());

        if let Some(idx) = existing_idx {
            let target = &mut out[idx];
            if (target.name_fr.is_empty() || target.name_fr == target.name_en)
                && !entry.name_fr.is_empty()
                && entry.name_fr != entry.name_en
            {
                target.name_fr = entry.name_fr;
            }
            if target.name_en.is_empty() && !entry.name_en.is_empty() {
                target.name_en = entry.name_en;
            }
            if target.location.is_empty() && !entry.location.is_empty() {
                target.location = entry.location;
            }
            if target.region.is_empty() && !entry.region.is_empty() {
                target.region = entry.region;
            }
            if target.season.is_empty() && !entry.season.is_empty() {
                target.season = entry.season;
            }
            if target.time_window.is_empty() && !entry.time_window.is_empty() {
                target.time_window = entry.time_window;
            }
            if target.weather.is_empty() && !entry.weather.is_empty() {
                target.weather = entry.weather;
            }
            if target.sell_price.is_none() && entry.sell_price.is_some() {
                target.sell_price = entry.sell_price;
            }
            if target.source_url.is_empty() && !entry.source_url.is_empty() {
                target.source_url = entry.source_url;
            }
            target.metadata_json = merge_metadata_json(&target.metadata_json, &entry.metadata_json);
            for k in keys {
                index_by_key.entry(k).or_insert(idx);
            }
        } else {
            let idx = out.len();
            out.push(entry);
            for k in keys {
                index_by_key.insert(k, idx);
            }
        }
    }

    out
}
