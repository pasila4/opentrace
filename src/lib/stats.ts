/**
 * Output stats computed from SVG text, so they describe whatever SVG is current: the backend's
 * trace or the same text after palette edits. Pure string work; never touches the DOM.
 */

export interface SvgStats {
  /** Size of the SVG as a UTF-8 file, in bytes. */
  bytes: number
  paths: number
  /** Number of unique fill colours on the paths. */
  colors: number
}

const PATH_TAG = /<path\b[^>]*>/g
const FILL_ATTRIBUTE = /\sfill\s*=\s*(?:"([^"]*)"|'([^']*)')/

/** Size, path count and unique fill colours of `svg`. */
export function svgStats(svg: string): SvgStats {
  const tags = svg.match(PATH_TAG) ?? []
  const colors = new Set<string>()
  for (const tag of tags) {
    const fill = FILL_ATTRIBUTE.exec(tag)
    const value = (fill?.[1] ?? fill?.[2] ?? '').trim().toLowerCase()
    if (value !== '' && value !== 'none') colors.add(value)
  }
  return { bytes: new TextEncoder().encode(svg).length, paths: tags.length, colors: colors.size }
}

/** A byte count as kilobytes, e.g. `12.4 KB`. Below 1 KB it keeps two decimals. */
export function formatKb(bytes: number): string {
  const kb = bytes / 1024
  return `${kb.toFixed(kb < 1 ? 2 : 1)} KB`
}
