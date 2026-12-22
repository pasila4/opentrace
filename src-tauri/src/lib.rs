//! OpenTrace backend: raster logo in, clean editable SVG out.

pub mod cleaner;
pub mod commands;
pub mod error;
pub mod export;
pub mod presets;
pub mod raster;
pub mod settings;
pub mod vectorizer;

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_fs::init())
        .plugin(tauri_plugin_clipboard_manager::init())
        .manage(commands::AppState::default())
        .invoke_handler(tauri::generate_handler![
            commands::load_image,
            commands::paste_image,
            commands::trace,
            commands::original_image,
            commands::save_file
        ])
        .run(tauri::generate_context!())
        .expect("error while running tauri application");
}
