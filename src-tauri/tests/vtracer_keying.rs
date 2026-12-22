//! Test traces that pin down how vtracer 1.0 itself treats transparent pixels. The vectorizer's
//! background handling is built on these findings; if a vtracer upgrade changes one, this file
//! fails first and says which assumption moved.

mod common;

use common::*;
use vtracer::{Clustering, ColorImage, Config, Hierarchical};

const CLEAR_BLACK: [u8; 4] = [0, 0, 0, 0];

fn image(width: usize, height: usize, pixel: impl Fn(usize, usize) -> [u8; 4]) -> ColorImage {
    let mut pixels = Vec::with_capacity(width * height * 4);
    for y in 0..height {
        for x in 0..width {
            pixels.extend_from_slice(&pixel(x, y));
        }
    }
    ColorImage { pixels, width, height }
}

/// A red disc and a blue square on a fully transparent 128 x 128 canvas.
fn logo_on_transparency(x: usize, y: usize) -> [u8; 4] {
    if (70..110).contains(&x) && (60..100).contains(&y) {
        return BLUE;
    }
    let (dx, dy) = (x as f64 + 0.5 - 36.0, y as f64 + 0.5 - 36.0);
    if (dx * dx + dy * dy).sqrt() < 24.0 { RED } else { CLEAR_BLACK }
}

fn trace(image: &ColorImage, config: Config) -> String {
    config.build().expect("build").to_svg(image).expect("trace")
}

#[test]
fn a_keyed_background_leaves_no_path_in_cutout_mode_or_stacked_mode() {
    let logo = image(128, 128, logo_on_transparency);
    for hierarchical in [Hierarchical::Cutout, Hierarchical::Stacked] {
        for max_colors in [None, Some(5), Some(2)] {
            let svg = trace(&logo, Config { hierarchical, max_colors, ..Config::default() });

            // Only the two shapes: the keyed background is discarded, not traced, and it takes
            // no slot of the colour cap.
            assert_eq!(fills(&svg), ["#DC2828", "#1E3CC8"], "{hierarchical:?} {max_colors:?}: {svg}");
        }
    }
}

#[test]
fn keying_does_not_fire_when_little_of_the_image_is_transparent() {
    // An opaque white image with a red block and a small transparent corner whose hidden colour
    // is black: too few alpha-0 pixels on vtracer's sample rows, so the corner is traced.
    let mostly_opaque = image(128, 128, |x, y| {
        if x < 10 && y < 10 {
            CLEAR_BLACK
        } else if (40..90).contains(&x) && y < 60 {
            RED
        } else {
            WHITE
        }
    });

    let svg = trace(&mostly_opaque, Config { hierarchical: Hierarchical::Cutout, ..Config::default() });

    assert!(unique_fills(&svg).contains(&"#000000".to_string()), "{svg}");
}

#[test]
fn a_fully_transparent_top_row_makes_keying_fire() {
    // The same image with one transparent row in front: the corner is now keyed away.
    let padded = image(128, 129, |x, y| {
        if y == 0 || (x < 10 && y < 11) {
            CLEAR_BLACK
        } else if (40..90).contains(&x) && y < 61 {
            RED
        } else {
            WHITE
        }
    });

    for hierarchical in [Hierarchical::Cutout, Hierarchical::Stacked] {
        let svg = trace(&padded, Config { hierarchical, ..Config::default() });

        assert_eq!(unique_fills(&svg), ["#DC2828", "#FFFFFF"], "{hierarchical:?}: {svg}");
    }
}

#[test]
fn black_and_white_mode_ignores_alpha() {
    // Binary clustering thresholds the hidden RGB, so a transparent black background is traced
    // as one black shape covering the canvas instead of being left out.
    let logo = image(64, 64, |x, y| {
        if (16..48).contains(&x) && (16..48).contains(&y) { WHITE } else { CLEAR_BLACK }
    });

    let svg = trace(&logo, Config { clustering: Clustering::Binary, ..Config::default() });

    assert_eq!(fills(&svg), ["#000000"], "{svg}");
    assert!(svg.contains("M0,0"), "the background path starts at the canvas corner: {svg}");
}
