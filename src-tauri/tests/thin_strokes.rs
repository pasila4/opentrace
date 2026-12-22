//! Seam 1, thin strokes: a stroke of one or two pixels beside a clear background keeps its own
//! colour when the colour cap is on.

mod common;
mod geometry;

use common::*;
use geometry::*;
use opentrace_lib::settings::{Layering, TraceSettings};
use opentrace_lib::vectorizer::trace_bytes;

const CLEAR: [u8; 4] = [0, 0, 0, 0];
const BLACK: [u8; 4] = [0, 0, 0, 255];

/// A 56 x 56 white square with a black outline `stroke` px wide, on a 96 x 96 canvas of `around`.
fn outlined_square(stroke: u32, around: [u8; 4]) -> Vec<u8> {
    png(96, 96, move |x, y| {
        let inside = |margin: u32| (margin..96 - margin).contains(&x) && (margin..96 - margin).contains(&y);
        if inside(20 + stroke) {
            WHITE
        } else if inside(20) {
            BLACK
        } else {
            around
        }
    })
}

fn capped(layering: Layering) -> TraceSettings {
    let settings = TraceSettings { layering, filter_speckle: 0, ..TraceSettings::default() };
    assert_eq!(settings.max_colors, Some(5));
    settings
}

#[test]
fn a_thin_outline_on_a_clear_background_keeps_its_colour() {
    for stroke in [1, 2, 3] {
        for layering in [Layering::Cutout, Layering::Stacked] {
            let traced = trace_bytes(&outlined_square(stroke, CLEAR), &capped(layering)).expect("trace");

            assert_eq!(unique_fills(&traced.svg), ["#000000", "#FFFFFF"], "{stroke} px, {layering:?}");
            let outline = bounds_of_fill(&traced.svg, "#000000");
            assert!(outline.is_close_to([20.0, 20.0, 76.0, 76.0], 0.5), "{stroke} px: {outline:?}");
            assert_output_rules(&traced.svg);
        }
    }
}

#[test]
fn a_thin_outline_survives_background_removal() {
    for stroke in [1, 2] {
        for layering in [Layering::Cutout, Layering::Stacked] {
            let settings = TraceSettings { remove_background: true, ..capped(layering) };

            let traced = trace_bytes(&outlined_square(stroke, RED), &settings).expect("trace");

            assert_eq!(unique_fills(&traced.svg), ["#000000", "#FFFFFF"], "{stroke} px, {layering:?}");
            assert_output_rules(&traced.svg);
        }
    }
}

#[test]
fn a_thin_line_alone_on_a_clear_background_is_traced() {
    // A red square with a 2 px black line beside it, touching nothing.
    let image = png(96, 96, |x, y| {
        if (20..60).contains(&x) && (20..60).contains(&y) {
            RED
        } else if (70..72).contains(&x) && (20..60).contains(&y) {
            BLACK
        } else {
            CLEAR
        }
    });

    let traced = trace_bytes(&image, &capped(Layering::Cutout)).expect("trace");

    assert_eq!(unique_fills(&traced.svg), ["#000000", "#DC2828"]);
    let line = bounds_of_fill(&traced.svg, "#000000");
    assert!(line.is_close_to([70.0, 20.0, 72.0, 60.0], 0.5), "{line:?}");
}

#[test]
fn thin_strokes_never_break_the_colour_cap() {
    // Five fills use the whole palette, so the outline has no slot and takes the nearest colour.
    let fills = [RED, BLUE, [30, 160, 60, 255], [240, 200, 30, 255], [150, 60, 180, 255]];
    let image = png(120, 96, move |x, y| {
        let inside = |margin: u32| (margin..120 - margin).contains(&x) && (margin..96 - margin).contains(&y);
        if inside(12) {
            fills[((x - 12) / 20).min(4) as usize]
        } else if inside(10) {
            BLACK
        } else {
            CLEAR
        }
    });

    for layering in [Layering::Cutout, Layering::Stacked] {
        let traced = trace_bytes(&image, &capped(layering)).expect("trace");

        assert!(unique_fills(&traced.svg).len() <= 5, "{:?}", unique_fills(&traced.svg));
        assert_eq!(traced.stats.colors, unique_fills(&traced.svg).len());
    }
}
