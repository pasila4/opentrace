//! The presets the control panel offers, traced through the same seam as the trace command.

mod common;

use common::*;
use opentrace_lib::presets::{self, PRESET_IDS};
use opentrace_lib::settings::{ColorMode, CurveFitting, Layering, TraceSettings};
use opentrace_lib::vectorizer::{LoadedImage, trace_bytes};
use vtracer::CancelToken;

#[test]
fn monochrome_preset_outputs_a_single_black_fill() {
    let monochrome = presets::settings("monochrome").expect("preset exists");

    for image in [two_shapes_on_white(), busy_image(7), busy_image(42)] {
        let traced = trace_bytes(&image, &monochrome).expect("trace");

        assert_eq!(unique_fills(&traced.svg), ["#000000"]);
        assert_output_rules(&traced.svg);
    }
}

#[test]
fn there_are_four_presets_and_canva_logo_is_the_default() {
    assert_eq!(PRESET_IDS, ["canva-logo", "monochrome", "geometric", "high-detail"]);
    assert_eq!(presets::settings("canva-logo"), Some(TraceSettings::default()));
    assert_eq!(presets::settings("no-such-preset"), None);
}

#[test]
fn geometric_preset_draws_straight_edges_only() {
    let geometric = presets::settings("geometric").expect("preset exists");
    assert_eq!(geometric.curve_fitting, CurveFitting::Polygon);

    let traced = trace_bytes(&two_shapes_on_white(), &geometric).expect("trace");

    assert_output_rules(&traced.svg);
    let doc = roxmltree::Document::parse(&traced.svg).expect("well-formed");
    for path in doc.root_element().children().filter(|node| node.is_element()) {
        let d = path.attribute("d").expect("path data");
        assert!(!d.contains(['C', 'c', 'S', 's', 'Q', 'q']), "curve command in a polygon trace: {d}");
    }
}

#[test]
fn high_detail_preset_keeps_more_colours_than_canva_logo() {
    let high_detail = presets::settings("high-detail").expect("preset exists");
    assert_eq!(high_detail.color_mode, ColorMode::Color);
    assert_eq!(high_detail.max_colors, None);
    let image = busy_image(42);

    let detailed = trace_bytes(&image, &high_detail).expect("trace");
    let logo = trace_bytes(&image, &TraceSettings::default()).expect("trace");

    assert!(
        detailed.stats.colors > logo.stats.colors,
        "high detail {} colours, canva logo {}",
        detailed.stats.colors,
        logo.stats.colors
    );
    assert_output_rules(&detailed.svg);
}

#[test]
fn every_preset_keeps_the_advanced_defaults_and_path_precision() {
    for id in PRESET_IDS {
        let preset = presets::settings(id).expect("preset exists");

        assert_eq!(preset.path_precision, 2, "{id}");
        assert_eq!(preset.corner_threshold, 60, "{id}");
        assert_eq!(preset.segment_length, 4.0, "{id}");
        assert_eq!(preset.splice_threshold, 45, "{id}");
        assert!(preset.to_config().build().is_ok(), "{id}");
    }
}

#[test]
fn switching_presets_on_a_loaded_image_matches_a_one_shot_trace() {
    // Presets change clustering settings, so the cached segmentation must not leak between them.
    let image = busy_image(7);
    let mut loaded = LoadedImage::decode(&image).expect("decode");

    for id in ["canva-logo", "monochrome", "high-detail", "canva-logo"] {
        let preset = presets::settings(id).expect("preset exists");

        let live = loaded.trace(&preset, &CancelToken::new()).expect("trace");

        assert_eq!(live.svg, trace_bytes(&image, &preset).expect("trace").svg, "{id}");
    }
    assert_eq!(presets::settings("canva-logo").map(|p| p.layering), Some(Layering::Cutout));
}

#[test]
fn a_fresh_trace_discards_the_cache_and_gives_the_same_result() {
    let mut loaded = LoadedImage::decode(&two_shapes_on_white()).expect("decode");
    let settings = TraceSettings::default();
    let cached = loaded.trace(&settings, &CancelToken::new()).expect("first trace");

    loaded.forget_segmentation();
    let fresh = loaded.trace(&settings, &CancelToken::new()).expect("fresh trace");

    assert_eq!(fresh.svg, cached.svg);
}
