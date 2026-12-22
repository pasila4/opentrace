/** Text for the readouts about the original image. Pure functions, no DOM. */

/** Images longer than this on their longest side are traced from a reduced copy. Mirrors `MAX_TRACE_SIDE` in `src-tauri/src/raster.rs`. */
export const MAX_TRACE_SIDE = 4096

interface Size {
  width: number
  height: number
}

/** A byte count as `B`, `KB` or `MB` (1024-based), with one decimal above bytes. */
export function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`
  const kilobytes = bytes / 1024
  // Compare the rounded value so 1023.96 KB reads as 1.0 MB, not 1024.0 KB.
  if (Number(kilobytes.toFixed(1)) < 1024) return `${kilobytes.toFixed(1)} KB`
  return `${(kilobytes / 1024).toFixed(1)} MB`
}

/** Pixel dimensions, for example `128 × 96 px`. */
export function formatDimensions({ width, height }: Size): string {
  return `${width} × ${height} px`
}

export function transparencyLabel(hasTransparency: boolean): string {
  return hasTransparency ? 'Transparent' : 'Opaque'
}

/** The notice shown when an image was too large to trace at full size. */
export function downscaleNotice(original: Size): string {
  return `This image is larger than ${MAX_TRACE_SIDE} px, so it was traced at a reduced size. The SVG still measures ${formatDimensions(original)}.`
}
