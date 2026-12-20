//! Contracts shared by the binary encoder, Worker and Studio.
use serde::{Deserialize, Serialize};
#[cfg(feature = "bindings")]
use ts_rs::TS;

#[derive(Debug, Deserialize, Serialize)]
#[cfg_attr(feature = "bindings", derive(TS))]
#[serde(rename_all = "lowercase")]
pub enum MediaKind {
    Audio,
    Video,
}

#[derive(Debug, Deserialize, Serialize)]
#[cfg_attr(feature = "bindings", derive(TS))]
pub struct SampleIndex {
    pub kind: MediaKind,
    pub description: String,
    pub sizes: Vec<u32>,
    pub duration: u32,
}

#[derive(Debug, Deserialize, Serialize)]
#[cfg_attr(feature = "bindings", derive(TS))]
pub struct TitleCard {
    pub title: String,
    pub label: String,
    pub colors: [String; 4],
    pub motion: u32,
}

#[derive(Debug, Deserialize, Serialize)]
#[cfg_attr(feature = "bindings", derive(TS))]
pub struct EditPlan {
    pub duration: f64,
    pub aspect: String,
    pub cuts: Vec<f64>,
    pub palette: Vec<String>,
    pub motion: f64,
    pub transition: String,
    #[serde(skip_serializing_if = "Option::is_none")]
    #[cfg_attr(feature = "bindings", ts(optional))]
    pub look: Option<String>,
}

#[derive(Debug, Deserialize, Serialize)]
#[cfg_attr(feature = "bindings", derive(TS))]
pub struct ManualSettings {
    pub aspect: String,
    pub seconds: f64,
}

#[derive(Debug, Deserialize, Serialize)]
#[cfg_attr(feature = "bindings", derive(TS))]
#[serde(rename_all = "camelCase")]
pub struct Project {
    pub brief: String,
    pub seconds: f64,
    pub look: String,
    pub aspect: String,
    pub uhd: bool,
    pub photo_count: u32,
    pub reference: Option<EditPlan>,
    pub sound: bool,
    pub photos: Vec<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    #[cfg_attr(feature = "bindings", ts(optional))]
    pub manual_settings: Option<ManualSettings>,
}

#[derive(Debug, Deserialize, Serialize)]
#[cfg_attr(feature = "bindings", derive(TS))]
#[serde(rename_all = "camelCase")]
pub struct Share {
    pub digest: String,
    pub expires_at: f64,
}

#[derive(Debug, Deserialize, Serialize)]
#[cfg_attr(feature = "bindings", derive(TS))]
#[serde(rename_all = "camelCase")]
pub struct Snapshot {
    pub id: String,
    pub name: String,
    pub video: bool,
    pub project: Project,
    pub created_at: f64,
    pub expires_at: f64,
    #[serde(skip_serializing_if = "Option::is_none")]
    #[cfg_attr(feature = "bindings", ts(optional))]
    pub share: Option<Share>,
}

#[cfg(test)]
mod pixel;
