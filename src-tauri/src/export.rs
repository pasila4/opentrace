//! Writing the finished SVG to the place the user picked in the save dialog.

use std::fmt;
use std::fs;
use std::path::Path;

#[derive(Debug, Clone, PartialEq)]
pub enum ExportError {
    /// The target is not an `.svg` file. Saving only ever writes SVG files.
    NotSvg(String),
    /// The file could not be written.
    Unwritable { file: String, detail: String },
}

impl fmt::Display for ExportError {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        match self {
            Self::NotSvg(file) => {
                write!(f, "\"{file}\" was not saved: the file name must end in .svg.")
            }
            Self::Unwritable { file, detail } => write!(f, "\"{file}\" could not be saved: {detail}"),
        }
    }
}

impl std::error::Error for ExportError {}

/// Writes `svg` to `path` byte for byte, replacing any file already there.
///
/// Only paths ending in `.svg` are accepted, so the command built on this cannot be used to
/// overwrite other kinds of file.
pub fn save_svg(path: &Path, svg: &str) -> Result<(), ExportError> {
    let file = path
        .file_name()
        .map_or_else(|| path.to_string_lossy().into_owned(), |name| name.to_string_lossy().into_owned());
    let is_svg = path.extension().is_some_and(|extension| extension.eq_ignore_ascii_case("svg"));
    if !is_svg {
        return Err(ExportError::NotSvg(file));
    }
    fs::write(path, svg).map_err(|error| ExportError::Unwritable { file, detail: error.to_string() })
}
