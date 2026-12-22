//! Seam 1 (the trace function): "Optimize for Canva" sets max colours to 5 and retraces.

mod common;

use common::*;
use opentrace_lib::presets;
use opentrace_lib::settings::{ColorMode, TraceSettings};
use opentrace_lib::vectorizer::LoadedImage;
use vtracer::CancelToken;

/// What the "Optimize for Canva" action does to the settings in the window.
fn optimized_for_canva(settings: &TraceSettings) -> TraceSettings {
    TraceSettings { max_colors: Some(5), ..settings.clone() }
}

#[test]
fn optimizing_an_uncapped_trace_brings_it_down_to_five_colours() {
    let uncapped = TraceSettings { max_colors: None, ..TraceSettings::default() };
    let mut loaded = LoadedImage::decode(&busy_image(42)).expect("decode");
    let before = loaded.trace(&uncapped, &CancelToken::new()).expect("trace");
    assert!(before.stats.colors > 5, "the test image needs more than five colours uncapped");

    let after = loaded.trace(&optimized_for_canva(&uncapped), &CancelToken::new()).expect("retrace");

    let colours = unique_fills(&after.svg);
    assert!((2..=5).contains(&colours.len()), "{colours:?}");
    assert_eq!(after.stats.colors, colours.len());
    assert_output_rules(&after.svg);
}

#[test]
fn every_colour_preset_stays_within_five_colours_once_optimized() {
    for seed in 1..=6u64 {
        let mut loaded =
            LoadedImage::decode(&busy_image(seed.wrapping_mul(0x9E37_79B9_7F4A_7C15))).expect("decode");
        for id in presets::PRESET_IDS {
            let preset = presets::settings(id).expect("preset");
            if preset.color_mode != ColorMode::Color {
                continue;
            }
            // Trace as the preset first, as the window does before the user clicks the action.
            loaded.trace(&preset, &CancelToken::new()).expect("trace");

            let traced =
                loaded.trace(&optimized_for_canva(&preset), &CancelToken::new()).expect("retrace");

            let colours = unique_fills(&traced.svg);
            assert!(
                colours.len() <= 5,
                "preset {id}, seed {seed}: {} colours after optimizing: {colours:?}",
                colours.len()
            );
        }
    }
}
