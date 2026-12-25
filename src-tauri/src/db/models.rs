use serde::{Deserialize, Serialize};

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct Entry {
    pub id: String,
    pub category: String,
    pub name_fr: String,
    pub name_en: String,
    pub location: String,
    pub region: String,
    pub season: String,
    pub time_window: String,
    pub weather: String,
    pub sell_price: Option<i64>,
    pub metadata_json: String,
    pub source_url: String,
    pub is_user_verified: bool,
    pub is_collected: bool,
    pub updated_at: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct UpsertEntryInput {
    pub id: String,
    pub category: String,
    pub name_fr: String,
    pub name_en: Option<String>,
    pub location: Option<String>,
    pub region: Option<String>,
    pub season: Option<String>,
    pub time_window: Option<String>,
    pub weather: Option<String>,
    pub sell_price: Option<i64>,
    pub metadata_json: Option<String>,
    pub source_url: Option<String>,
    pub is_user_verified: Option<bool>,
    pub is_collected: Option<bool>,
    pub overwrite_collected: Option<bool>,
    pub updated_at: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct MapRecord {
    pub id: String,
    pub slug: String,
    pub name: String,
    pub category: String,
    pub image_source: String,
    pub web_embed_url: String,
    pub width: i64,
    pub height: i64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct UpsertMapInput {
    pub id: String,
    pub slug: String,
    pub name: String,
    pub category: String,
    pub image_source: Option<String>,
    pub web_embed_url: Option<String>,
    pub width: Option<i64>,
    pub height: Option<i64>,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct MapPin {
    pub id: String,
    pub map_id: String,
    pub entry_id: Option<String>,
    pub label: String,
    pub category: String,
    pub x: f64,
    pub y: f64,
    pub icon_type: String,
    pub notes: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct UpsertMapPinInput {
    pub id: String,
    pub map_id: String,
    pub entry_id: Option<String>,
    pub label: String,
    pub category: String,
    pub x: f64,
    pub y: f64,
    pub icon_type: Option<String>,
    pub notes: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct Note {
    pub id: String,
    pub title: String,
    pub content: String,
    pub is_pinned: bool,
    pub updated_at: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct UpsertNoteInput {
    pub id: String,
    pub title: String,
    pub content: Option<String>,
    pub is_pinned: Option<bool>,
    pub updated_at: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct Task {
    pub id: String,
    pub title: String,
    pub is_daily: bool,
    pub is_done: bool,
    pub category: String,
    pub last_reset_date: String,
    pub sort_order: i64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct UpsertTaskInput {
    pub id: String,
    pub title: String,
    pub is_daily: Option<bool>,
    pub is_done: Option<bool>,
    pub category: Option<String>,
    pub last_reset_date: Option<String>,
    pub sort_order: Option<i64>,
}
