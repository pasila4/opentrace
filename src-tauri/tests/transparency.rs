//! Seam 1, transparency: pixels below alpha 128 are background and leave no path; the rest are
//! traced as fully opaque in their own colour.

mod common;
mod geometry;

use common::*;
use geometry::*;
use opentrace_lib::settings::{ColorMode, CurveFitting, Layering, TraceSettings};
use opentrace_lib::vectorizer::{LoadedImage, trace_bytes};

const CLEAR_WHITE: [u8; 4] = [255, 255, 255, 0];
const CLEAR_BLACK: [u8; 4] = [0, 0, 0, 0];

/// The red disc and blue square of `two_shapes_pixel`, anti-aliased into a transparent canvas
/// whose hidden colour is `clear`.
fn logo_on(clear: [u8; 4]) -> Vec<u8> {
    png(128, 96, move |x, y| {
        if (70..110).contains(&x) && (40..80).contains(&y) {
            return BLUE;
        }
        let (dx, dy) = (f64::from(x) + 0.5 - 36.0, f64::from(y) + 0.5 - 36.0);
        let coverage = (24.0 - (dx * dx + dy * dy).sqrt() + 0.5).clamp(0.0, 1.0);
        if coverage == 0.0 { clear } else { [RED[0], RED[1], RED[2], (coverage * 255.0).round() as u8] }
    })
}

#[test]
fn a_logo_on_a_transparent_background_has_no_background_path() {
    for clear in [CLEAR_WHITE, CLEAR_BLACK] {
        let logo = logo_on(clear);
        for layering in [Layering::Cutout, Layering::Stacked] {
            for curve_fitting in [CurveFitting::Spline, CurveFitting::Polygon, CurveFitting::Pixel] {
                let settings = TraceSettings { layering, curve_fitting, ..TraceSettings::default() };

                let traced = trace_bytes(&logo, &settings).expect("trace");

                // No white box, no black box: just the disc and the square in their own colours.
                assert_eq!(
                    unique_fills(&traced.svg),
                    ["#1E3CC8", "#DC2828"],
                    "{layering:?} {curve_fitting:?} over {clear:?}"
                );
                assert_output_rules(&traced.svg);
            }
        }
    }
}

#[test]
fn a_small_transparent_area_is_left_out_too() {
    // Mostly opaque: a white card with a red block and one transparent corner hiding black.
    let card = png(128, 128, |x, y| {
        if x < 10 && y < 10 {
            CLEAR_BLACK
        } else if (40..90).contains(&x) && y < 60 {
            RED
        } else {
            WHITE
        }
    });
    for layering in [Layering::Cutout, Layering::Stacked] {
        let settings = TraceSettings { layering, ..TraceSettings::default() };

        let traced = trace_bytes(&card, &settings).expect("trace");

        assert_eq!(unique_fills(&traced.svg), ["#DC2828", "#FFFFFF"], "{layering:?}");
        // The red block touches the top edge and must still sit exactly where it was drawn.
        let red = bounds_of_fill(&traced.svg, "#DC2828");
        assert!(red.is_close_to([40.0, 0.0, 90.0, 60.0], 1.0), "{layering:?}: {red:?}");
    }
}

#[test]
fn pixels_below_alpha_128_leave_no_path_and_the_rest_are_traced_in_their_own_colour() {
    // Three squares on a clear canvas: red at alpha 127, blue at alpha 128, green at alpha 200.
    let green = [20, 160, 60];
    let squares = png(160, 64, move |x, y| {
        if !(16..48).contains(&y) {
            return CLEAR_WHITE;
        }
        match x {
            16..48 => [RED[0], RED[1], RED[2], 127],
            64..96 => [BLUE[0], BLUE[1], BLUE[2], 128],
            112..144 => [green[0], green[1], green[2], 200],
            _ => CLEAR_WHITE,
        }
    });
    for layering in [Layering::Cutout, Layering::Stacked] {
        let settings = TraceSettings {
            layering,
            curve_fitting: CurveFitting::Pixel,
            max_colors: None,
            ..TraceSettings::default()
        };

        let traced = trace_bytes(&squares, &settings).expect("trace");

        // The faint red square is gone; blue and green keep their exact colours, not a blend
        // with whatever is behind them.
        assert_eq!(unique_fills(&traced.svg), ["#14A03C", "#1E3CC8"], "{layering:?}");
        let blue = bounds_of_fill(&traced.svg, "#1E3CC8");
        assert!(blue.is_close_to([64.0, 16.0, 96.0, 48.0], 0.01), "{layering:?}: {blue:?}");
    }
}

#[test]
fn black_and_white_mode_leaves_a_transparent_background_out() {
    // A dark ring; what colour hides under the transparent pixels must make no difference.
    let ring = |clear: [u8; 4]| {
        png(96, 96, move |x, y| {
            let (dx, dy) = (f64::from(x) + 0.5 - 48.0, f64::from(y) + 0.5 - 48.0);
            let distance = (dx * dx + dy * dy).sqrt();
            if (20.0..36.0).contains(&distance) { [20, 20, 30, 255] } else { clear }
        })
    };
    let settings = TraceSettings { color_mode: ColorMode::Bw, ..TraceSettings::default() };

    let on_white = trace_bytes(&ring(WHITE), &settings).expect("trace");
    let on_clear_white = trace_bytes(&ring(CLEAR_WHITE), &settings).expect("trace");
    let on_clear_black = trace_bytes(&ring(CLEAR_BLACK), &settings).expect("trace");

    assert_eq!(unique_fills(&on_white.svg), ["#000000"]);
    let ring_bounds = bounds_of_all(&on_white.svg);
    assert!(ring_bounds.is_close_to([12.0, 12.0, 84.0, 84.0], 1.5), "{ring_bounds:?}");
    assert_eq!(on_clear_white.svg, on_white.svg);
    assert_eq!(on_clear_black.svg, on_white.svg);
}

#[test]
fn the_image_details_say_whether_the_original_has_transparency() {
    let opaque = LoadedImage::decode(&two_shapes_on_white()).expect("decode");
    let clear_background = LoadedImage::decode(&logo_on(CLEAR_WHITE)).expect("decode");
    let faint_tint = LoadedImage::decode(&png(32, 32, |_, _| [10, 20, 30, 254])).expect("decode");

    assert!(!opaque.meta().has_transparency);
    assert!(clear_background.meta().has_transparency);
    assert!(faint_tint.meta().has_transparency);
}

#[test]
fn an_image_with_nothing_opaque_enough_to_trace_is_a_clear_error() {
    let ghost = png(64, 64, |_, _| [200, 30, 30, 90]);
    for color_mode in [ColorMode::Color, ColorMode::Bw] {
        let settings = TraceSettings { color_mode, ..TraceSettings::default() };

        let result = trace_bytes(&ghost, &settings);

        let error = result.expect_err("nothing to trace");
        assert_eq!(
            error.to_string(),
            "The image is fully transparent, so there is nothing to trace."
        );
    }
}
