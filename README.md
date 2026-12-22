# OpenTrace

Fast, open-source desktop application for **macOS** and **Windows** that converts raster logos (PNG, JPG, WebP) into clean, scalable **SVG** vectors — completely offline.

Powered by **Rust**, **vtracer**, and **Tauri v2**.

## Features

- **100% Offline & Private:** Images are processed locally on your machine using native Rust — no cloud uploads, no subscriptions, no rate limits.
- **Logo-Focused Controls:**
  - **Color Mode:** `Color` (multi-color logos) or `Binary` (monochrome/black icons)
  - **Curve Mode:** `Spline` (smooth Bézier curves) or `Polygon` (sharp geometric edges)
  - **Corner Threshold:** Preserve sharp angles on minimalist icons and wordmarks
  - **Filter Speckle:** Strip stray pixels and compression artifacts
  - **Color Precision & Layer Difference:** Collapse anti-aliased fringes into flat solid fills
  - **Path Precision:** Keep exported `.svg` files lightweight and clean
- **Side-by-Side Preview:** Compare original raster pixels against the live vector SVG with zoom controls before exporting.
- **One-Click Export:** Copy raw `<svg>` code or save directly as a `.svg` file.
- **Lightweight Cross-Platform Binary:** Native `.dmg` (macOS) and `.msi`/`.exe` (Windows) installers built with Tauri v2.

## Installation

Download the latest release for your OS from the [Releases](../../releases) page:
- **macOS:** `OpenTrace_<version>_aarch64.dmg` (Apple Silicon) or `x64.dmg` (Intel)
- **Windows:** `OpenTrace_<version>_x64-setup.exe` or `.msi`

> **First Launch Note (Unsigned Builds):**  
> - **macOS:** Right-click `OpenTrace.app` → click **Open** → confirm in the dialog.  
> - **Windows:** Click **More info** → **Run anyway** on the SmartScreen prompt.

## Development

### Prerequisites
- [Rust](https://www.rust-lang.org/tools/install) (stable)
- [Node.js](https://nodejs.org/) (LTS)
- Tauri v2 OS dependencies (Xcode Command Line Tools on macOS; WebView2 + C++ Build Tools on Windows)

### Run and verify

```sh
npm install
npm run tauri dev                 # launch the app with hot reload

npm test                          # frontend unit tests (Vitest)
npm run build                     # type-check and bundle the frontend
cd src-tauri && cargo check && cargo test
```

### App icon

The icon source is `src-tauri/app-icon.svg`. After editing it, regenerate the icon set in `src-tauri/icons/`:

```sh
npm run tauri icon src-tauri/app-icon.svg
rm -rf src-tauri/icons/ios src-tauri/icons/android   # mobile icons are not used
cp src-tauri/app-icon.svg public/favicon.svg          # the mark shown in the app header
```
