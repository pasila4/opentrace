//! Pixel work done before a trace: the alpha cut and the background handling vtracer needs.
//!
//! vtracer keys a transparent background on its own only when the alpha is exactly 0 and a large
//! share of the image is transparent, and its black-and-white mode ignores alpha altogether. So
//! the app decides what is background itself, with a fixed cutoff, and hands vtracer an image in
//! which that decision cannot be missed.

use image::RgbaImage;
use vtracer::ColorImage;
use vtracer::ir::{PathCmd, VectorDoc};

/// Pixels with alpha below this are background; the rest are traced as fully opaque.
pub const ALPHA_CUTOFF: u8 = 128;

const CLEAR: [u8; 4] = [0, 0, 0, 0];
const WHITE: [u8; 4] = [255, 255, 255, 255];

/// True when any pixel is not fully opaque.
pub fn has_transparency(image: &RgbaImage) -> bool {
    image.pixels().any(|pixel| pixel[3] < 255)
}

/// Applies the alpha cut in place: background pixels become fully clear, every other pixel keeps
/// its colour and becomes fully opaque.
pub fn cut_alpha(image: &mut RgbaImage) {
    for pixel in image.pixels_mut() {
        if pixel[3] < ALPHA_CUTOFF {
            pixel.0 = CLEAR;
        } else {
            pixel[3] = 255;
        }
    }
}

/// How the traced pixels differ from the alpha-cut image they were made from.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub struct Prepared {
    /// Rows of clear pixels added above the image.
    pub top_padding: u32,
}

/// Builds the pixels vtracer traces from an alpha-cut image.
///
/// In colour mode an image with any background gets one clear row on top. vtracer decides whether
/// to key by sampling a few rows, the first among them, so that row makes keying certain; the
/// keyed pixels are then discarded and never become a path or take a slot of the colour cap.
/// In black-and-white mode there is no keying, so the background is painted white, which that
/// mode never traces.
pub fn trace_pixels(image: &RgbaImage, black_and_white: bool) -> (ColorImage, Prepared) {
    let (width, height) = (image.width() as usize, image.height() as usize);
    let has_background = image.pixels().any(|pixel| pixel[3] == 0);
    if !has_background {
        let pixels = image.as_raw().clone();
        return (ColorImage { pixels, width, height }, Prepared { top_padding: 0 });
    }
    if black_and_white {
        let mut pixels = image.as_raw().clone();
        for pixel in pixels.chunks_exact_mut(4) {
            if pixel[3] == 0 {
                pixel.copy_from_slice(&WHITE);
            }
        }
        return (ColorImage { pixels, width, height }, Prepared { top_padding: 0 });
    }
    let mut pixels = Vec::with_capacity((height + 1) * width * 4);
    pixels.resize(width * 4, 0);
    pixels.extend_from_slice(image.as_raw());
    (ColorImage { pixels, width, height: height + 1 }, Prepared { top_padding: 1 })
}

/// Maps a traced document back onto the original image: removes the padding and stretches the
/// coordinates so the document measures `width` x `height`, whatever size was traced.
pub fn map_to_original(doc: &mut VectorDoc, prepared: Prepared, width: u32, height: u32) {
    let padding = f64::from(prepared.top_padding);
    let traced_height = doc.height.saturating_sub(prepared.top_padding);
    let scale_x = f64::from(width) / f64::from(doc.width.max(1));
    let scale_y = f64::from(height) / f64::from(traced_height.max(1));
    if padding != 0.0 || scale_x != 1.0 || scale_y != 1.0 {
        let map = |point: &mut vtracer::PointF64| {
            point.x *= scale_x;
            point.y = (point.y - padding) * scale_y;
        };
        for shape in &mut doc.shapes {
            for subpath in &mut shape.path.subpaths {
                for command in &mut subpath.commands {
                    match command {
                        PathCmd::MoveTo(point) | PathCmd::LineTo(point) => map(point),
                        PathCmd::CubicTo(first, second, end) => {
                            map(first);
                            map(second);
                            map(end);
                        }
                        PathCmd::Close => {}
                    }
                }
            }
        }
    }
    doc.width = width;
    doc.height = height;
}
