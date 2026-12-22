/**
 * SVG helpers: pure functions over SVG text. They take the text the backend returns (one
 * `<path d="…" fill="#RRGGBB"/>` per line) and never touch the DOM.
 */

/** A `data:` URL that renders `svg` in an `<img>`, so the markup never runs as part of the page. */
export function svgDataUrl(svg: string): string {
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`
}

/**
 * A copy of `svg` for the screen that fills the box it is drawn in exactly, the way a raster
 * image does. Without it an SVG in an `<img>` keeps its own aspect ratio, and a browser that
 * snaps a very small box to whole pixels then draws it narrower than the original beside it.
 */
export function fillBox(svg: string): string {
  return svg.replace(/<svg\b(?![^>]*\bpreserveAspectRatio=)/, '<svg preserveAspectRatio="none"')
}

/** One `<path>` element of an SVG. */
export interface SvgPath {
  /** The element's text, together with the line break that follows it. */
  element: string
  /** Its fill as `#RRGGBB` in uppercase; `null` when it has no six-digit hex fill. */
  fill: string | null
}

const PATH_ELEMENT = /<path\b[^>]*>(?:\r?\n)?/g
const FILL_ATTRIBUTE = /(\sfill=")(#[0-9a-fA-F]{6})(")/

/** Writes a hex colour the way the backend does: `#RRGGBB` in uppercase. */
export function normalizeHex(hex: string): string {
  return hex.trim().toUpperCase()
}

function fillOf(element: string): string | null {
  const match = FILL_ATTRIBUTE.exec(element)
  return match === null ? null : normalizeHex(match[2])
}

/**
 * Returns `svg` with every path replaced by what `rewrite` returns for it. This is the one place
 * that finds paths and reads their fills, so everything that counts or changes colours agrees.
 */
export function mapPaths(svg: string, rewrite: (path: SvgPath) => string): string {
  return svg.replace(PATH_ELEMENT, (element) => rewrite({ element, fill: fillOf(element) }))
}

/** The fill of every path in document order. */
export function pathFills(svg: string): (string | null)[] {
  return Array.from(svg.matchAll(PATH_ELEMENT), ([element]) => fillOf(element))
}

/** The path `element` filled with `hex` instead of the hex colour it has. */
export function withFill(element: string, hex: string): string {
  return element.replace(FILL_ATTRIBUTE, `$1${normalizeHex(hex)}$3`)
}
