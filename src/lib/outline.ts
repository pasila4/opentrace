/**
 * Outline rendering for the viewport: the same paths with no fill and a thin accent stroke.
 * A pure function over SVG text, for display only. It returns new text, so the exportable SVG
 * is never touched.
 */

/** The accent colour outlines are drawn in. */
export const OUTLINE_COLOR = '#bbfe17'

// `non-scaling-stroke` keeps the line 1 px wide on screen at every zoom level.
const OUTLINE_PAINT = `fill="none" stroke="${OUTLINE_COLOR}" stroke-width="1" vector-effect="non-scaling-stroke"`

const PATH_TAG = /<path\b([^>]*?)\s*(\/?)>/g
const PAINT_ATTRIBUTE = /\s+(?:fill|stroke|stroke-width|vector-effect)="[^"]*"/g

/** Returns a copy of `svg` in which every path is an unfilled 1 px outline. */
export function outlineSvg(svg: string): string {
  return svg.replace(PATH_TAG, (_tag, attributes: string, selfClosing: string) => {
    const geometry = attributes.replace(PAINT_ATTRIBUTE, '')
    return `<path${geometry} ${OUTLINE_PAINT}${selfClosing}>`
  })
}
