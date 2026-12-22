//! Errors the backend reports to the user. Every message is written to be shown as-is.

use std::fmt;

#[derive(Debug, Clone, PartialEq)]
pub enum TraceError {
    /// The file extension is not one of the supported image formats.
    UnsupportedFormat(String),
    /// The file could not be read from disk.
    Unreadable(String),
    /// The bytes are not a decodable PNG, JPEG or WebP image.
    Undecodable(String),
    /// Paste was asked for while the clipboard held text, files or nothing at all.
    NoClipboardImage,
    /// A trace was requested before any image was loaded.
    NoImage,
    /// No pixel is opaque enough to survive the alpha cut.
    FullyTransparent,
    /// Background removal cleared every pixel.
    NothingLeft,
    /// The trace was superseded by a newer request.
    Cancelled,
    /// The tracer or the SVG cleaner failed.
    Trace(String),
}

impl fmt::Display for TraceError {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        match self {
            Self::UnsupportedFormat(name) => write!(
                f,
                "\"{name}\" is not a supported image. OpenTrace opens PNG, JPG, JPEG and WebP files."
            ),
            Self::Unreadable(detail) => write!(f, "The file could not be read: {detail}"),
            Self::Undecodable(detail) => write!(
                f,
                "The image could not be decoded. It may be damaged or not really a PNG, JPG or WebP file ({detail})."
            ),
            Self::NoClipboardImage => write!(
                f,
                "There is no image on the clipboard. Copy an image or take a screenshot, then paste again."
            ),
            Self::NoImage => write!(f, "No image is loaded. Open an image first."),
            Self::FullyTransparent => {
                write!(f, "The image is fully transparent, so there is nothing to trace.")
            }
            Self::NothingLeft => write!(
                f,
                "Removing the background left nothing to trace. Lower the tolerance or turn off Remove background."
            ),
            Self::Cancelled => write!(f, "The trace was cancelled."),
            Self::Trace(detail) => write!(f, "Tracing failed: {detail}"),
        }
    }
}

impl std::error::Error for TraceError {}

impl From<vtracer::Error> for TraceError {
    fn from(error: vtracer::Error) -> Self {
        match error {
            vtracer::Error::Cancelled => Self::Cancelled,
            other => Self::Trace(other.to_string()),
        }
    }
}
