/**
 * Palette helpers: pure functions over SVG text. They read and rewrite the `fill` of the
 * `<path … fill="#RRGGBB"/>` elements the backend writes (one per line) and never touch the DOM.
 *
 * Edits are plain data, so a list of them can be stored and applied again to another SVG.
 */

/** One colour of an SVG and how many paths are filled with it. */
export interface PaletteColor {
  /** `#RRGGBB`, uppercase. */
  hex: string
  paths: number
}

/**
 * One change to the colours of an SVG. Colours are `#RRGGBB`; case does not matter.
 *
 * - `recolor`: every path filled with `from` is filled with `to`.
 * - `merge`: every path filled with `from` joins the colour `into`, which is already in the SVG.
 * - `delete`: every path filled with `color` is removed.
 */
export type PaletteEdit =
  | { kind: 'recolor'; from: string; to: string }
  | { kind: 'merge'; from: string; into: string }
  | { kind: 'delete'; color: string }

/** A `<path>` element together with the line break that follows it. */
const PATH_ELEMENT = /<path\b[^>]*>(?:\r?\n)?/g
const FILL_ATTRIBUTE = /(\sfill=")(#[0-9a-fA-F]{6})(")/

/** Writes a hex colour the way the backend does: `#RRGGBB` in uppercase. */
export function normalizeHex(hex: string): string {
  return hex.trim().toUpperCase()
}

function fillOf(pathElement: string): string | null {
  const match = FILL_ATTRIBUTE.exec(pathElement)
  return match === null ? null : normalizeHex(match[2])
}

/**
 * Every unique fill colour in `svg` with its path count, most used first. Colours used by the
 * same number of paths stay in document order.
 */
export function extractPalette(svg: string): PaletteColor[] {
  const counts = new Map<string, number>()
  for (const [element] of svg.matchAll(PATH_ELEMENT)) {
    const fill = fillOf(element)
    if (fill !== null) counts.set(fill, (counts.get(fill) ?? 0) + 1)
  }
  return [...counts]
    .map(([hex, paths]) => ({ hex, paths }))
    .sort((a, b) => b.paths - a.paths)
}

/** Fills every path of colour `from` with `to`. */
function refill(svg: string, from: string, to: string): string {
  const source = normalizeHex(from)
  const target = normalizeHex(to)
  return svg.replace(PATH_ELEMENT, (element) =>
    fillOf(element) === source ? element.replace(FILL_ATTRIBUTE, `$1${target}$3`) : element,
  )
}

/** Applies one edit to the SVG text and returns the new text. `svg` itself is not changed. */
export function applyEdit(svg: string, edit: PaletteEdit): string {
  switch (edit.kind) {
    case 'recolor':
      return refill(svg, edit.from, edit.to)
    case 'merge':
      return refill(svg, edit.from, edit.into)
    case 'delete': {
      const removed = normalizeHex(edit.color)
      return svg.replace(PATH_ELEMENT, (element) => (fillOf(element) === removed ? '' : element))
    }
  }
}

/** Applies `edits` in order, each to the result of the one before. */
export function applyEdits(svg: string, edits: readonly PaletteEdit[]): string {
  return edits.reduce(applyEdit, svg)
}
