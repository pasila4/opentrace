//! Tauri commands. They only move data between the window and the vectorizer; all heavy work
//! runs on a blocking background thread so the window never freezes.

use std::path::PathBuf;
use std::sync::{Mutex, MutexGuard, PoisonError};

use tauri::{AppHandle, Manager};
use tauri_plugin_clipboard_manager::ClipboardExt;
use vtracer::CancelToken;

use crate::error::TraceError;
use crate::settings::TraceSettings;
use crate::vectorizer::{ImageMeta, LoadedImage, TraceOutput};

/// The image the window is working on.
struct HeldImage {
    /// The number the window gave this image.
    id: u64,
    /// The decoded image and its cached segmentation, kept between traces.
    loaded: LoadedImage,
}

#[derive(Default)]
pub struct AppState {
    image: Mutex<Option<HeldImage>>,
    /// Cancel token of the trace that is currently running.
    running: Mutex<Option<CancelToken>>,
}

/// Locks `mutex`. A panic on another thread while it held the lock does not make the value
/// unusable here, so a poisoned lock is taken all the same.
fn lock<T>(mutex: &Mutex<T>) -> MutexGuard<'_, T> {
    mutex.lock().unwrap_or_else(PoisonError::into_inner)
}

impl AppState {
    /// Cancels the running trace, if any, and registers `next` as the current one.
    fn supersede(&self, next: Option<CancelToken>) {
        if let Some(previous) = std::mem::replace(&mut *lock(&self.running), next) {
            previous.cancel();
        }
    }

    /// Makes `loaded` the image every later trace works on, cancelling the trace of the old one.
    fn replace_image(&self, id: u64, loaded: LoadedImage) {
        self.supersede(None);
        *lock(&self.image) = Some(HeldImage { id, loaded });
    }
}

/// Runs `work` on a blocking background thread, so the window never waits on it, and turns its
/// error into the message the window shows.
async fn blocking<T, E>(work: impl FnOnce() -> Result<T, E> + Send + 'static) -> Result<T, String>
where
    T: Send + 'static,
    E: ToString + Send + 'static,
{
    tauri::async_runtime::spawn_blocking(move || work().map_err(|error| error.to_string()))
        .await
        .map_err(|error| error.to_string())?
}

/// Keeps a freshly loaded image in backend state as image `image_id` and describes it.
fn hold(app: &AppHandle, image_id: u64, loaded: LoadedImage) -> ImageMeta {
    let meta = loaded.meta().clone();
    app.state::<AppState>().replace_image(image_id, loaded);
    meta
}

/// Decodes the image at `path` and keeps it in backend state for later traces. `image_id` is the
/// window's number for this image, checked again by [`original_image`].
#[tauri::command]
pub async fn load_image(path: PathBuf, image_id: u64, app: AppHandle) -> Result<ImageMeta, String> {
    blocking(move || LoadedImage::open(&path).map(|loaded| hold(&app, image_id, loaded))).await
}

/// Takes the image on the system clipboard as the loaded image. The clipboard is read here, in
/// the backend, so the window needs no clipboard-read permission and no pixels cross to it.
#[tauri::command]
pub async fn paste_image(image_id: u64, app: AppHandle) -> Result<ImageMeta, String> {
    blocking(move || {
        let clipboard = app.clipboard().read_image().map_err(|_| TraceError::NoClipboardImage)?;
        let loaded = LoadedImage::from_rgba(clipboard.width(), clipboard.height(), clipboard.rgba().to_vec())?;
        Ok::<_, TraceError>(hold(&app, image_id, loaded))
    })
    .await
}

/// The loaded image as PNG bytes, for the viewport to show beside the vector. Returned as a raw
/// binary response, so the window needs no file-system or asset-protocol access. The response is
/// empty when image `image_id` has already been replaced by a newer one, so the window never
/// shows one image's original beside another image's vector.
#[tauri::command]
pub async fn original_image(image_id: u64, app: AppHandle) -> Result<tauri::ipc::Response, String> {
    blocking(move || {
        let state = app.state::<AppState>();
        let image = lock(&state.image);
        let held = image.as_ref().ok_or(TraceError::NoImage)?;
        if held.id != image_id {
            return Ok(tauri::ipc::Response::new(Vec::new()));
        }
        held.loaded.original_png().map(tauri::ipc::Response::new)
    })
    .await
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
    blocking(move || {
        let state = app.state::<AppState>();
        let mut image = lock(&state.image);
        let held = image.as_mut().ok_or(TraceError::NoImage)?;
        if fresh == Some(true) {
            held.loaded.forget_segmentation();
        }
        held.loaded.trace(&settings, &cancel)
    })
    .await
}

/// Writes the SVG text `contents` to `path`, the location the user chose in the save dialog.
#[tauri::command]
pub async fn save_file(path: PathBuf, contents: String) -> Result<(), String> {
    blocking(move || crate::export::save_svg(&path, &contents)).await
}
