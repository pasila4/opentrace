//! Pixel work done before a trace: the alpha cut and the background handling vtracer needs.
//!
//! vtracer keys a transparent background on its own only when the alpha is exactly 0 and a large
//! share of the image is transparent, and its black-and-white mode ignores alpha altogether. So
//! the app decides what is background itself, with a fixed cutoff, and hands vtracer an image in
//! which that decision cannot be missed.

use image::{Rgba, RgbaImage};
use image::imageops::{self, FilterType};
use vtracer::ColorImage;
use vtracer::ir::{PathCmd, VectorDoc};

/// Pixels with alpha below this are background; the rest are traced as fully opaque.
pub const ALPHA_CUTOFF: u8 = 128;

/// Images longer than this on their longest side are traced from a reduced copy.
pub const MAX_TRACE_SIDE: u32 = 4096;
/// The 2x upscale is unavailable for images longer than this on their longest side.
pub const MAX_UPSCALE_SIDE: u32 = 2048;

type Rgba16Image = image::ImageBuffer<Rgba<u16>, Vec<u16>>;

const CLEAR: [u8; 4] = [0, 0, 0, 0];
const WHITE: [u8; 4] = [255, 255, 255, 255];
const BLACK: [u8; 4] = [0, 0, 0, 255];

/// In black-and-white mode a pixel is dark when its luma is below this, the midpoint.
const DARK_LUMA: u32 = 128;

/// True when a pixel's Rec. 601 luma is below the midpoint. A saturated mid blue or red is dark
/// by this measure, as it is to the eye, though the mean of its channels is not.
fn is_dark(pixel: &[u8]) -> bool {
    let luma = 299 * u32::from(pixel[0]) + 587 * u32::from(pixel[1]) + 114 * u32::from(pixel[2]);
    luma < DARK_LUMA * 1000
}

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

/// True when an image of this size may be traced at 2x.
pub fn can_upscale(width: u32, height: u32) -> bool {
    width.max(height) <= MAX_UPSCALE_SIDE
}

/// Shrinks an alpha-cut image so its longest side is [`MAX_TRACE_SIDE`], keeping its proportions.
/// Returns `None` when the image already fits.
pub fn fit_for_tracing(image: &RgbaImage) -> Option<RgbaImage> {
    let longest = image.width().max(image.height());
    if longest <= MAX_TRACE_SIDE {
        return None;
    }
    let shrink = |side: u32| {
        let scaled = (u64::from(side) * u64::from(MAX_TRACE_SIDE) + u64::from(longest) / 2)
            / u64::from(longest);
        scaled.max(1) as u32
    };
    Some(resize(image, shrink(image.width()), shrink(image.height()), FilterType::Triangle))
}

/// Enlarges an image 2x with Lanczos3; the result is alpha-cut. Given an image that still has
/// its soft edges, partly clear where a shape partly covers a pixel, the cut falls where the
/// edge really runs, to a fraction of an original pixel.
pub fn upscale_2x(image: &RgbaImage) -> RgbaImage {
    resize(image, image.width() * 2, image.height() * 2, FilterType::Lanczos3)
}

/// Resizes an image, alpha-cut or with soft edges, and applies the cut, so the result is alpha-cut.
///
/// An opaque image is resampled as it is. One with a background is resampled premultiplied (the
/// background counts as nothing rather than as black) and each pixel is divided by its resampled
/// alpha afterwards, so an edge pixel gets the colour of the shape it belongs to, never a blend
/// with the background. That is done in 16 bits with opaque at half range, because Lanczos
/// overshoots next to a hard edge: colour and alpha overshoot together and cancel out in the
/// division, but only if neither was clipped on the way.
fn resize(image: &RgbaImage, width: u32, height: u32, filter: FilterType) -> RgbaImage {
    if image.pixels().all(|pixel| pixel[3] == 255) {
        return imageops::resize(image, width, height, filter);
    }
    const SHIFT: u32 = 7;
    const CUTOFF: u32 = (ALPHA_CUTOFF as u32) << SHIFT;
    let premultiplied = Rgba16Image::from_fn(image.width(), image.height(), |x, y| {
        let [red, green, blue, alpha] = image.get_pixel(x, y).0.map(u32::from);
        let premultiply = |channel: u32| (((channel * alpha) << SHIFT) / 255) as u16;
        Rgba([premultiply(red), premultiply(green), premultiply(blue), (alpha << SHIFT) as u16])
    });
    let resized = imageops::resize(&premultiplied, width, height, filter);
    RgbaImage::from_fn(width, height, |x, y| {
        let [red, green, blue, alpha] = resized.get_pixel(x, y).0.map(u32::from);
        if alpha < CUTOFF {
            return Rgba(CLEAR);
        }
        let straight = |channel: u32| ((channel * 255 + alpha / 2) / alpha).min(255) as u8;
        Rgba([straight(red), straight(green), straight(blue), 255])
    })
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
///
/// In black-and-white mode the app decides here which pixels are traced and hands vtracer pure
/// black on white, because vtracer's own threshold ignores alpha and measures darkness by the
/// mean of the channels. See [`black_and_white`].
pub fn trace_pixels(image: &RgbaImage, black_and_white: bool) -> (ColorImage, Prepared) {
    let (width, height) = (image.width() as usize, image.height() as usize);
    if black_and_white {
        let pixels = self::black_and_white(image.as_raw());
        return (ColorImage { pixels, width, height }, Prepared { top_padding: 0 });
    }
    let has_background = image.pixels().any(|pixel| pixel[3] == 0);
    if !has_background {
        let pixels = image.as_raw().clone();
        return (ColorImage { pixels, width, height }, Prepared { top_padding: 0 });
    }
    let mut pixels = Vec::with_capacity((height + 1) * width * 4);
    pixels.resize(width * 4, 0);
    pixels.extend_from_slice(image.as_raw());
    (ColorImage { pixels, width, height: height + 1 }, Prepared { top_padding: 1 })
}

/// Paints the pixels of an alpha-cut image that black-and-white mode traces black and every
/// other pixel white.
///
/// The dark pixels are traced. On a transparent background, when the light pixels outnumber the
/// dark ones, the light parts are the logo itself rather than details inside it, so every opaque
/// pixel is traced instead: a white or yellow logo, or one with a light and a dark part, comes
/// out as its whole silhouette, and a few dark pixels on an anti-aliased rim change nothing.
/// Where the dark pixels are at least half, light details enclosed in the logo stay as holes.
/// A fully opaque image has no silhouette other than the whole canvas, so only its dark pixels
/// are ever traced.
fn black_and_white(rgba: &[u8]) -> Vec<u8> {
    let (mut dark, mut light, mut clear) = (0usize, 0usize, 0usize);
    for pixel in rgba.chunks_exact(4) {
        if pixel[3] == 0 {
            clear += 1;
        } else if is_dark(pixel) {
            dark += 1;
        } else {
            light += 1;
        }
    }
    let silhouette = clear > 0 && light > dark;
    let mut pixels = Vec::with_capacity(rgba.len());
    for pixel in rgba.chunks_exact(4) {
        let traced = pixel[3] != 0 && (silhouette || is_dark(pixel));
        pixels.extend_from_slice(if traced { &BLACK } else { &WHITE });
    }
    pixels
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
