/**
 * Output stats computed from SVG text, so they describe whatever SVG is current: the backend's
 * trace or the same text after palette edits. Pure string work; never touches the DOM.
 */

import { pathFills } from '@/lib/svg'

export interface SvgStats {
  /** Size of the SVG as a UTF-8 file, in bytes. */
  bytes: number
  paths: number
  /** Number of unique fill colours on the paths. */
  colors: number
}

/** Size, path count and unique fill colours of `svg`. */
export function svgStats(svg: string): SvgStats {
  const fills = pathFills(svg)
  const colors = new Set(fills.filter((fill) => fill !== null))
  return { bytes: new TextEncoder().encode(svg).length, paths: fills.length, colors: colors.size }
}
