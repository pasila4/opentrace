//! Seam 1: the trace function just below the Tauri command (image bytes + settings in, SVG + stats out).

mod common;

use common::*;
use image::ImageFormat;
use opentrace_lib::error::TraceError;
use opentrace_lib::settings::{ColorMode, CurveFitting, Layering, TraceSettings};
use opentrace_lib::vectorizer::{LoadedImage, trace_bytes};
use vtracer::CancelToken;

#[test]
fn default_settings_are_the_canva_logo_preset() {
    let settings = TraceSettings::default();

    assert_eq!(settings.color_mode, ColorMode::Color);
    assert_eq!(settings.layering, Layering::Cutout);
    assert_eq!(settings.curve_fitting, CurveFitting::Spline);
    assert_eq!(settings.max_colors, Some(5));
}

#[test]
fn traced_svg_root_has_namespace_view_box_and_original_size() {
    let traced = trace_bytes(&two_shapes_on_white(), &TraceSettings::default()).expect("trace");

    let doc = roxmltree::Document::parse(&traced.svg).expect("well-formed");
    let root = doc.root_element();
    assert_eq!(root.tag_name().namespace(), Some("http://www.w3.org/2000/svg"));
    assert_eq!(root.attribute("viewBox"), Some("0 0 128 96"));
    assert_eq!(root.attribute("width"), Some("128"));
    assert_eq!(root.attribute("height"), Some("96"));
}

#[test]
fn two_flat_shapes_on_white_trace_to_three_flat_colours() {
    let traced = trace_bytes(&two_shapes_on_white(), &TraceSettings::default()).expect("trace");

    // White background, red disc, blue square: the anti-aliased fringe adds no colour of its own.
    let colours = unique_fills(&traced.svg);
    assert_eq!(colours.len(), 3, "{colours:?}");
    assert!(colours.contains(&"#1E3CC8".to_string()), "the flat blue square keeps its colour: {colours:?}");
}

#[test]
fn every_layering_and_curve_mode_obeys_the_output_rules() {
    let image = two_shapes_on_white();
    for layering in [Layering::Cutout, Layering::Stacked] {
        for curve_fitting in [CurveFitting::Spline, CurveFitting::Polygon, CurveFitting::Pixel] {
            let settings = TraceSettings { layering, curve_fitting, ..TraceSettings::default() };

            let traced = trace_bytes(&image, &settings).expect("trace");

            assert_output_rules(&traced.svg);
        }
    }
}

#[test]
fn jpeg_and_webp_images_are_traced_too() {
    for format in [ImageFormat::Jpeg, ImageFormat::WebP] {
        let bytes = encode(128, 96, two_shapes_pixel, format);

        let traced = trace_bytes(&bytes, &TraceSettings::default()).expect("trace");

        assert_output_rules(&traced.svg);
        assert_eq!((traced.image.width, traced.image.height), (128, 96));
    }
}

#[test]
fn colour_count_never_exceeds_max_colours_in_cutout_mode() {
    // Layer differences of 48 and 120 are where vtracer's own cutout merging invents colours.
    for seed in 1..=12u64 {
        let image = busy_image(seed.wrapping_mul(0x9E37_79B9_7F4A_7C15));
        let mut loaded = LoadedImage::decode(&image).expect("decode");
        for layer_difference in [16, 48, 120] {
            for max_colors in [2usize, 5] {
                let settings = TraceSettings {
                    layering: Layering::Cutout,
                    max_colors: Some(max_colors),
                    layer_difference,
                    ..TraceSettings::default()
                };

                let traced = loaded.trace(&settings, &CancelToken::new()).expect("trace");

                let colours = unique_fills(&traced.svg);
                assert!(
                    colours.len() <= max_colors,
                    "seed {seed}, layer difference {layer_difference}: {} colours for a cap of {max_colors}: {colours:?}",
                    colours.len()
                );
            }
        }
    }
}

#[test]
fn canva_default_caps_a_busy_image_at_five_colours() {
    let traced = trace_bytes(&busy_image(42), &TraceSettings::default()).expect("trace");

    let colours = unique_fills(&traced.svg);
    assert!((2..=5).contains(&colours.len()), "{colours:?}");
    assert_output_rules(&traced.svg);
}

#[test]
fn stats_match_the_returned_svg() {
    let image = two_shapes_on_white();

    let traced = trace_bytes(&image, &TraceSettings::default()).expect("trace");

    assert_eq!(traced.stats.bytes, traced.svg.len());
    assert_eq!(traced.stats.paths, fills(&traced.svg).len());
    assert_eq!(traced.stats.colors, unique_fills(&traced.svg).len());
    assert_eq!(traced.image.file_size, image.len() as u64);
}

#[test]
fn a_loaded_image_is_retraced_with_new_settings_without_decoding_again() {
    let mut loaded = LoadedImage::decode(&two_shapes_on_white()).expect("decode");
    let cancel = CancelToken::new();

    let five = loaded.trace(&TraceSettings::default(), &cancel).expect("first trace");
    let two = loaded
        .trace(&TraceSettings { max_colors: Some(2), ..TraceSettings::default() }, &cancel)
        .expect("second trace");
    let five_again = loaded.trace(&TraceSettings::default(), &cancel).expect("third trace");

    assert_eq!(unique_fills(&five.svg).len(), 3);
    assert_eq!(unique_fills(&two.svg).len(), 2);
    assert_eq!(five_again.svg, five.svg);
}

#[test]
fn a_cancelled_trace_reports_cancellation_and_leaves_the_image_usable() {
    let mut loaded = LoadedImage::decode(&two_shapes_on_white()).expect("decode");
    let cancelled = CancelToken::new();
    cancelled.cancel();

    let result = loaded.trace(&TraceSettings::default(), &cancelled);

    assert_eq!(result.unwrap_err(), TraceError::Cancelled);
    assert!(loaded.trace(&TraceSettings::default(), &CancelToken::new()).is_ok());
}

#[test]
fn undecodable_bytes_are_an_error_not_a_panic() {
    for bytes in [&b""[..], b"definitely not an image", &two_shapes_on_white()[..40]] {
        let error = trace_bytes(bytes, &TraceSettings::default()).unwrap_err();

        assert!(matches!(error, TraceError::Undecodable(_)), "{error:?}");
        assert!(error.to_string().contains("could not be decoded"), "{error}");
    }
}

#[test]
fn a_file_with_an_unsupported_extension_is_rejected_with_a_clear_message() {
    let dir = std::env::temp_dir().join(format!("opentrace-test-{}", std::process::id()));
    std::fs::create_dir_all(&dir).expect("temp dir");
    let gif = dir.join("logo.gif");
    std::fs::write(&gif, two_shapes_on_white()).expect("write");
    let fake_png = dir.join("notes.PNG");
    std::fs::write(&fake_png, "plain text").expect("write");
    let real_png = dir.join("Logo.PNG");
    std::fs::write(&real_png, two_shapes_on_white()).expect("write");

    let unsupported = LoadedImage::open(&gif).err().expect("gif is rejected");
    let undecodable = LoadedImage::open(&fake_png).err().expect("text is rejected");
    let missing = LoadedImage::open(&dir.join("missing.png")).err().expect("missing file");
    let opened = LoadedImage::open(&real_png);
    std::fs::remove_dir_all(&dir).expect("clean up");

    assert_eq!(
        unsupported.to_string(),
        "\"logo.gif\" is not a supported image. OpenTrace opens PNG, JPG, JPEG and WebP files."
    );
    assert!(matches!(undecodable, TraceError::Undecodable(_)), "{undecodable:?}");
    assert!(matches!(missing, TraceError::Unreadable(_)), "{missing:?}");
    assert_eq!(opened.expect("upper-case extension opens").meta().width, 128);
}
