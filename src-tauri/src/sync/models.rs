use serde::{Deserialize, Serialize};

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct SyncedEntry {
    pub id: String,
    pub category: String,
    pub name_fr: String,
    pub name_en: String,
    #[serde(default)]
    pub location: String,
    #[serde(default)]
    pub region: String,
    #[serde(default)]
    pub season: String,
    #[serde(default)]
    pub time_window: String,
    #[serde(default)]
    pub weather: String,
    #[serde(default)]
    pub sell_price: Option<i64>,
    #[serde(default = "default_metadata_json")]
    pub metadata_json: String,
    #[serde(default)]
    pub source_url: String,
}

fn default_metadata_json() -> String {
    "{}".to_string()
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct SyncProgress {
    pub source: String,
    pub status: String,
    pub processed: usize,
    pub total: usize,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct SyncSourceReport {
    pub source: String,
    pub status: String,
    pub count: usize,
    pub message: String,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct SyncReport {
    pub sources: Vec<SyncSourceReport>,
    pub total_upserted: usize,
    pub synced_at: String,
}
