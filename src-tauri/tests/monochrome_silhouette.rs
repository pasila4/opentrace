//! Seam 1, black-and-white tracing: dark pixels, judged by luma, become the mark. On a transparent
//! background a logo that is mostly light is traced as the silhouette of its opaque pixels, so the
//! Monochrome preset still gives a mark; in a mostly dark one, light details stay as holes.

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

const BRAND_BLUE: [u8; 4] = [0x22, 0x63, 0xFC, 255];
const NEAR_WHITE: [u8; 4] = [0xFD, 0xFC, 0xFD, 255];

/// How much of the pixel at (x, y) a disc of `radius` around (cx, cy) covers, from 0 to 1.
fn disc_coverage(x: u32, y: u32, cx: f64, cy: f64, radius: f64) -> f64 {
    let (dx, dy) = (f64::from(x) + 0.5 - cx, f64::from(y) + 0.5 - cy);
    (radius - (dx * dx + dy * dy).sqrt() + 0.5).clamp(0.0, 1.0)
}

/// `color` at `coverage`, the way an exporter that darkens its edge pixels writes it: both the
/// colour and the alpha fade out, so the half-covered rim of a white shape is mid-grey.
fn faded(color: [u8; 4], coverage: f64) -> [u8; 4] {
    color.map(|channel| (f64::from(channel) * coverage).round() as u8)
}

/// The reported logo at a quarter of its size: a mid-blue disc of radius 30 around (40, 128)
/// beside a larger near-white ring (radii 50 and 80) around (170, 128), both anti-aliased, on a
/// clear 256 x 256 canvas.
fn blue_shape_beside_a_white_ring() -> Vec<u8> {
    png(256, 256, |x, y| {
        let disc = disc_coverage(x, y, 40.0, 128.0, 30.0);
        if disc > 0.0 {
            return faded(BRAND_BLUE, disc);
        }
        let ring = disc_coverage(x, y, 170.0, 128.0, 80.0) - disc_coverage(x, y, 170.0, 128.0, 50.0);
        faded(NEAR_WHITE, ring)
    })
}

#[test]
fn a_blue_shape_beside_a_larger_white_ring_becomes_one_black_mark_covering_both() {
    for settings in [monochrome(), TraceSettings { upscale: true, ..monochrome() }] {
        let traced = trace_bytes(&blue_shape_beside_a_white_ring(), &settings).expect("trace");

        assert_eq!(unique_fills(&traced.svg), ["#000000"]);
        assert_output_rules(&traced.svg);
        // Two shapes that do not touch: the disc, and the ring with its clear middle as a hole.
        // Nothing else, so no speck from the darkened rim of the ring.
        let (shapes, subpaths) = (bounds_of_each(&traced.svg), subpath_counts(&traced.svg));
        assert_eq!(shapes.len(), 2, "{}", traced.svg);
        let disc = shapes.iter().position(|shape| shape.max_x < 80.0).expect("the disc");
        let ring = 1 - disc;
        assert!(shapes[disc].is_close_to([10.0, 98.0, 70.0, 158.0], 1.5), "{:?}", shapes[disc]);
        assert!(shapes[ring].is_close_to([90.0, 48.0, 250.0, 208.0], 1.5), "{:?}", shapes[ring]);
        assert_eq!((subpaths[disc], subpaths[ring]), (1, 2), "{}", traced.svg);
    }
}

#[test]
fn light_details_inside_a_dark_logo_on_transparency_stay_as_holes() {
    // A mid-blue disc of radius 50 with a small near-white dot of radius 12 in its middle.
    let badge = png(128, 128, |x, y| {
        let dot = disc_coverage(x, y, 64.0, 64.0, 12.0);
        if dot >= 0.5 {
            return NEAR_WHITE;
        }
        faded(BRAND_BLUE, disc_coverage(x, y, 64.0, 64.0, 50.0))
    });

    let traced = trace_bytes(&badge, &monochrome()).expect("trace");

    assert_eq!(unique_fills(&traced.svg), ["#000000"]);
    assert_eq!(subpath_counts(&traced.svg), [2], "the disc and its hole: {}", traced.svg);
    let mark = bounds_of_all(&traced.svg);
    assert!(mark.is_close_to([14.0, 14.0, 114.0, 114.0], 1.5), "{mark:?}");
    assert_output_rules(&traced.svg);
}

#[test]
fn mid_blue_and_mid_red_shapes_on_an_opaque_white_background_trace_as_black_shapes() {
    // Both colours are dark to the eye, yet the mean of their channels is above the midpoint.
    const MID_RED: [u8; 4] = [235, 64, 90, 255];
    let logo = png(160, 96, |x, y| {
        if !(28..68).contains(&y) {
            WHITE
        } else if (28..68).contains(&x) {
            BRAND_BLUE
        } else if (92..132).contains(&x) {
            MID_RED
        } else {
            WHITE
        }
    });
    let settings = TraceSettings { color_mode: ColorMode::Bw, ..TraceSettings::default() };

    let traced = trace_bytes(&logo, &settings).expect("trace");

    assert_eq!(unique_fills(&traced.svg), ["#000000"]);
    let mut shapes = bounds_of_each(&traced.svg);
    shapes.sort_by(|a, b| a.min_x.total_cmp(&b.min_x));
    assert_eq!(shapes.len(), 2, "{}", traced.svg);
    assert!(shapes[0].is_close_to([28.0, 28.0, 68.0, 68.0], 1.5), "{:?}", shapes[0]);
    assert!(shapes[1].is_close_to([92.0, 28.0, 132.0, 68.0], 1.5), "{:?}", shapes[1]);
    assert_output_rules(&traced.svg);
}
