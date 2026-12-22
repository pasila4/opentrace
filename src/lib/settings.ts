/** The settings object of the trace contract. Mirrors `TraceSettings` in `src-tauri/src/settings.rs`. */
export type ColorMode = 'color' | 'bw'
export type Layering = 'cutout' | 'stacked'
export type CurveFitting = 'spline' | 'polygon' | 'pixel'

export interface TraceSettings {
  colorMode: ColorMode
  layering: Layering
  curveFitting: CurveFitting
  /** `null` leaves the palette uncapped; otherwise 2–16. */
  maxColors: number | null
  filterSpeckle: number
  colorPrecision: number
  layerDifference: number
  /** `null` is off; otherwise 0.5–3 px. */
  simplify: number | null
  pathPrecision: number
  cornerThreshold: number
  segmentLength: number
  spliceThreshold: number
  /** Trace a copy enlarged 2x. Ignored for images over 2048 px on the longest side. */
  upscale: boolean
  /**
   * Clear the flat backdrop of an opaque image before tracing. Has no effect on an image that
   * already has transparency, or one whose border has no dominant colour.
   */
  removeBackground: boolean
  /** Also clear backdrop-coloured areas the shapes surround. Only used when `removeBackground` is on. */
  removeEnclosed: boolean
  /**
   * `null` measures the tolerance from the image; otherwise 0–64, the largest difference in any
   * colour channel (of 255) that still counts as backdrop.
   */
  backgroundTolerance: number | null
}

/**
 * The Canva Logo preset: colour, cutout shapes, spline curves, at most five colours. The 2x
 * upscale is on for every preset, for the smoothest outlines.
 */
export const CANVA_LOGO_SETTINGS: TraceSettings = {
  colorMode: 'color',
  layering: 'cutout',
  curveFitting: 'spline',
  maxColors: 5,
  filterSpeckle: 4,
  colorPrecision: 6,
  layerDifference: 16,
  simplify: 0.7,
  pathPrecision: 2,
  cornerThreshold: 60,
  segmentLength: 4,
  spliceThreshold: 45,
  upscale: true,
  removeBackground: false,
  removeEnclosed: false,
  backgroundTolerance: null,
}

/** Whether two settings objects ask for the same trace. */
export function sameSettings(a: TraceSettings, b: TraceSettings): boolean {
  return (Object.keys(a) as (keyof TraceSettings)[]).every((key) => a[key] === b[key])
}
