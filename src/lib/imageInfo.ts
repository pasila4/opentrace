/** Text for the readouts about the original image. Pure functions, no DOM. */
import type { Size } from '@/lib/viewport'

/** Images longer than this on their longest side are traced from a reduced copy. Mirrors `MAX_TRACE_SIDE` in `src-tauri/src/raster.rs`. */
export const MAX_TRACE_SIDE = 4096

/** The 2x upscale is unavailable for images longer than this on their longest side. Mirrors `MAX_UPSCALE_SIDE` in `src-tauri/src/raster.rs`. */
export const MAX_UPSCALE_SIDE = 2048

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

/** Why the 2x upscale switch is unavailable for a large image. */
export function upscaleUnavailableNotice(): string {
  return `Not available: this image is over ${MAX_UPSCALE_SIDE} px on its longest side, which is already large enough to trace well.`
}
