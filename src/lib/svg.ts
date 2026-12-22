/**
 * SVG helpers: pure functions over SVG text. They take the text the backend returns (one
 * `<path d="…" fill="#RRGGBB"/>` per line) and never touch the DOM.
 */

/** A `data:` URL that renders `svg` in an `<img>`, so the markup never runs as part of the page. */
export function svgDataUrl(svg: string): string {
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`
}
