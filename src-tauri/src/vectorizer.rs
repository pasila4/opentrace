//! The vectorizer: decodes an image, runs the trace and hands the result to the SVG cleaner.
//!
//! This is the single entry point the trace command calls and the main test seam. A
//! [`LoadedImage`] owns the decoded pixels and the cached segmentation, so retracing with new
//! settings never decodes again and only re-clusters when a clustering setting changed.

use std::path::Path;
use std::time::Instant;

use image::codecs::png::{CompressionType, FilterType, PngEncoder};
use image::{ExtendedColorType, ImageEncoder, RgbaImage};
use serde::Serialize;
use vtracer::compose::Compositing;
use vtracer::optimize::{CleanupPass, OptimizerPass, QuantizePass};
use vtracer::svg::SvgWriter;
use vtracer::{CancelToken, SegmentKey, Segmentation};

use crate::background;
use crate::cleaner::{self, SvgStats};
use crate::error::TraceError;
use crate::palette::CappedPalette;
use crate::raster::{self, Prepared};
use crate::settings::{ColorMode, TraceSettings};

/// File extensions the app accepts, lower case.
pub const SUPPORTED_EXTENSIONS: [&str; 4] = ["png", "jpg", "jpeg", "webp"];

/// Facts about the original image.
#[derive(Debug, Clone, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ImageMeta {
    pub width: u32,
    pub height: u32,
    /// Size of the encoded file in bytes.
    pub file_size: u64,
    /// True when any pixel of the original is not fully opaque.
    pub has_transparency: bool,
    /// False when the image is too large for the 2x upscale.
    pub can_upscale: bool,
}

/// What a trace returns to the frontend.
#[derive(Debug, Clone, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct TraceOutput {
    pub svg: String,
    pub stats: TraceStats,
    pub image: ImageMeta,
    /// True when the image was too large and a reduced copy was traced.
    pub downscaled: bool,
    /// What background removal did for this trace.
    pub background: Background,
}

/// What background removal did for a trace.
#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
#[serde(tag = "status", rename_all = "camelCase")]
pub enum Background {
    /// The settings did not ask for removal.
    NotRequested,
    /// The backdrop was cleared before tracing.
    Removed {
        /// The backdrop colour that was found, as `#RRGGBB`.
        color: String,
        /// The tolerance that was used: the one asked for, or the measured one.
        tolerance: u8,
    },
    /// The image has transparency of its own, so it was left as it is.
    AlreadyTransparent,
    /// The border of the image has no dominant colour, so there is no flat backdrop to remove.
    NotFound,
}

#[derive(Debug, Clone, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct TraceStats {
    /// Size of the SVG text in bytes.
    pub bytes: usize,
    pub paths: usize,
    /// Number of unique fill colours.
    pub colors: usize,
    pub trace_ms: u64,
}

/// A decoded image kept between traces.
pub struct LoadedImage {
    /// The pixels exactly as decoded. Never altered: this is what the viewport shows.
    original: RgbaImage,
    /// The image to trace: alpha-cut, and reduced if the original was too large. `None` when
    /// that is the original itself, an opaque image of a traceable size.
    base: Option<RgbaImage>,
    downscaled: bool,
    /// The 2x copy, made the first time the upscale is switched on.
    doubled: Option<RgbaImage>,
    meta: ImageMeta,
    /// The last background removal, kept so that only a change to its own settings redoes it.
    removal: Option<CachedRemoval>,
    segmentation: Option<CachedSegmentation>,
}

/// The background removal settings a result depends on.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
struct RemovalKey {
    enclosed: bool,
    tolerance: Option<u8>,
}

/// The outcome of removing the background with one set of settings.
struct CachedRemoval {
    key: RemovalKey,
    /// `None` when the image has no flat backdrop.
    cleared: Option<ClearedImage>,
}

/// The image to trace once its backdrop is cleared, in place of `base` and `doubled`.
struct ClearedImage {
    /// Alpha-cut, and reduced if the original was too large.
    base: RgbaImage,
    /// The cleared image with its soft edges, which the 2x copy is made from. `None` when the
    /// image is too large for the upscale.
    soft: Option<RgbaImage>,
    doubled: Option<RgbaImage>,
    color: [u8; 3],
    tolerance: u8,
}

/// A segmentation and what it was made from.
struct CachedSegmentation {
    key: SegmentKey,
    upscaled: bool,
    /// The removal the traced pixels came from; `None` when they are the image's own.
    removal: Option<RemovalKey>,
    prepared: Prepared,
    segmentation: Segmentation,
}

impl LoadedImage {
    /// Decodes PNG, JPEG or WebP bytes.
    pub fn decode(bytes: &[u8]) -> Result<Self, TraceError> {
        let original = image::load_from_memory(bytes)
            .map_err(|error| TraceError::Undecodable(error.to_string()))?
            .to_rgba8();
        Ok(Self::from_pixels(original, bytes.len() as u64))
    }

    /// Takes over `width` x `height` RGBA pixels that never were a file, such as an image pasted
    /// from the clipboard. The reported file size is what the image would take as a PNG.
    pub fn from_rgba(width: u32, height: u32, rgba: Vec<u8>) -> Result<Self, TraceError> {
        let bytes = rgba.len();
        let expected = u64::from(width) * u64::from(height) * 4;
        let original = (expected > 0 && bytes as u64 == expected)
            .then(|| RgbaImage::from_raw(width, height, rgba))
            .flatten()
            .ok_or_else(|| {
                TraceError::Undecodable(format!("{bytes} bytes of pixel data for a {width} x {height} image"))
            })?;
        let mut loaded = Self::from_pixels(original, 0);
        loaded.meta.file_size = loaded.original_png()?.len() as u64;
        Ok(loaded)
    }

    /// Prepares decoded pixels for tracing. `file_size` is the size of the file they came from.
    fn from_pixels(original: RgbaImage, file_size: u64) -> Self {
        let (width, height) = original.dimensions();
        let has_transparency = raster::has_transparency(&original);
        let cut = has_transparency.then(|| {
            let mut cut = original.clone();
            raster::cut_alpha(&mut cut);
            cut
        });
        let reduced = raster::fit_for_tracing(cut.as_ref().unwrap_or(&original));
        let downscaled = reduced.is_some();
        Self {
            original,
            base: reduced.or(cut),
            downscaled,
            doubled: None,
            meta: ImageMeta {
                width,
                height,
                file_size,
                has_transparency,
                can_upscale: raster::can_upscale(width, height),
            },
            removal: None,
            segmentation: None,
        }
    }

    /// Reads and decodes an image file, rejecting unsupported extensions before touching the disk.
    pub fn open(path: &Path) -> Result<Self, TraceError> {
        let extension = path
            .extension()
            .and_then(|extension| extension.to_str())
            .map(str::to_ascii_lowercase)
            .unwrap_or_default();
        if !SUPPORTED_EXTENSIONS.contains(&extension.as_str()) {
            let name = path
                .file_name()
                .map(|name| name.to_string_lossy().into_owned())
                .unwrap_or_else(|| path.to_string_lossy().into_owned());
            return Err(TraceError::UnsupportedFormat(name));
        }
        let bytes = std::fs::read(path).map_err(|error| TraceError::Unreadable(error.to_string()))?;
        Self::decode(&bytes)
    }

    pub fn meta(&self) -> &ImageMeta {
        &self.meta
    }

    /// The decoded pixels as a PNG, for the viewport to show beside the vector. Encoding what
    /// was decoded, rather than passing the file through, works for images that never had a
    /// file. These are the original's pixels at the original's size: the alpha cut and any
    /// resizing done for tracing do not show here.
    pub fn original_png(&self) -> Result<Vec<u8>, TraceError> {
        let mut png = Vec::new();
        PngEncoder::new_with_quality(&mut png, CompressionType::Fast, FilterType::Adaptive)
            .write_image(
                self.original.as_raw(),
                self.meta.width,
                self.meta.height,
                ExtendedColorType::Rgba8,
            )
            .map_err(|error| TraceError::Unreadable(error.to_string()))?;
        Ok(png)
    }

    /// Drops the cached segmentation so the next trace starts from the pixels again.
    pub fn forget_segmentation(&mut self) {
        self.segmentation = None;
    }

    /// Traces the image with `settings`. A tripped `cancel` token ends the trace with
    /// [`TraceError::Cancelled`] and leaves the image usable.
    pub fn trace(
        &mut self,
        settings: &TraceSettings,
        cancel: &CancelToken,
    ) -> Result<TraceOutput, TraceError> {
        let started = Instant::now();
        let background = self.remove_background(settings);
        let removal = self.removal.as_mut().filter(|_| matches!(background, Background::Removed { .. }));
        let removal_key = removal.as_ref().map(|removal| removal.key);
        // The 2x copy is made from the pixels before the alpha cut, so that soft edges place
        // the outline within a pixel. An image that can be upscaled was never reduced.
        let (base, soft, doubled) = match removal.and_then(|removal| removal.cleared.as_mut()) {
            Some(cleared) => (&cleared.base, cleared.soft.as_ref(), &mut cleared.doubled),
            None => (self.base.as_ref().unwrap_or(&self.original), Some(&self.original), &mut self.doubled),
        };
        if base.pixels().all(|pixel| pixel[3] == 0) {
            return Err(match removal_key {
                Some(_) => TraceError::NothingLeft,
                None => TraceError::FullyTransparent,
            });
        }
        let upscaled = settings.upscale && self.meta.can_upscale;
        let mut config = settings.to_config();
        if upscaled {
            // Speckle size and simplify tolerance are in pixels of the original image, and the
            // enlarged copy has two pixels for each of those.
            config.filter_speckle *= 2;
            config.simplify = config.simplify.map(|tolerance| tolerance * 2.0);
        }
        let mut pipeline = config.build()?;
        if let Some(max_colors) = config.max_colors {
            // vtracer's own capped palette loses thin strokes that border a clear background.
            pipeline.color_fitters[0] = Box::new(CappedPalette { max_colors });
        }
        if config.max_colors.is_some()
            && let Compositing::Mosaic { merge_diff, .. } = &mut pipeline.compositing
        {
            // Cutout normally merges similar neighbours into their mean colour, which invents
            // colours outside the quantised palette and can break the max-colours cap. With a
            // tolerance of 0 only identical neighbours merge, so the cap always holds.
            *merge_diff = 0;
        }

        let key = config.segment_key();
        if self
            .segmentation
            .as_ref()
            .is_none_or(|cached| {
                cached.key != key || cached.upscaled != upscaled || cached.removal != removal_key
            })
        {
            let source = if upscaled {
                doubled.get_or_insert_with(|| raster::upscale_2x(soft.unwrap_or(base)))
            } else {
                base
            };
            let black_and_white = settings.color_mode == ColorMode::Bw;
            let (pixels, prepared) = raster::trace_pixels(source, black_and_white);
            let segmentation = pipeline.segment_with_progress(&pixels, cancel, &mut |_| {})?;
            self.segmentation =
                Some(CachedSegmentation { key, upscaled, removal: removal_key, prepared, segmentation });
        }
        let cached = self.segmentation.as_ref().expect("segmentation was just cached");
        let mut doc = pipeline.finish_with_progress(&cached.segmentation, cancel, &mut |_| {})?;
        raster::map_to_original(&mut doc, cached.prepared, self.meta.width, self.meta.height);

        let precision = settings.precision();
        QuantizePass::new(precision).run(&mut doc);
        CleanupPass.run(&mut doc);
        let raw = SvgWriter { relative: true, shorthands: false, precision: Some(precision) }
            .write(&doc);

        let cleaned = cleaner::clean(&raw).map_err(|error| TraceError::Trace(error.to_string()))?;
        let SvgStats { bytes, paths, colors } = cleaned.stats;
        Ok(TraceOutput {
            svg: cleaned.svg,
            stats: TraceStats {
                bytes,
                paths,
                colors,
                trace_ms: started.elapsed().as_millis() as u64,
            },
            image: self.meta.clone(),
            downscaled: self.downscaled,
            background,
        })
    }

    /// Removes the background if `settings` ask for it and the image allows it, reusing the last
    /// removal when its settings have not changed, and says what was done.
    fn remove_background(&mut self, settings: &TraceSettings) -> Background {
        if !settings.remove_background {
            return Background::NotRequested;
        }
        if self.meta.has_transparency {
            return Background::AlreadyTransparent;
        }
        let key = RemovalKey {
            enclosed: settings.remove_enclosed,
            tolerance: settings.background_tolerance.map(|tolerance| tolerance.min(background::MAX_TOLERANCE)),
        };
        if self.removal.as_ref().is_none_or(|cached| cached.key != key) {
            // Removal works on the original's own pixels; any size reduction comes after it.
            let can_upscale = self.meta.can_upscale;
            let cleared = background::remove(&self.original, key.enclosed, key.tolerance).map(|removed| {
                let mut cut = removed.image.clone();
                raster::cut_alpha(&mut cut);
                let reduced = raster::fit_for_tracing(&cut);
                ClearedImage {
                    base: reduced.unwrap_or(cut),
                    soft: can_upscale.then_some(removed.image),
                    doubled: None,
                    color: removed.color,
                    tolerance: removed.tolerance,
                }
            });
            self.removal = Some(CachedRemoval { key, cleared });
        }
        match self.removal.as_ref().and_then(|cached| cached.cleared.as_ref()) {
            Some(ClearedImage { color: [red, green, blue], tolerance, .. }) => Background::Removed {
                color: format!("#{red:02X}{green:02X}{blue:02X}"),
                tolerance: *tolerance,
            },
            None => Background::NotFound,
        }
    }
}

/// One-shot trace: image bytes and settings in, SVG and stats out.
pub fn trace_bytes(bytes: &[u8], settings: &TraceSettings) -> Result<TraceOutput, TraceError> {
    LoadedImage::decode(bytes)?.trace(settings, &CancelToken::new())
}
