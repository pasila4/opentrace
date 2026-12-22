/**
 * Zoom and pan maths for the comparison viewport. Pure functions, no DOM.
 *
 * One `View` is shared by every pane. Its offset is measured from the centre of a pane to the
 * centre of the image, in screen pixels, so two panes of the same size given the same view show
 * exactly the same region of the image.
 */

export interface Size {
  width: number
  height: number
}

export interface Point {
  x: number
  y: number
}

export interface View {
  /** Screen pixels per image pixel: 1 is 100%. */
  zoom: number
  /** Offset of the image centre from the pane centre, in screen pixels. */
  x: number
  y: number
}

export interface Rect {
  left: number
  top: number
  width: number
  height: number
}

export const MIN_ZOOM = 0.25
export const MAX_ZOOM = 16

/** The image at 100%, centred. */
export const ACTUAL_SIZE: View = { zoom: 1, x: 0, y: 0 }

/** Space kept free around a fitted image, in screen pixels. */
export const FIT_PADDING = 32

/** How fast the wheel zooms: one 100-unit notch is about 16%. */
const WHEEL_SENSITIVITY = 0.0015

function clampZoom(zoom: number): number {
  return Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, zoom))
}

/**
 * Changes the zoom to `zoom` (clamped to 25%–1600%) while keeping the image point under
 * `anchor` in place. `anchor` is measured from the pane centre.
 */
export function zoomAt(view: View, zoom: number, anchor: Point): View {
  const next = clampZoom(zoom)
  const ratio = next / view.zoom
  return {
    zoom: next,
    x: anchor.x - (anchor.x - view.x) * ratio,
    y: anchor.y - (anchor.y - view.y) * ratio,
  }
}

/** Applies a mouse-wheel movement of `deltaY` (negative is up, which zooms in) at `anchor`. */
export function wheelZoom(view: View, deltaY: number, anchor: Point): View {
  return zoomAt(view, view.zoom * Math.exp(-deltaY * WHEEL_SENSITIVITY), anchor)
}

/** Moves the image by a drag of `dx`, `dy` screen pixels. */
export function panBy(view: View, dx: number, dy: number): View {
  return { zoom: view.zoom, x: view.x + dx, y: view.y + dy }
}

/** The centred view at which the whole image fits inside `pane` with `padding` around it. */
export function fitView(content: Size, pane: Size, padding: number = FIT_PADDING): View {
  const width = pane.width - 2 * padding
  const height = pane.height - 2 * padding
  if (width <= 0 || height <= 0 || content.width <= 0 || content.height <= 0) return ACTUAL_SIZE
  return { zoom: clampZoom(Math.min(width / content.width, height / content.height)), x: 0, y: 0 }
}

/** Where the image sits inside `pane`, from the pane's top-left corner, in screen pixels. */
export function contentRect(view: View, content: Size, pane: Size): Rect {
  const width = content.width * view.zoom
  const height = content.height * view.zoom
  return {
    left: pane.width / 2 + view.x - width / 2,
    top: pane.height / 2 + view.y - height / 2,
    width,
    height,
  }
}

/** The zoom as the user reads it, such as `100%`. */
export function zoomLabel(view: View): string {
  return `${Math.round(view.zoom * 100)}%`
}
