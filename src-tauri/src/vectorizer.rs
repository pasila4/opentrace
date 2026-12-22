//! The vectorizer: decodes an image, runs the trace and hands the result to the SVG cleaner.
//!
//! This is the single entry point the trace command calls and the main test seam. A
//! [`LoadedImage`] owns the decoded pixels and the cached segmentation, so retracing with new
//! settings never decodes again and only re-clusters when a clustering setting changed.

use std::path::Path;
use std::time::Instant;

use image::codecs::png::{CompressionType, FilterType, PngEncoder};
use image::{ExtendedColorType, ImageEncoder};
use serde::Serialize;
use vtracer::compose::Compositing;
use vtracer::optimize::{CleanupPass, OptimizerPass, QuantizePass};
use vtracer::svg::SvgWriter;
use vtracer::{CancelToken, ColorImage, SegmentKey, Segmentation};

use crate::cleaner::{self, SvgStats};
use crate::error::TraceError;
use crate::settings::TraceSettings;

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
}

/// What a trace returns to the frontend.
#[derive(Debug, Clone, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct TraceOutput {
    pub svg: String,
    pub stats: TraceStats,
    pub image: ImageMeta,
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
    pixels: ColorImage,
    meta: ImageMeta,
    segmentation: Option<(SegmentKey, Segmentation)>,
}

impl LoadedImage {
    /// Decodes PNG, JPEG or WebP bytes.
    pub fn decode(bytes: &[u8]) -> Result<Self, TraceError> {
        let rgba = image::load_from_memory(bytes)
            .map_err(|error| TraceError::Undecodable(error.to_string()))?
            .to_rgba8();
        let (width, height) = rgba.dimensions();
        Ok(Self {
            pixels: ColorImage {
                pixels: rgba.into_raw(),
                width: width as usize,
                height: height as usize,
            },
            meta: ImageMeta { width, height, file_size: bytes.len() as u64 },
            segmentation: None,
        })
    }

    /// Takes over `width` x `height` RGBA pixels that never were a file, such as an image pasted
    /// from the clipboard. The reported file size is what the image would take as a PNG.
    pub fn from_rgba(width: u32, height: u32, rgba: Vec<u8>) -> Result<Self, TraceError> {
        let expected = u64::from(width) * u64::from(height) * 4;
        if expected == 0 || rgba.len() as u64 != expected {
            return Err(TraceError::Undecodable(format!(
                "{} bytes of pixel data for a {width} x {height} image",
                rgba.len()
            )));
        }
        let mut loaded = Self {
            pixels: ColorImage { pixels: rgba, width: width as usize, height: height as usize },
            meta: ImageMeta { width, height, file_size: 0 },
            segmentation: None,
        };
        loaded.meta.file_size = loaded.original_png()?.len() as u64;
        Ok(loaded)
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
    /// was decoded, rather than passing the file through, means the window always shows exactly
    /// what is traced, and works for images that never had a file.
    pub fn original_png(&self) -> Result<Vec<u8>, TraceError> {
        let mut png = Vec::new();
        PngEncoder::new_with_quality(&mut png, CompressionType::Fast, FilterType::Adaptive)
            .write_image(
                &self.pixels.pixels,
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
        let config = settings.to_config();
        let mut pipeline = config.build()?;
        if config.max_colors.is_some()
            && let Compositing::Mosaic { merge_diff, .. } = &mut pipeline.compositing
        {
            // Cutout normally merges similar neighbours into their mean colour, which invents
            // colours outside the quantised palette and can break the max-colours cap. With a
            // tolerance of 0 only identical neighbours merge, so the cap always holds.
            *merge_diff = 0;
        }

        let key = config.segment_key();
        if self.segmentation.as_ref().is_none_or(|(cached, _)| *cached != key) {
            let segmentation = pipeline.segment_with_progress(&self.pixels, cancel, &mut |_| {})?;
            self.segmentation = Some((key, segmentation));
        }
        let (_, segmentation) = self.segmentation.as_ref().expect("segmentation was just cached");
        let mut doc = pipeline.finish_with_progress(segmentation, cancel, &mut |_| {})?;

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
        })
    }
}

/// One-shot trace: image bytes and settings in, SVG and stats out.
pub fn trace_bytes(bytes: &[u8], settings: &TraceSettings) -> Result<TraceOutput, TraceError> {
    LoadedImage::decode(bytes)?.trace(settings, &CancelToken::new())
}
