//! Pasted images: raw RGBA pixels from the clipboard, with no file behind them.

mod common;

use image::{ImageFormat, RgbaImage};
use opentrace_lib::error::TraceError;
use opentrace_lib::settings::TraceSettings;
use opentrace_lib::vectorizer::LoadedImage;
use vtracer::CancelToken;

fn two_shapes_rgba() -> Vec<u8> {
    RgbaImage::from_fn(128, 96, |x, y| image::Rgba(common::two_shapes_pixel(x, y))).into_raw()
}

#[test]
fn pasted_pixels_trace_like_the_same_image_opened_from_a_file() {
    let settings = TraceSettings::default();
    let from_file = opentrace_lib::vectorizer::trace_bytes(&common::two_shapes_on_white(), &settings)
        .expect("trace file");

    let mut pasted = LoadedImage::from_rgba(128, 96, two_shapes_rgba()).expect("accept pixels");
    let output = pasted.trace(&settings, &CancelToken::new()).expect("trace pasted");

    assert_eq!(output.svg, from_file.svg);
    assert_eq!((output.image.width, output.image.height), (128, 96));
}

#[test]
fn pasted_image_shows_its_own_pixels_as_the_original() {
    let rgba = two_shapes_rgba();
    let pasted = LoadedImage::from_rgba(128, 96, rgba.clone()).expect("accept pixels");

    let png = pasted.original_png().expect("encode");
    let shown = image::load_from_memory_with_format(&png, ImageFormat::Png).expect("png").to_rgba8();

    assert_eq!(shown.dimensions(), (128, 96));
    assert_eq!(shown.into_raw(), rgba);
}

#[test]
fn pasted_image_reports_the_size_it_would_have_as_a_png_file() {
    let pasted = LoadedImage::from_rgba(128, 96, two_shapes_rgba()).expect("accept pixels");

    let png_size = pasted.original_png().expect("encode").len() as u64;

    assert_eq!(pasted.meta().file_size, png_size);
}

#[test]
fn pixels_that_do_not_fill_the_stated_size_are_rejected() {
    let error = LoadedImage::from_rgba(128, 96, vec![255; 100]).err().expect("reject");

    assert!(matches!(error, TraceError::Undecodable(_)), "got {error:?}");
}

#[test]
fn an_empty_clipboard_image_is_rejected() {
    let error = LoadedImage::from_rgba(0, 0, Vec::new()).err().expect("reject");

    assert!(matches!(error, TraceError::Undecodable(_)), "got {error:?}");
}

#[test]
fn a_clipboard_without_an_image_is_explained_in_plain_words() {
    let message = TraceError::NoClipboardImage.to_string();

    assert_eq!(
        message,
        "There is no image on the clipboard. Copy an image or take a screenshot, then paste again."
    );
}
