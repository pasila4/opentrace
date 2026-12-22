//! Tauri commands. They only move data between the window and the vectorizer; all heavy work
//! runs on a blocking background thread so the window never freezes.

use std::path::PathBuf;
use std::sync::Mutex;

use tauri::{AppHandle, Manager};
use tauri_plugin_clipboard_manager::ClipboardExt;
use vtracer::CancelToken;

use crate::settings::TraceSettings;
use crate::vectorizer::{ImageMeta, LoadedImage, TraceOutput};

#[derive(Default)]
pub struct AppState {
    /// The decoded image and its cached segmentation, kept between traces.
    image: Mutex<Option<LoadedImage>>,
    /// The number the window gave the image held in `image`. Only changed while `image` is locked.
    image_id: Mutex<u64>,
    /// Cancel token of the trace that is currently running.
    running: Mutex<Option<CancelToken>>,
}

impl AppState {
    /// Cancels the running trace, if any, and registers `next` as the current one.
    fn supersede(&self, next: Option<CancelToken>) {
        let mut running = self.running.lock().unwrap_or_else(|poisoned| poisoned.into_inner());
        if let Some(previous) = std::mem::replace(&mut *running, next) {
            previous.cancel();
        }
    }

    /// Makes `loaded` the image every later trace works on, cancelling the trace of the old one.
    fn replace_image(&self, image_id: u64, loaded: LoadedImage) {
        self.supersede(None);
        let mut image = self.image.lock().unwrap_or_else(|poisoned| poisoned.into_inner());
        *self.image_id.lock().unwrap_or_else(|poisoned| poisoned.into_inner()) = image_id;
        *image = Some(loaded);
    }
}

/// Decodes the image at `path` and keeps it in backend state for later traces. `image_id` is the
/// window's number for this image, checked again by [`original_image`].
#[tauri::command]
pub async fn load_image(path: PathBuf, image_id: u64, app: AppHandle) -> Result<ImageMeta, String> {
    tauri::async_runtime::spawn_blocking(move || {
        let loaded = LoadedImage::open(&path).map_err(|error| error.to_string())?;
        let meta = loaded.meta().clone();
        app.state::<AppState>().replace_image(image_id, loaded);
        Ok(meta)
    })
    .await
    .map_err(|error| error.to_string())?
}

/// Takes the image on the system clipboard as the loaded image. The clipboard is read here, in
/// the backend, so the window needs no clipboard-read permission and no pixels cross to it.
#[tauri::command]
pub async fn paste_image(image_id: u64, app: AppHandle) -> Result<ImageMeta, String> {
    tauri::async_runtime::spawn_blocking(move || {
        let no_image = |_| crate::error::TraceError::NoClipboardImage.to_string();
        let clipboard = app.clipboard().read_image().map_err(no_image)?;
        let loaded = LoadedImage::from_rgba(clipboard.width(), clipboard.height(), clipboard.rgba().to_vec())
            .map_err(|error| error.to_string())?;
        let meta = loaded.meta().clone();
        app.state::<AppState>().replace_image(image_id, loaded);
        Ok(meta)
    })
    .await
    .map_err(|error| error.to_string())?
}

/// The loaded image as PNG bytes, for the viewport to show beside the vector. Returned as a raw
/// binary response, so the window needs no file-system or asset-protocol access. The response is
/// empty when image `image_id` has already been replaced by a newer one, so the window never
/// shows one image's original beside another image's vector.
#[tauri::command]
pub async fn original_image(image_id: u64, app: AppHandle) -> Result<tauri::ipc::Response, String> {
    tauri::async_runtime::spawn_blocking(move || {
        let state = app.state::<AppState>();
        let image = state.image.lock().unwrap_or_else(|poisoned| poisoned.into_inner());
        if *state.image_id.lock().unwrap_or_else(|poisoned| poisoned.into_inner()) != image_id {
            return Ok(tauri::ipc::Response::new(Vec::new()));
        }
        let loaded = image.as_ref().ok_or_else(|| crate::error::TraceError::NoImage.to_string())?;
        loaded.original_png().map(tauri::ipc::Response::new).map_err(|error| error.to_string())
    })
    .await
    .map_err(|error| error.to_string())?
}

/// Traces the loaded image with `settings`, cancelling any trace still running. `fresh` discards
/// the cached segmentation first, so the whole trace is redone from the pixels.
#[tauri::command]
pub async fn trace(
    settings: TraceSettings,
    fresh: Option<bool>,
    app: AppHandle,
) -> Result<TraceOutput, String> {
    let cancel = CancelToken::new();
    app.state::<AppState>().supersede(Some(cancel.clone()));
    tauri::async_runtime::spawn_blocking(move || {
        let state = app.state::<AppState>();
        let mut image = state.image.lock().unwrap_or_else(|poisoned| poisoned.into_inner());
        let loaded = image.as_mut().ok_or_else(|| crate::error::TraceError::NoImage.to_string())?;
        if fresh == Some(true) {
            loaded.forget_segmentation();
        }
        loaded.trace(&settings, &cancel).map_err(|error| error.to_string())
    })
    .await
    .map_err(|error| error.to_string())?
}

/// Writes the SVG text `contents` to `path`, the location the user chose in the save dialog.
#[tauri::command]
pub async fn save_file(path: PathBuf, contents: String) -> Result<(), String> {
    tauri::async_runtime::spawn_blocking(move || {
        crate::export::save_svg(&path, &contents).map_err(|error| error.to_string())
    })
    .await
    .map_err(|error| error.to_string())?
}
