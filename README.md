<div align="center">

<img src="src-tauri/app-icon.svg" width="96" alt="OpenTrace icon">

# OpenTrace

**Turn a raster logo into a clean, editable SVG, entirely on your own computer.**

A free, open-source desktop app for macOS and Windows. Drop in a PNG, JPG or WebP,
tune the trace with a live preview, and export an SVG whose colours you can change in
Canva, Figma, Illustrator or Inkscape.

Built with Rust, [vtracer](https://github.com/visioncortex/vtracer) and Tauri 2 · MIT licensed

</div>

![OpenTrace comparing an original logo with its traced vector in split view](docs/screenshots/split-view.png)

## Contents

- [Why OpenTrace](#why-opentrace)
- [Screenshots](#screenshots)
- [Features](#features)
- [Install](#install)
- [Run from source](#run-from-source)
- [How to use it](#how-to-use-it)
- [Canva tips](#canva-tips)
- [Everything the app does](#everything-the-app-does)
- [Development](#development)
- [License](#license)

## Why OpenTrace

- **Private and offline.** Images are traced on your machine. There is no login, upload, telemetry or auto-update, and the app never uses the network.
- **Made for logos.** Presets and controls are aimed at flat, few-colour artwork, not photographs.
- **Recolourable output.** Every shape is its own path with a plain hex fill, so design tools let you change each colour.
- **See before you save.** The original and the vector are compared live, and the file size, path count and colour count update with every change.

## Screenshots

| Side by side, light theme | Outline view |
| --- | --- |
| ![The original and the vector side by side in the light theme](docs/screenshots/side-by-side-light.png) | ![Path outlines of the traced logo](docs/screenshots/outline-view.png) |

The screenshots were taken from a debug build, which traces far more slowly than a release build, so the trace time shown in them is not typical.

## Features

| | |
| --- | --- |
| **Three ways to open an image** | Drag and drop, the file picker, or paste from the clipboard with Cmd/Ctrl+V. |
| **Four presets** | Canva Logo, Monochrome / Flat Icon, Geometric / Straight Edges, and High Detail / Illustration. |
| **Live tuning** | Colour mode, layering, curve fitting, max colours, speckle filter, precision and more, each with a plain-language tooltip. The preview retraces as you adjust. |
| **Palette inspector** | Recolour, delete or merge colours, with a badge that shows whether the result fits Canva's five-colour limit. |
| **Four comparison views** | Split with a draggable divider, side by side, SVG only, and outline. Zoom, pan, and check the logo on a checkerboard, dark, light or custom background. |
| **Clean export** | Save an `.svg`, copy the code, or read it with syntax highlighting. No groups, styles, gradients or embedded images. |
| **Light and dark themes** | Follows the system on first launch and remembers your choice, along with the last preset, view and background. |
| **Background removal** | Clears a flat backdrop, white or any other single colour, before tracing, with no halo left around the shapes. For plain backdrops only, not photos or gradients. |
| **Transparency and large images** | Transparent backgrounds stay transparent, and **Remove background** clears a flat backdrop from an opaque logo. Images over 4096 px are traced at a reduced size and still export at their original dimensions. A 2x upscale helps low-resolution logos. |

## Install

Installers are attached to each version on the [Releases](../../releases) page:

- **macOS:** `OpenTrace_<version>_aarch64.dmg` (Apple Silicon) or `OpenTrace_<version>_x64.dmg` (Intel)
- **Windows:** `OpenTrace_<version>_x64-setup.exe` or `.msi`

If the Releases page is empty, no version has been published yet; [run from source](#run-from-source) instead.

### First launch

The installers are not notarised by Apple and not code signed for Windows, so each system shows a warning the first time. The steps below are needed once per install.

**macOS**

1. Open the `.dmg` and drag **OpenTrace** into **Applications**.
2. Right-click (or Control-click) `OpenTrace.app` in Applications, choose **Open**, and confirm in the dialog.
3. If there is no **Open** option in that dialog, open **System Settings → Privacy & Security**, scroll to the message about OpenTrace and click **Open Anyway**.

On Apple Silicon Macs the warning is often *"OpenTrace is damaged and can't be opened. You should move it to the Trash."* with no way to open it. The app is not damaged: macOS marks every downloaded file as quarantined and refuses apps that are not notarised. Remove the quarantine mark in Terminal, then open the app normally:

```sh
xattr -cr /Applications/OpenTrace.app
```

**Windows**

1. Run `OpenTrace_<version>_x64-setup.exe` (or the `.msi`).
2. When Microsoft Defender SmartScreen shows *"Windows protected your PC"*, click **More info**, then **Run anyway**.

The app needs the Microsoft Edge WebView2 runtime. It is part of Windows 11 and of up-to-date Windows 10; the installers download it if it is missing.

OpenTrace itself never uses the network: there is no login, no upload, no telemetry and no auto-update. To update, download a newer installer from the Releases page.

## Run from source

You need:

- [Rust](https://www.rust-lang.org/tools/install) (stable)
- [Node.js](https://nodejs.org/) (LTS)
- The Tauri 2 system dependencies: Xcode Command Line Tools on macOS; WebView2 and the C++ Build Tools on Windows

Then:

```sh
git clone https://github.com/pasila4/opentrace.git
cd opentrace
npm install
npm run tauri dev
```

The first run compiles the Rust backend, which takes a few minutes. After that the app window opens and reloads as you edit the code.

To build an installer for your own machine:

```sh
npm run tauri build
```

The bundles are written to `src-tauri/target/release/bundle/`.

## How to use it

1. Open a logo: drop it on the window, click **Choose image**, or paste it.
2. Pick a preset. **Canva Logo** is the default and suits most flat logos.
3. Compare the original with the vector, and adjust the controls until the shapes look right. Turn on **Remove background** for a logo on a plain backdrop, and **2x upscale** for a small or blurry source.
4. In the palette, recolour, merge or delete colours if needed.
5. Click **Save SVG**, or **Copy SVG** to paste the code elsewhere.

## Canva tips

- Canva is reported to let you change only about five colours of an uploaded SVG. That figure comes from third-party guides, not from an official Canva page, and reports differ on what happens above five: some say the extra colours are locked, others that the upload is rejected. Treat five as a working limit and check with your own file.
- Start with the **Canva Logo** preset, or click **Optimize for Canva** on any trace, to cap the result at five colours. Watch the **Canva-friendly** badge in the palette inspector.
- Colours are reduced during the trace, before curves are fitted, so neighbouring areas that end up the same colour become a single shape.
- If the trace kept two shades that should be one, merge them in the palette inspector.
- Turn on **Remove background** if you want a logo on a plain backdrop to come out on a transparent background. The backdrop then no longer takes one of the five colours.
- Canva's help pages list a 3 MB limit for SVG uploads. If the app warns that the file is over 3 MB, raise **Simplify** or **Filter Speckle**, lower **Path Precision**, or reduce the number of colours.
- In Canva, upload the `.svg` file, add it to a design, select it, and use the colour swatches in the toolbar above the canvas to change each colour.

## Everything the app does

**Image input**

- Drag an image onto the window, choose one with the native file picker, or paste one from the clipboard with Cmd/Ctrl+V.
- PNG, JPG, JPEG and WebP are accepted. Anything else is rejected with a clear message.
- The original's pixel dimensions, file size and transparency are shown, and you can load a different image at any time. One image is open at a time.
- Transparent backgrounds stay transparent. Pixels less than half opaque are dropped and the rest are traced as solid, so shapes have clean edges and no partial opacity.
- **Remove background** clears the flat backdrop of an opaque image before tracing, so the SVG holds only the logo. The backdrop colour is found from the image border, and only the backdrop connected to the border is cleared, so parts of the logo in the same colour are kept. The blended rim between logo and backdrop is split between the two, which leaves no halo.
- **Also remove enclosed areas** clears backdrop-coloured areas the logo surrounds as well, such as the inside of an "O".
- **Tolerance** sets how far a colour may be from the backdrop and still be removed. It is measured from the image until you move the slider, and **Auto** returns to the measured value. Opening another image also returns to the measured value.
- A line under the switch names the colour being removed, or says that the image is already transparent or that no flat background was found. In both of those cases the image is traced as if the switch were off.
- Removal handles flat, single-colour backdrops only. It does not cut subjects out of photographs, and a gradient, textured or photographic backdrop is reported as not found. The original pane always shows the image as it was loaded.
- Images larger than 4096 px on the longest side are traced at a reduced size, with a notice. The exported SVG always reports the original image's dimensions.

**Presets**

- **Canva Logo** (the default): at most five colours, non-overlapping cutout shapes and smooth curves.
- **Monochrome / Flat Icon:** a single `#000000` fill. Dark areas are traced, judged by perceived brightness, so a mid blue or red counts as dark. On a transparent background a mostly light logo is traced as the silhouette of everything opaque; in a mostly dark one, light details stay as holes.
- **Geometric / Straight Edges:** straight polygon edges for angular logos.
- **High Detail / Illustration:** more colours and finer detail for complex artwork.

Choosing a preset moves every control to that preset's values, so you can see what changed and adjust from there. The background removal controls belong to no preset and stay as they are.

**Tuning controls**

- Colour or black-and-white tracing.
- Layering: non-overlapping cutout shapes or stacked layers.
- Curve fitting: smooth curves, straight polygon edges or exact pixel outlines.
- Max colours (off, or 2–16), filter speckle, colour precision, layer difference, simplify and path precision.
- A 2x upscale toggle for low-resolution logos, unavailable for images over 2048 px on the longest side.
- A collapsed **Advanced** section with corner threshold, segment length and splice threshold.
- Every control has a plain-language tooltip.
- The preview retraces shortly after you stop moving a slider. Tracing runs in the background, so the window stays responsive, and only the result for your latest settings is shown.
- **Retrace** forces a fresh trace. **Reset** returns to the current preset's defaults and clears palette edits; it leaves background removal as it is.

**Palette inspector**

- Lists every colour in the SVG with its hex code and path count.
- Click a swatch to recolour every shape of that colour, delete a colour (for example a solid background box), or select two swatches and merge them.
- Your edits are kept when you change a setting. After each retrace they are reapplied, and a note says how many were reapplied and how many no longer matched.
- A **Canva-friendly: X/5 colours** badge is green at five colours or fewer and turns into an amber warning above five.
- **Optimize for Canva** retraces the image with at most five colours.
- A warning appears when the SVG is larger than 3 MB.

**Comparison viewport**

- Four views: split with a draggable divider, side-by-side, SVG only, and outline (path outlines only, drawn as a thin blue line that stays visible on whichever canvas background is chosen, for checking curve quality and stray shapes). The outline is only a view; the saved SVG is not changed.
- Zoom with the mouse wheel from 25% to 1600% and pan by dragging. Zoom and pan are shared by the original and the vector.
- **Fit** always shows the whole image, even when a very large one needs a zoom below 25%. **100%** shows it at actual size.
- Canvas background: checkerboard, dark, light or a custom colour. The choice is separate from the app theme, so a logo can be checked on dark and on white in either theme.

**Export and stats**

- SVG file size, path count, colour count and trace time are shown for every trace.
- Save through the native save dialog with the original file's name suggested, or copy the SVG code to the clipboard.
- View the raw SVG code with syntax highlighting.

**Light and dark themes**

- The app follows the system's light or dark setting on first launch.
- The sun and moon button in the header switches theme, and the choice is remembered.
- The app remembers your last preset, view mode and canvas background, and whether **Remove background** was on. Images are not remembered.

**What the exported SVG looks like**

- Every shape is its own `<path>` with an inline six-digit hex `fill`, so each one can be recoloured individually in Canva, Figma, Illustrator and Inkscape.
- The root element has `viewBox`, `width` and `height` set to the original image's size.
- There are no groups, `<style>` blocks, classes, gradients, masks, clip paths, opacity attributes, transforms or embedded images.

## Development

```sh
npm test                          # frontend unit and component tests (Vitest)
npm run build                     # type-check and bundle the frontend
cd src-tauri && cargo check && cargo test
```

`cargo clippy --all-targets` (in `src-tauri/`) runs the Rust lints.

### Project layout

- `src/`: the React, TypeScript and Tailwind frontend. UI controls are shadcn/ui components in `src/components/ui/`, and the SVG helper functions (palette extraction, recolour, merge, delete, outline) are in `src/lib/`, tested with Vitest.
- `src-tauri/src/`: the Rust backend. The vectorizer decodes and traces the image with `vtracer`, the cleaner enforces the output rules listed above, and the Tauri commands run tracing on a background thread.
- `src-tauri/tests/`: Rust integration tests for the trace function and the cleaner.
- `src-tauri/tauri.conf.json`: app name (`OpenTrace`), identifier (`com.opentrace.app`), version and bundle settings.

### Releasing

Pushing a tag that starts with `v` runs `.github/workflows/release.yml`, which builds the installers on GitHub's runners and publishes a GitHub release with them attached.

1. Set the same version in `package.json`, `src-tauri/Cargo.toml` and `src-tauri/tauri.conf.json`, and commit. The workflow stops if the tag does not match the version in `tauri.conf.json`.
2. Before the first release, upload three exports to Canva (a flat logo, a transparent logo and a five-colour logo) and confirm that each colour can be changed. Recheck the five-colour and 3 MB figures at the same time.
3. Tag and push:

   ```sh
   git tag v0.1.0
   git push origin v0.1.0
   ```

The workflow creates a draft release, builds three targets (macOS Apple Silicon, macOS Intel and Windows) with `tauri-apps/tauri-action`, uploads a `.dmg` for each macOS architecture and the `-setup.exe` and `.msi` installers for Windows, and publishes the release once all three builds have succeeded. If a build fails the release stays a draft; re-run the failed job from the Actions tab.

macOS builds are signed ad hoc (`bundle.macOS.signingIdentity` is `"-"` in `tauri.conf.json`) and are not notarised. Windows builds are not signed. To sign and notarise the macOS builds later, add these repository secrets; the workflow picks them up without any other change:

| Secret | Value |
| --- | --- |
| `APPLE_CERTIFICATE` | Base64 of the exported Developer ID `.p12` certificate |
| `APPLE_CERTIFICATE_PASSWORD` | Password of the `.p12` file |
| `APPLE_SIGNING_IDENTITY` | For example `Developer ID Application: Your Name (TEAMID)` |
| `APPLE_ID` | Apple ID used for notarisation |
| `APPLE_PASSWORD` | App-specific password for that Apple ID |
| `APPLE_TEAM_ID` | Apple developer team ID |

Linux builds are not produced.

### App icon

The icon is the OpenTrace logo, a white ring with a vector-blue pen nib, on a deep-slate rounded square. The logo itself was traced from a PNG with OpenTrace. Its source is `src-tauri/app-icon.svg`. After editing it, regenerate the icon set in `src-tauri/icons/`:

```sh
npm run tauri icon src-tauri/app-icon.svg
rm -rf src-tauri/icons/ios src-tauri/icons/android   # mobile icons are not used
cp src-tauri/app-icon.svg public/favicon.svg          # the mark shown in the app header
```

### Colours and themes

The brand colours are pure white `#FFFFFF`, vector blue `#2563EB` and deep slate `#0F172A`.

- Every colour is a CSS variable in `src/index.css`, defined once for the light theme (`:root`) and once for the dark theme (`.dark`), and used through the Tailwind tokens in `tailwind.config.ts`. Components use the tokens and never a hex code.
- Blue is the primary colour and is used sparingly: the main action of a view, selected and "on" states, the slider, focus rings, the split divider, the drop highlight, the busy indicator and the outline stroke. Surfaces, borders, text and secondary buttons are neutral slate.
- `primary` is the blue fill under white text. `brand` is blue as text, icon or thin line; it is the lighter `#60A5FA` on the dark theme, where `#2563EB` does not have enough contrast.
- Success, warning and error each have a base colour for marks and edges and a `-text` shade that is readable as text.
- `src/lib/brandPalette.test.ts` checks the variable values, the WCAG AA contrast of the colour pairs in use, and that no component hard-codes a colour.

## License

OpenTrace is released under the [MIT License](LICENSE).
