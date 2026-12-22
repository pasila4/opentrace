//! The original image as the comparison viewport shows it: a PNG of exactly the pixels the
//! tracer works on.

mod common;

use image::ImageFormat;
use opentrace_lib::vectorizer::LoadedImage;

fn decode(png: &[u8]) -> image::RgbaImage {
    image::load_from_memory_with_format(png, ImageFormat::Png).expect("viewport image is a PNG").to_rgba8()
}

#[test]
fn original_png_keeps_every_pixel_including_transparency() {
    let pixel = |x: u32, y: u32| -> [u8; 4] {
        if x < 4 { [0, 0, 0, 0] } else if y < 3 { [220, 40, 40, 255] } else { [30, 60, 200, 128] }
    };
    let loaded = LoadedImage::decode(&common::png(9, 6, pixel)).expect("decode");

    let shown = decode(&loaded.original_png().expect("encode"));

    assert_eq!(shown.dimensions(), (9, 6));
    for (x, y, shown_pixel) in shown.enumerate_pixels() {
        assert_eq!(shown_pixel.0, pixel(x, y), "pixel at {x},{y}");
    }
}

#[test]
fn original_png_is_a_png_whatever_the_source_format() {
    let jpeg = common::encode(128, 96, common::two_shapes_pixel, ImageFormat::Jpeg);
    let loaded = LoadedImage::decode(&jpeg).expect("decode");

    let shown = decode(&loaded.original_png().expect("encode"));

    assert_eq!(shown.dimensions(), (128, 96));
    // Centre of the blue square: JPEG is lossy, so allow a little drift.
    let [r, g, b, a] = shown.get_pixel(90, 60).0;
    assert!(r.abs_diff(30) < 12 && g.abs_diff(60) < 12 && b.abs_diff(200) < 12, "got {r},{g},{b}");
    assert_eq!(a, 255);
}
