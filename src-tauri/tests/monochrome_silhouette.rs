//! Seam 1, Monochrome on a transparent background: a logo too light for the black-and-white
//! threshold is traced as the silhouette of its opaque pixels, so the preset still gives a mark.

mod common;
mod geometry;

use common::*;
use geometry::*;
use opentrace_lib::presets;
use opentrace_lib::settings::{ColorMode, TraceSettings};
use opentrace_lib::vectorizer::trace_bytes;

const CLEAR: [u8; 4] = [0, 0, 0, 0];
const YELLOW: [u8; 4] = [250, 210, 40, 255];
const DARK: [u8; 4] = [20, 20, 30, 255];

/// A 40 x 40 square of `color` at (28, 28) on a clear 96 x 96 canvas.
fn square_on_clear(color: [u8; 4]) -> Vec<u8> {
    png(96, 96, move |x, y| if (28..68).contains(&x) && (28..68).contains(&y) { color } else { CLEAR })
}

fn monochrome() -> TraceSettings {
    presets::settings("monochrome").expect("the Monochrome preset")
}

#[test]
fn a_light_logo_on_transparency_becomes_a_single_black_mark() {
    for light in [WHITE, YELLOW] {
        for settings in [monochrome(), TraceSettings { upscale: true, ..monochrome() }] {
            let traced = trace_bytes(&square_on_clear(light), &settings).expect("trace");

            assert_eq!(unique_fills(&traced.svg), ["#000000"], "{light:?}");
            let mark = bounds_of_all(&traced.svg);
            assert!(mark.is_close_to([28.0, 28.0, 68.0, 68.0], 1.5), "{light:?}: {mark:?}");
            assert_output_rules(&traced.svg);
        }
    }
}

#[test]
fn a_dark_logo_on_transparency_is_traced_by_the_threshold_as_before() {
    // A dark square with a light square beside it: only the dark one is the mark.
    let both = png(160, 96, |x, y| {
        if !(28..68).contains(&y) {
            CLEAR
        } else if (28..68).contains(&x) {
            DARK
        } else if (92..132).contains(&x) {
            YELLOW
        } else {
            CLEAR
        }
    });

    let traced = trace_bytes(&both, &monochrome()).expect("trace");

    assert_eq!(unique_fills(&traced.svg), ["#000000"]);
    let mark = bounds_of_all(&traced.svg);
    assert!(mark.is_close_to([28.0, 28.0, 68.0, 68.0], 1.5), "{mark:?}");
}

#[test]
fn an_opaque_image_is_never_replaced_by_its_silhouette() {
    // No transparency: the silhouette would be the whole canvas, which is no mark at all.
    let light = png(96, 96, |x, y| if (28..68).contains(&x) && (28..68).contains(&y) { YELLOW } else { WHITE });
    let settings = TraceSettings { color_mode: ColorMode::Bw, ..TraceSettings::default() };

    let traced = trace_bytes(&light, &settings).expect("trace");

    assert_eq!(traced.stats.paths, 0, "{}", traced.svg);
}
