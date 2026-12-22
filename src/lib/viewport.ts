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

/** The smallest and largest zoom the wheel reaches. A fitted view may be smaller: see `fitView`. */
export const MIN_ZOOM = 0.25
export const MAX_ZOOM = 16

/** The image at 100%, centred. */
export const ACTUAL_SIZE: View = { zoom: 1, x: 0, y: 0 }

/** Space kept free around a fitted image, in screen pixels. */
export const FIT_PADDING = 32

/** How fast the wheel zooms: one 100-unit notch is about 16%. */
const WHEEL_SENSITIVITY = 0.0015

/**
 * Changes the zoom to `zoom` while keeping the image point under `anchor` in place. `anchor` is
 * measured from the pane centre.
 *
 * The zoom stays within 25%–1600%, except that an image whose fitted zoom `fitZoom` is below 25%
 * can be zoomed out as far as that, so the whole image is always within reach. A view already
 * outside the range (fitted in a pane that has since grown, say) is never pushed back into it:
 * it stays where it is until the user zooms towards the range.
 */
export function zoomAt(view: View, zoom: number, anchor: Point, fitZoom: number = MIN_ZOOM): View {
  const lowest = Math.min(MIN_ZOOM, fitZoom, view.zoom)
  const highest = Math.max(MAX_ZOOM, view.zoom)
  const next = Math.min(highest, Math.max(lowest, zoom))
  const ratio = next / view.zoom
  return {
    zoom: next,
    x: anchor.x - (anchor.x - view.x) * ratio,
    y: anchor.y - (anchor.y - view.y) * ratio,
  }
}

/**
 * Applies a mouse-wheel movement of `deltaY` (negative is up, which zooms in) at `anchor`.
 * `fitZoom` is the zoom at which the image fits its pane; see `zoomAt`.
 */
export function wheelZoom(view: View, deltaY: number, anchor: Point, fitZoom: number = MIN_ZOOM): View {
  return zoomAt(view, view.zoom * Math.exp(-deltaY * WHEEL_SENSITIVITY), anchor, fitZoom)
}

/** Moves the image by a drag of `dx`, `dy` screen pixels. */
export function panBy(view: View, dx: number, dy: number): View {
  return { zoom: view.zoom, x: view.x + dx, y: view.y + dy }
}

/**
 * The centred view at which the whole image fits inside `pane` with `padding` around it. A large
 * image is shrunk as far as it takes, below 25% if need be; a tiny one is enlarged to 1600% at most.
 */
export function fitView(content: Size, pane: Size, padding: number = FIT_PADDING): View {
  const width = pane.width - 2 * padding
  const height = pane.height - 2 * padding
  if (width <= 0 || height <= 0 || content.width <= 0 || content.height <= 0) return ACTUAL_SIZE
  return { zoom: Math.min(MAX_ZOOM, width / content.width, height / content.height), x: 0, y: 0 }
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

/** The zoom as the user reads it, such as `100%`; below 10% with one decimal, such as `7.2%`. */
export function zoomLabel(view: View): string {
  const percent = view.zoom * 100
  return percent < 9.95 ? `${percent.toFixed(1)}%` : `${Math.round(percent)}%`
}
