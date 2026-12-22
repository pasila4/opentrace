//! Seam 1, image size: big images are traced smaller, small ones can be traced at 2x, and the
//! SVG always measures what the original image measures.

mod common;
mod geometry;

use common::*;
use geometry::*;
use opentrace_lib::settings::{CurveFitting, TraceSettings};
use opentrace_lib::vectorizer::{LoadedImage, trace_bytes};

fn root_size(svg: &str) -> [String; 3] {
    let doc = roxmltree::Document::parse(svg).expect("well-formed");
    let root = doc.root_element();
    ["viewBox", "width", "height"].map(|name| root.attribute(name).expect(name).to_string())
}

fn upscaled() -> TraceSettings {
    TraceSettings { upscale: true, ..TraceSettings::default() }
}

#[test]
fn an_upscaled_trace_still_reports_the_original_dimensions() {
    let image = two_shapes_on_white();

    let plain = trace_bytes(&image, &TraceSettings::default()).expect("trace");
    let doubled = trace_bytes(&image, &upscaled()).expect("trace");

    assert_eq!(root_size(&doubled.svg), ["0 0 128 96", "128", "96"]);
    assert_eq!((doubled.image.width, doubled.image.height), (128, 96));
    assert!(!doubled.downscaled);
    assert_ne!(doubled.svg, plain.svg, "the trace ran on different pixels");
    // The shapes sit where they sit in the original, not at twice the distance.
    let square = bounds_of_fill(&doubled.svg, "#1E3CC8");
    assert!(square.is_close_to([70.0, 40.0, 110.0, 80.0], 1.0), "{square:?}");
    let everything = bounds_of_all(&doubled.svg);
    assert!(everything.is_close_to([0.0, 0.0, 128.0, 96.0], 0.01), "{everything:?}");
    assert_output_rules(&doubled.svg);
}

/// A wide strip with a red disc on white, cheap to trace at any width.
fn strip(width: u32) -> Vec<u8> {
    png(width, 40, |x, y| {
        let (dx, dy) = (f64::from(x) + 0.5 - 30.0, f64::from(y) + 0.5 - 20.0);
        let coverage = (14.0 - (dx * dx + dy * dy).sqrt() + 0.5).clamp(0.0, 1.0);
        let mix = |under: u8, over: u8| {
            (f64::from(under) * (1.0 - coverage) + f64::from(over) * coverage).round() as u8
        };
        [mix(255, RED[0]), mix(255, RED[1]), mix(255, RED[2]), 255]
    })
}

#[test]
fn the_upscale_is_unavailable_above_2048_px_on_the_longest_side() {
    let at_limit = strip(2048);
    let over_limit = strip(2049);

    assert!(LoadedImage::decode(&at_limit).expect("decode").meta().can_upscale);
    assert!(!LoadedImage::decode(&over_limit).expect("decode").meta().can_upscale);
    // At the limit the toggle changes the trace; over it the toggle does nothing.
    assert_ne!(
        trace_bytes(&at_limit, &upscaled()).expect("trace").svg,
        trace_bytes(&at_limit, &TraceSettings::default()).expect("trace").svg
    );
    assert_eq!(
        trace_bytes(&over_limit, &upscaled()).expect("trace").svg,
        trace_bytes(&over_limit, &TraceSettings::default()).expect("trace").svg
    );
}

#[test]
fn upscaling_a_logo_on_transparency_adds_no_fringe_colours() {
    // Hard-edged shapes over clear black: enlarging must not smear the hidden black into them.
    let logo = png(96, 64, |x, y| {
        if (8..40).contains(&x) && (0..40).contains(&y) {
            RED
        } else if (56..88).contains(&x) && (16..56).contains(&y) {
            BLUE
        } else {
            [0, 0, 0, 0]
        }
    });
    let settings = TraceSettings {
        max_colors: None,
        filter_speckle: 0,
        color_precision: 8,
        curve_fitting: CurveFitting::Polygon,
        upscale: true,
        ..TraceSettings::default()
    };

    let traced = trace_bytes(&logo, &settings).expect("trace");

    assert_eq!(unique_fills(&traced.svg), ["#1E3CC8", "#DC2828"]);
    let red = bounds_of_fill(&traced.svg, "#DC2828");
    assert!(red.is_close_to([8.0, 0.0, 40.0, 40.0], 0.5), "{red:?}");
    assert_eq!(root_size(&traced.svg), ["0 0 96 64", "96", "64"]);
}

#[test]
fn an_image_over_4096_px_is_traced_smaller_and_says_so() {
    // 8192 x 64 with a blue block: traced at 4096 x 32, reported at full size.
    let wide = png(8192, 64, |x, y| {
        if (2000..6000).contains(&x) && (16..48).contains(&y) { BLUE } else { WHITE }
    });
    let settings = TraceSettings { curve_fitting: CurveFitting::Polygon, ..TraceSettings::default() };

    let traced = trace_bytes(&wide, &settings).expect("trace");

    assert!(traced.downscaled);
    assert_eq!(root_size(&traced.svg), ["0 0 8192 64", "8192", "64"]);
    assert_eq!((traced.image.width, traced.image.height), (8192, 64));
    // Background first, then the block (its colour is softened a little by the reduction).
    let colours = fills(&traced.svg);
    assert_eq!(colours.len(), 2, "{colours:?}");
    let block = bounds_of_fill(&traced.svg, &colours[1]);
    assert!(block.is_close_to([2000.0, 16.0, 6000.0, 48.0], 2.0), "{block:?}");
    let everything = bounds_of_all(&traced.svg);
    assert!(everything.is_close_to([0.0, 0.0, 8192.0, 64.0], 0.01), "{everything:?}");
    assert_output_rules(&traced.svg);
}

#[test]
fn an_image_of_exactly_4096_px_is_traced_at_full_size() {
    let traced = trace_bytes(&strip(4096), &TraceSettings::default()).expect("trace");

    assert!(!traced.downscaled);
    assert_eq!(root_size(&traced.svg), ["0 0 4096 40", "4096", "40"]);
}

#[test]
fn switching_the_upscale_on_and_off_retraces_the_loaded_image() {
    let mut loaded = LoadedImage::decode(&two_shapes_on_white()).expect("decode");
    let cancel = vtracer::CancelToken::new();

    let plain = loaded.trace(&TraceSettings::default(), &cancel).expect("trace");
    let doubled = loaded.trace(&upscaled(), &cancel).expect("trace");
    let plain_again = loaded.trace(&TraceSettings::default(), &cancel).expect("trace");

    assert_eq!(doubled.svg, trace_bytes(&two_shapes_on_white(), &upscaled()).expect("trace").svg);
    assert_ne!(doubled.svg, plain.svg);
    assert_eq!(plain_again.svg, plain.svg);
}

#[test]
fn the_original_shown_beside_the_vector_is_untouched_by_trace_preparation() {
    // Faint, half-opaque and solid pixels: the alpha cut would change the first two.
    let pixel = |x: u32, _: u32| -> [u8; 4] {
        match x % 3 {
            0 => [200, 30, 30, 90],
            1 => [30, 60, 200, 128],
            _ => [20, 160, 60, 255],
        }
    };
    let shown = |loaded: &LoadedImage| {
        image::load_from_memory(&loaded.original_png().expect("encode")).expect("png").to_rgba8()
    };

    let mut small = LoadedImage::decode(&png(48, 32, pixel)).expect("decode");
    small.trace(&upscaled(), &vtracer::CancelToken::new()).expect("trace");
    let large = LoadedImage::decode(&png(4100, 8, pixel)).expect("decode");

    for (loaded, size) in [(&small, (48, 32)), (&large, (4100, 8))] {
        let original = shown(loaded);
        assert_eq!(original.dimensions(), size);
        for (x, y, shown_pixel) in original.enumerate_pixels() {
            assert_eq!(shown_pixel.0, pixel(x, y), "pixel at {x},{y}");
        }
    }
}
