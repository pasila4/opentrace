/**
 * Outline rendering for the viewport: the same paths with no fill and a thin stroke in the brand
 * accent that suits the canvas background (see `outlineStroke` in `viewPrefs.ts`).
 * A pure function over SVG text, for display only. It returns new text, so the exportable SVG
 * is never touched.
 */

import { mapPaths } from '@/lib/svg'

const OPENING = /^<path\b([^>]*?)\s*(\/?)>/
const PAINT_ATTRIBUTE = /\s+(?:fill|stroke|stroke-width|vector-effect)="[^"]*"/g

/** Returns a copy of `svg` in which every path is an unfilled 1 px outline stroked in `color`. */
export function outlineSvg(svg: string, color: string): string {
  // `non-scaling-stroke` keeps the line 1 px wide on screen at every zoom level.
  const paint = `fill="none" stroke="${color}" stroke-width="1" vector-effect="non-scaling-stroke"`
  return mapPaths(svg, ({ element }) =>
    element.replace(OPENING, (_tag, attributes: string, selfClosing: string) => {
      const geometry = attributes.replace(PAINT_ATTRIBUTE, '')
      return `<path${geometry} ${paint}${selfClosing}>`
    }),
  )
}
