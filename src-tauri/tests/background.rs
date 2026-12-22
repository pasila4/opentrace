//! Seam 1, background removal: the flat backdrop of an opaque image is cleared before the trace,
//! so the SVG holds the logo and nothing else.

mod common;
mod geometry;

use common::*;
use geometry::*;
use image::ImageFormat;
use opentrace_lib::error::TraceError;
use opentrace_lib::presets;
use opentrace_lib::settings::{CurveFitting, Layering, TraceSettings};
use opentrace_lib::vectorizer::{Background, LoadedImage, TraceOutput, trace_bytes};
use vtracer::CancelToken;

const NAVY: [u8; 4] = [16, 32, 64, 255];
const BLACK: [u8; 4] = [0, 0, 0, 255];
const LIGHT_GREY: [u8; 4] = [235, 235, 235, 255];

/// Traces through the seam and holds every SVG that comes out to the output rules.
fn trace(bytes: &[u8], settings: &TraceSettings) -> Result<TraceOutput, TraceError> {
    let traced = trace_bytes(bytes, settings);
    if let Ok(traced) = &traced {
        assert_output_rules(&traced.svg);
    }
    traced
}

fn removing() -> TraceSettings {
    TraceSettings { remove_background: true, ..TraceSettings::default() }
}

fn removed(color: &str, tolerance: u8) -> Background {
    Background::Removed { color: color.to_string(), tolerance }
}

fn blend(under: [u8; 4], over: [u8; 4], coverage: f64) -> [u8; 4] {
    let mix = |a: u8, b: u8| (f64::from(a) * (1.0 - coverage) + f64::from(b) * coverage).round() as u8;
    [mix(under[0], over[0]), mix(under[1], over[1]), mix(under[2], over[2]), 255]
}

/// How much of pixel (x, y) an anti-aliased disc of `radius` around (cx, cy) covers.
fn disc(x: u32, y: u32, cx: f64, cy: f64, radius: f64) -> f64 {
    let (dx, dy) = (f64::from(x) + 0.5 - cx, f64::from(y) + 0.5 - cy);
    (radius - (dx * dx + dy * dy).sqrt() + 0.5).clamp(0.0, 1.0)
}

/// The two shapes of `two_shapes_pixel` on a transparent canvas instead of a white one.
fn two_shapes_on_clear() -> Vec<u8> {
    png(128, 96, |x, y| {
        if (70..110).contains(&x) && (40..80).contains(&y) {
            return BLUE;
        }
        let coverage = disc(x, y, 36.0, 36.0, 24.0);
        if coverage == 0.0 { [0, 0, 0, 0] } else { [RED[0], RED[1], RED[2], (coverage * 255.0).round() as u8] }
    })
}

/// A black ring, anti-aliased inside and out, on a white 96 x 96 canvas.
fn ring_on_white() -> Vec<u8> {
    png(96, 96, |x, y| {
        let coverage = disc(x, y, 48.0, 48.0, 36.0) - disc(x, y, 48.0, 48.0, 20.0);
        blend(WHITE, BLACK, coverage)
    })
}

/// A blue badge on a white page, with a white square inside the badge.
fn badge_on_white() -> Vec<u8> {
    png(120, 100, |x, y| {
        if (50..70).contains(&x) && (40..60).contains(&y) {
            WHITE
        } else if (20..100).contains(&x) && (20..80).contains(&y) {
            BLUE
        } else {
            WHITE
        }
    })
}

/// A light grey square and a red square on a white canvas.
fn grey_and_red_on_white() -> Vec<u8> {
    png(120, 80, |x, y| {
        if (10..50).contains(&x) && (20..60).contains(&y) {
            LIGHT_GREY
        } else if (70..110).contains(&x) && (20..60).contains(&y) {
            RED
        } else {
            WHITE
        }
    })
}

/// A white disc, anti-aliased, on a navy 96 x 96 canvas.
fn white_disc_on_navy() -> Vec<u8> {
    png(96, 96, |x, y| blend(NAVY, WHITE, disc(x, y, 48.0, 48.0, 24.0)))
}

/// The largest channel difference between a `#RRGGBB` fill and white.
fn distance_from_white(fill: &str) -> u8 {
    (0..3).map(|c| 255 - u8::from_str_radix(&fill[1 + 2 * c..3 + 2 * c], 16).expect("hex")).max().unwrap()
}

#[test]
fn a_logo_on_a_white_backdrop_traces_to_its_own_colours_only() {
    let logo = two_shapes_on_white();
    for layering in [Layering::Cutout, Layering::Stacked] {
        for curve_fitting in [CurveFitting::Spline, CurveFitting::Polygon, CurveFitting::Pixel] {
            let settings = TraceSettings { layering, curve_fitting, ..removing() };

            let traced = trace(&logo, &settings).expect("trace");

            // No white box and no pink rim: the disc and the square in their own colours.
            assert_eq!(
                unique_fills(&traced.svg),
                ["#1E3CC8", "#DC2828"],
                "{layering:?} {curve_fitting:?}"
            );
            assert_eq!(traced.background, removed("#FFFFFF", 4));
        }
    }
}

#[test]
fn the_edge_sits_where_it_does_for_the_same_logo_on_transparency() {
    let on_white = trace(&two_shapes_on_white(), &removing()).expect("trace");
    let on_clear = trace(&two_shapes_on_clear(), &TraceSettings::default()).expect("trace");

    for fill in ["#DC2828", "#1E3CC8"] {
        let (white, clear) = (bounds_of_fill(&on_white.svg, fill), bounds_of_fill(&on_clear.svg, fill));
        let expected = [clear.min_x, clear.min_y, clear.max_x, clear.max_y];
        assert!(white.is_close_to(expected, 0.5), "{fill}: {white:?} against {clear:?}");
    }
    // The disc is neither shrunk nor fattened: radius 24 around (36, 36).
    let disc = bounds_of_fill(&on_white.svg, "#DC2828");
    assert!(disc.is_close_to([12.0, 12.0, 60.0, 60.0], 0.75), "{disc:?}");
}

#[test]
fn an_enclosed_area_is_kept_unless_asked_for() {
    let ring = ring_on_white();

    let kept = trace(&ring, &removing()).expect("trace");
    let cleared =
        trace(&ring, &TraceSettings { remove_enclosed: true, ..removing() }).expect("trace");

    // The rim inside the ring is not next to anything cleared, so it is traced as before and
    // tints both colours slightly.
    let fills = unique_fills(&kept.svg);
    let [black, white] = fills.as_slice() else { panic!("expected the ring and its centre: {fills:?}") };
    assert!(distance_from_white(black) > 245 && distance_from_white(white) < 10, "{fills:?}");
    let centre = bounds_of_fill(&kept.svg, white);
    assert!(centre.is_close_to([28.0, 28.0, 68.0, 68.0], 1.0), "{centre:?}");
    // With the centre cleared the ring is one black path with a hole in it.
    assert_eq!(unique_fills(&cleared.svg), ["#000000"]);
    assert_eq!(subpath_counts(&cleared.svg), [2]);
    let ring = bounds_of_all(&cleared.svg);
    assert!(ring.is_close_to([12.0, 12.0, 84.0, 84.0], 0.75), "{ring:?}");
}

#[test]
fn a_thin_stroke_keeps_its_thickness() {
    // A black circle drawn with a 2 px stroke: outer radius 30, inner radius 28.
    let stroke = png(96, 96, |x, y| {
        blend(WHITE, BLACK, disc(x, y, 48.0, 48.0, 30.0) - disc(x, y, 48.0, 48.0, 28.0))
    });
    let settings = TraceSettings { filter_speckle: 0, ..removing() };

    let traced = trace(&stroke, &settings).expect("trace");

    // The stroke and the white it surrounds: the stroke is as wide as it was drawn.
    let fills = unique_fills(&traced.svg);
    let [black, white] = fills.as_slice() else { panic!("expected the stroke and its centre: {fills:?}") };
    let outer = bounds_of_fill(&traced.svg, black);
    assert!(outer.is_close_to([18.0, 18.0, 78.0, 78.0], 0.75), "{outer:?}");
    let inner = bounds_of_fill(&traced.svg, white);
    assert!(inner.is_close_to([20.0, 20.0, 76.0, 76.0], 0.75), "{inner:?}");

    // With the centre cleared too, a 3 px stroke is still one unbroken ring. A 2 px one is not:
    // cut hard on both sides, its anti-aliased pixels only touch at their corners in places.
    let stroke = png(96, 96, |x, y| {
        blend(WHITE, BLACK, disc(x, y, 48.0, 48.0, 30.0) - disc(x, y, 48.0, 48.0, 27.0))
    });
    let cleared = trace(&stroke, &TraceSettings { remove_enclosed: true, ..removing() }).expect("trace");
    assert_eq!(subpath_counts(&cleared.svg), [2]);
    let outer = bounds_of_all(&cleared.svg);
    assert!(outer.is_close_to([18.0, 18.0, 78.0, 78.0], 0.75), "{outer:?}");
}

#[test]
fn backdrop_coloured_parts_of_the_logo_are_kept() {
    let traced = trace(&badge_on_white(), &removing()).expect("trace");

    assert_eq!(unique_fills(&traced.svg), ["#1E3CC8", "#FFFFFF"]);
    let inner = bounds_of_fill(&traced.svg, "#FFFFFF");
    assert!(inner.is_close_to([50.0, 40.0, 70.0, 60.0], 1.0), "{inner:?}");
    let badge = bounds_of_fill(&traced.svg, "#1E3CC8");
    assert!(badge.is_close_to([20.0, 20.0, 100.0, 80.0], 1.0), "{badge:?}");
}

#[test]
fn compression_noise_goes_with_the_backdrop() {
    let jpeg = encode(128, 96, two_shapes_pixel, ImageFormat::Jpeg);

    let plain = trace(&jpeg, &TraceSettings::default()).expect("trace");
    let traced = trace(&jpeg, &removing()).expect("trace");

    assert!(unique_fills(&plain.svg).iter().any(|fill| distance_from_white(fill) < 40));
    // Nothing pale is left: no specks, no haze around the shapes.
    for fill in unique_fills(&traced.svg) {
        assert!(distance_from_white(&fill) > 100, "{fill} is left over from the backdrop");
    }
    let Background::Removed { tolerance, .. } = traced.background else {
        panic!("the backdrop was not removed: {:?}", traced.background);
    };
    assert!(tolerance > 4, "the tolerance did not widen for the noise: {tolerance}");
    // The shapes are still where they were drawn.
    let everything = bounds_of_all(&traced.svg);
    assert!(everything.is_close_to([12.0, 12.0, 110.0, 80.0], 1.5), "{everything:?}");
}

#[test]
fn a_pale_colour_on_a_clean_backdrop_is_kept() {
    let traced = trace(&grey_and_red_on_white(), &removing()).expect("trace");

    assert_eq!(unique_fills(&traced.svg), ["#DC2828", "#EBEBEB"]);
    let grey = bounds_of_fill(&traced.svg, "#EBEBEB");
    assert!(grey.is_close_to([10.0, 20.0, 50.0, 60.0], 1.0), "{grey:?}");
}

#[test]
fn an_explicit_tolerance_replaces_the_measured_one() {
    // Wider than measured: the pale square now counts as backdrop.
    let wide = TraceSettings { background_tolerance: Some(30), ..removing() };
    let traced = trace(&grey_and_red_on_white(), &wide).expect("trace");
    assert_eq!(unique_fills(&traced.svg), ["#DC2828"]);
    assert_eq!(traced.background, removed("#FFFFFF", 30));

    // Tighter than measured: compression noise beside the shapes is no longer backdrop.
    let jpeg = encode(128, 96, two_shapes_pixel, ImageFormat::Jpeg);
    let tight = TraceSettings { background_tolerance: Some(0), ..removing() };
    let measured = trace(&jpeg, &removing()).expect("trace");
    let traced = trace(&jpeg, &tight).expect("trace");
    assert_eq!(traced.background, removed("#FFFFFF", 0));
    assert_ne!(traced.svg, measured.svg);
    assert!(
        unique_fills(&traced.svg).iter().any(|fill| distance_from_white(fill) < 60),
        "the noise beside the shapes is traced"
    );

    // A chosen tolerance is exact: a pale colour just outside it keeps its whole edge.
    let near = TraceSettings { background_tolerance: Some(15), ..removing() };
    let traced = trace(&grey_and_red_on_white(), &near).expect("trace");
    let grey = bounds_of_fill(&traced.svg, "#EBEBEB");
    assert!(grey.is_close_to([10.0, 20.0, 50.0, 60.0], 0.01), "{grey:?}");

    // Anything over the limit is the limit.
    let over = TraceSettings { background_tolerance: Some(200), ..removing() };
    let traced = trace(&grey_and_red_on_white(), &over).expect("trace");
    assert_eq!(traced.background, removed("#FFFFFF", 64));
}

#[test]
fn a_backdrop_of_any_colour_is_found() {
    let traced = trace(&white_disc_on_navy(), &removing()).expect("trace");

    assert_eq!(unique_fills(&traced.svg), ["#FFFFFF"]);
    assert_eq!(traced.background, removed("#102040", 4));
    let disc = bounds_of_all(&traced.svg);
    assert!(disc.is_close_to([24.0, 24.0, 72.0, 72.0], 0.75), "{disc:?}");
}

#[test]
fn a_light_logo_on_a_dark_backdrop_becomes_its_silhouette_in_black_and_white() {
    let monochrome = presets::settings("monochrome").expect("the Monochrome preset");
    let logo = white_disc_on_navy();

    let plain = trace(&logo, &monochrome).expect("trace");
    let traced =
        trace(&logo, &TraceSettings { remove_background: true, ..monochrome }).expect("trace");

    // Without removal the navy square is the mark and the logo a hole in it.
    assert!(bounds_of_all(&plain.svg).is_close_to([0.0, 0.0, 96.0, 96.0], 0.01));
    assert_eq!(unique_fills(&traced.svg), ["#000000"]);
    let mark = bounds_of_all(&traced.svg);
    assert!(mark.is_close_to([24.0, 24.0, 72.0, 72.0], 0.75), "{mark:?}");
    assert_eq!(subpath_counts(&traced.svg), [1]);
}

#[test]
fn a_dark_logo_on_a_light_backdrop_is_unchanged_in_black_and_white() {
    let monochrome = presets::settings("monochrome").expect("the Monochrome preset");
    let logo = two_shapes_on_white();

    let plain = trace(&logo, &monochrome).expect("trace");
    let traced =
        trace(&logo, &TraceSettings { remove_background: true, ..monochrome }).expect("trace");

    assert_eq!(unique_fills(&traced.svg), ["#000000"]);
    for (with, without) in bounds_of_each(&traced.svg).iter().zip(bounds_of_each(&plain.svg)) {
        let expected = [without.min_x, without.min_y, without.max_x, without.max_y];
        assert!(with.is_close_to(expected, 1.0), "{with:?} against {without:?}");
    }
}

#[test]
fn an_image_without_a_flat_backdrop_is_traced_as_it_is() {
    // Half red, half blue: neither colour owns the border.
    let split = png(96, 64, |x, _| if x < 48 { RED } else { BLUE });

    let plain = trace(&split, &TraceSettings::default()).expect("trace");
    let traced = trace(&split, &removing()).expect("trace");

    assert_eq!(traced.background, Background::NotFound);
    assert_eq!(traced.svg, plain.svg);
    assert_eq!(plain.background, Background::NotRequested);
}

#[test]
fn a_gradient_backdrop_is_not_a_flat_one() {
    for span in [255.0, 96.0] {
        // A red square on a backdrop that runs from white to a grey `span` levels darker.
        let gradient = png(128, 96, |x, y| {
            if (48..80).contains(&x) && (32..64).contains(&y) {
                return RED;
            }
            let level = (255.0 - span * f64::from(x) / 127.0).round() as u8;
            [level, level, level, 255]
        });
        let uncapped = TraceSettings { max_colors: None, ..TraceSettings::default() };

        let plain = trace(&gradient, &uncapped).expect("trace");
        let traced = trace(&gradient, &TraceSettings { remove_background: true, ..uncapped }).expect("trace");

        assert_eq!(traced.background, Background::NotFound, "a gradient over {span} levels");
        assert_eq!(traced.svg, plain.svg);
    }
}

#[test]
fn an_image_with_transparency_is_never_altered() {
    let logo = two_shapes_on_clear();
    let everything = TraceSettings { remove_enclosed: true, background_tolerance: Some(64), ..removing() };

    let plain = trace(&logo, &TraceSettings::default()).expect("trace");
    let traced = trace(&logo, &everything).expect("trace");

    assert_eq!(traced.background, Background::AlreadyTransparent);
    assert_eq!(traced.svg, plain.svg);
}

#[test]
fn an_image_that_is_all_backdrop_says_nothing_is_left() {
    let blank = png(64, 64, |_, _| WHITE);

    let error = trace(&blank, &removing()).expect_err("nothing to trace");

    assert_eq!(error, TraceError::NothingLeft);
    assert!(error.to_string().contains("Remove background"), "{error}");
}

#[test]
fn removal_works_with_the_upscale_and_keeps_the_original_dimensions() {
    let traced =
        trace(&two_shapes_on_white(), &TraceSettings { upscale: true, ..removing() }).expect("trace");

    assert_eq!(unique_fills(&traced.svg), ["#1E3CC8", "#DC2828"]);
    let doc = roxmltree::Document::parse(&traced.svg).expect("well-formed");
    assert_eq!(doc.root_element().attribute("viewBox"), Some("0 0 128 96"));
    let square = bounds_of_fill(&traced.svg, "#1E3CC8");
    assert!(square.is_close_to([70.0, 40.0, 110.0, 80.0], 1.0), "{square:?}");
    let disc = bounds_of_fill(&traced.svg, "#DC2828");
    assert!(disc.is_close_to([12.0, 12.0, 60.0, 60.0], 0.75), "{disc:?}");
}

#[test]
fn removal_works_on_an_image_that_is_traced_smaller() {
    // A red disc of radius 14 around (30, 20) on a white strip wider than the tracing limit.
    let strip = png(4200, 40, |x, y| blend(WHITE, RED, disc(x, y, 30.0, 20.0, 14.0)));

    let traced = trace(&strip, &removing()).expect("trace");

    assert!(traced.downscaled);
    assert_eq!(traced.background, removed("#FFFFFF", 4));
    assert_eq!(unique_fills(&traced.svg), ["#DC2828"]);
    let doc = roxmltree::Document::parse(&traced.svg).expect("well-formed");
    assert_eq!(doc.root_element().attribute("viewBox"), Some("0 0 4200 40"));
    let disc = bounds_of_all(&traced.svg);
    assert!(disc.is_close_to([16.0, 6.0, 44.0, 34.0], 1.5), "{disc:?}");
}

#[test]
fn retracing_one_image_gives_what_a_fresh_trace_gives() {
    let bytes = ring_on_white();
    let cancel = CancelToken::new();
    let mut loaded = LoadedImage::decode(&bytes).expect("decode");
    let steps = [
        TraceSettings::default(),
        removing(),
        TraceSettings { filter_speckle: 8, ..removing() },
        TraceSettings { remove_enclosed: true, ..removing() },
        TraceSettings { remove_enclosed: true, upscale: true, ..removing() },
        TraceSettings { upscale: true, ..TraceSettings::default() },
        TraceSettings { background_tolerance: Some(20), ..removing() },
        removing(),
        TraceSettings::default(),
    ];

    for (step, settings) in steps.iter().enumerate() {
        let retraced = loaded.trace(settings, &cancel).expect("trace");
        let fresh = trace(&bytes, settings).expect("trace");

        assert_eq!(retraced.svg, fresh.svg, "step {step}");
        assert_eq!(retraced.background, fresh.background, "step {step}");
    }
}

#[test]
fn removal_is_off_unless_asked_for() {
    let settings = TraceSettings::default();
    assert!(!settings.remove_background && !settings.remove_enclosed);
    assert_eq!(settings.background_tolerance, None);

    let traced = trace(&two_shapes_on_white(), &settings).expect("trace");

    assert_eq!(traced.background, Background::NotRequested);
    assert!(unique_fills(&traced.svg).iter().any(|fill| distance_from_white(fill) < 10));
}

/// A dark teal disc on a rough near-black backdrop: grain of uneven brightness, and a few pale
/// scratches. The disc is closer to the backdrop in brightness than the grain is.
fn teal_on_rough_black() -> Vec<u8> {
    const TEAL: [u8; 4] = [20, 58, 52, 255];
    let mut rng = Rng(7);
    // Most of the grain is slight; one pixel in five is anything up to much lighter.
    let grain: Vec<u8> = (0..160 * 160)
        .map(|_| 20 + if rng.below(5) == 0 { rng.below(37) as u8 } else { rng.below(9) as u8 })
        .collect();
    png(160, 160, |x, y| {
        let scratch = (y == 20 && (100..104).contains(&x)) || (x == 30 && (130..133).contains(&y));
        let level = if scratch { 96 } else { grain[(y * 160 + x) as usize] };
        blend([level, level, level, 255], TEAL, disc(x, y, 80.0, 80.0, 40.0))
    })
}

#[test]
fn a_dark_part_of_the_logo_is_not_taken_for_a_rough_backdrop() {
    let traced = trace(&teal_on_rough_black(), &removing()).expect("trace");

    assert!(matches!(traced.background, Background::Removed { .. }), "{:?}", traced.background);
    // The disc is whole, and neither grain nor scratches are left around it.
    let everything = bounds_of_all(&traced.svg);
    assert!(everything.is_close_to([40.0, 40.0, 120.0, 120.0], 1.5), "{everything:?}");
    assert_eq!(subpath_counts(&traced.svg).iter().sum::<usize>(), 1, "{}", traced.svg);
}

#[test]
fn the_upscale_places_a_soft_edge_within_the_pixel() {
    // A disc that neither sits on whole pixels nor measures a whole number of them.
    let logo = png(96, 96, |x, y| blend(WHITE, BLACK, disc(x, y, 48.3, 47.6, 30.4)));

    let traced = trace(&logo, &TraceSettings { upscale: true, ..removing() }).expect("trace");

    let outline = bounds_of_all(&traced.svg);
    assert!(outline.is_close_to([17.9, 17.2, 78.7, 78.0], 0.3), "{outline:?}");
}
