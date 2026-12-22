//! The named presets of the control panel.
//!
//! The values live in `src/lib/presets.json`, the same file the frontend reads, so the settings
//! tested here are exactly the ones the window sends with each trace.

use std::collections::BTreeMap;

use crate::settings::TraceSettings;

/// Preset ids in the order the control panel lists them. The first is the default.
pub const PRESET_IDS: [&str; 4] = ["canva-logo", "monochrome", "geometric", "high-detail"];

const PRESETS_JSON: &str =
    include_str!(concat!(env!("CARGO_MANIFEST_DIR"), "/../src/lib/presets.json"));

/// The settings a preset starts from, or `None` when no preset has that id.
pub fn settings(id: &str) -> Option<TraceSettings> {
    let mut presets: BTreeMap<String, TraceSettings> =
        serde_json::from_str(PRESETS_JSON).expect("presets.json holds valid trace settings");
    presets.remove(id)
}
