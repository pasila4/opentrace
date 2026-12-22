//! The settings object of the trace contract and its mapping onto vtracer's `Config`.

use serde::{Deserialize, Serialize};
use vtracer::{Clustering, Config, FitMode, Hierarchical};

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub enum ColorMode {
    Color,
    Bw,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub enum Layering {
    /// Non-overlapping shapes.
    Cutout,
    /// Shapes painted on top of each other.
    Stacked,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub enum CurveFitting {
    Spline,
    Polygon,
    Pixel,
}

/// Everything the user can tune about a trace. `Default` is the Canva Logo preset.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase", default)]
pub struct TraceSettings {
    pub color_mode: ColorMode,
    pub layering: Layering,
    pub curve_fitting: CurveFitting,
    /// `None` leaves the palette uncapped; otherwise 2–16.
    pub max_colors: Option<usize>,
    /// 0–16: shapes smaller than this many pixels of the original across are dropped.
    pub filter_speckle: usize,
    /// 1–8 significant bits per colour channel.
    pub color_precision: i32,
    /// 0–255 colour difference between gradient layers.
    pub layer_difference: i32,
    /// `None` is off; otherwise a tolerance of 0.5–3 px of the original.
    pub simplify: Option<f64>,
    /// 1–8 decimal places in path coordinates.
    pub path_precision: u32,
    /// 0–180 degrees.
    pub corner_threshold: i32,
    /// 3.5–10.
    pub segment_length: f64,
    /// 0–180 degrees.
    pub splice_threshold: i32,
    /// Trace a copy enlarged 2x with Lanczos3. Ignored for images over 2048 px on the longest side.
    pub upscale: bool,
    /// Clear the flat backdrop of an opaque image before tracing. Has no effect on an image
    /// that already has transparency, or one whose border has no dominant colour.
    pub remove_background: bool,
    /// Also clear backdrop-coloured areas the shapes surround, such as the inside of an "O".
    /// Only used when `remove_background` is on.
    pub remove_enclosed: bool,
    /// `None` measures the tolerance from the image, between 4 and 40; otherwise 0–64, the
    /// largest difference in any colour channel (of 255) that still counts as backdrop.
    pub background_tolerance: Option<u8>,
}

impl Default for TraceSettings {
    fn default() -> Self {
        Self {
            color_mode: ColorMode::Color,
            layering: Layering::Cutout,
            curve_fitting: CurveFitting::Spline,
            max_colors: Some(5),
            filter_speckle: 4,
            color_precision: 6,
            layer_difference: 16,
            simplify: Some(0.7),
            path_precision: 2,
            corner_threshold: 60,
            segment_length: 4.0,
            splice_threshold: 45,
            upscale: false,
            remove_background: false,
            remove_enclosed: false,
            background_tolerance: None,
        }
    }
}

impl TraceSettings {
    /// Path precision clamped to the supported range.
    pub fn precision(&self) -> u32 {
        self.path_precision.clamp(1, 8)
    }

    /// Maps the settings onto a vtracer `Config`, clamping every value to the range the app offers.
    ///
    /// `optimize` is 0 because the vectorizer rounds and cleans the document itself, after any
    /// coordinate mapping, and so that vtracer never groups fills.
    pub fn to_config(&self) -> Config {
        Config {
            clustering: match self.color_mode {
                ColorMode::Color => Clustering::ColorCluster,
                ColorMode::Bw => Clustering::Binary,
            },
            hierarchical: match self.layering {
                Layering::Cutout => Hierarchical::Cutout,
                Layering::Stacked => Hierarchical::Stacked,
            },
            mode: match self.curve_fitting {
                CurveFitting::Spline => FitMode::Spline,
                CurveFitting::Polygon => FitMode::Polygon,
                CurveFitting::Pixel => FitMode::Pixel,
            },
            max_colors: self.max_colors.map(|n| n.clamp(2, 16)),
            filter_speckle: self.filter_speckle.min(16),
            color_precision: self.color_precision.clamp(1, 8),
            layer_difference: self.layer_difference.clamp(0, 255),
            simplify: self.simplify.map(|tolerance| tolerance.clamp(0.5, 3.0)),
            path_precision: Some(self.precision()),
            corner_threshold: self.corner_threshold.clamp(0, 180),
            length_threshold: self.segment_length.clamp(3.5, 10.0),
            splice_threshold: self.splice_threshold.clamp(0, 180),
            optimize: 0,
            ..Config::default()
        }
    }
}
