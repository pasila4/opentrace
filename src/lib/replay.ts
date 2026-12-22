/**
 * Replaying palette edits on a retraced SVG.
 *
 * A retrace rarely returns exactly the colours of the trace before it: a slider moves and the red
 * the user recoloured comes back a few steps lighter. Each edit is therefore matched again by
 * colour: the colour it acted on is looked up in the new SVG as the nearest colour within a small
 * tolerance. An edit whose colour has no such match is dropped.
 */

import { applyEdit, extractPalette, type PaletteEdit } from '@/lib/palette'
import { normalizeHex } from '@/lib/svg'

/**
 * How far a colour may have moved between two traces and still be taken for the same colour:
 * the straight-line distance between the two colours in RGB, each channel 0–255.
 */
export const REPLAY_TOLERANCE = 24

export interface ReplayResult {
  /** The retraced SVG with every matching edit applied. */
  svg: string
  /** The edits that matched, in order, rewritten to name the colours of the retraced SVG. */
  edits: PaletteEdit[]
  /** How many edits matched and were applied again. */
  reapplied: number
  /** How many edits matched no colour and were left out. */
  dropped: number
}

function channels(hex: string): [number, number, number] {
  const value = Number.parseInt(normalizeHex(hex).slice(1), 16)
  return [(value >> 16) & 0xff, (value >> 8) & 0xff, value & 0xff]
}

function distance(a: string, b: string): number {
  const [r1, g1, b1] = channels(a)
  const [r2, g2, b2] = channels(b)
  return Math.hypot(r1 - r2, g1 - g2, b1 - b2)
}

/** The colour of `svg` nearest to `color` and within `tolerance` of it, or `null` when none is. */
function nearestColor(svg: string, color: string, tolerance: number): string | null {
  let nearest: string | null = null
  let nearestDistance = Number.POSITIVE_INFINITY
  for (const { hex } of extractPalette(svg)) {
    const d = distance(hex, color)
    if (d <= tolerance && d < nearestDistance) {
      nearest = hex
      nearestDistance = d
    }
  }
  return nearest
}

/** `edit` rewritten to name colours that are in `svg`, or `null` when a colour it needs is gone. */
function rebase(svg: string, edit: PaletteEdit, tolerance: number): PaletteEdit | null {
  switch (edit.kind) {
    case 'recolor': {
      const from = nearestColor(svg, edit.from, tolerance)
      return from === null ? null : { kind: 'recolor', from, to: normalizeHex(edit.to) }
    }
    case 'merge': {
      const from = nearestColor(svg, edit.from, tolerance)
      const into = nearestColor(svg, edit.into, tolerance)
      // Two colours that came back as one need no merge any more.
      return from === null || into === null || from === into ? null : { kind: 'merge', from, into }
    }
    case 'delete': {
      const color = nearestColor(svg, edit.color, tolerance)
      return color === null ? null : { kind: 'delete', color }
    }
  }
}

/** The colours an edit acts on, which must be in the SVG for the edit to apply. */
function sources(edit: PaletteEdit): string[] {
  switch (edit.kind) {
    case 'recolor':
      return [edit.from]
    case 'merge':
      return [edit.from, edit.into]
    case 'delete':
      return [edit.color]
  }
}

/**
 * Applies `edits` in order to `svg`, a new trace of the image they were made on. Each edit is
 * matched against the SVG as the edits before it left it, so an edit that acts on the result of
 * an earlier one still finds its colour.
 *
 * When a recolour is dropped, the colour it would have made never appears. Later edits on that
 * colour are dropped with it instead of being matched to some other colour that happens to be
 * close.
 */
export function replayEdits(
  svg: string,
  edits: readonly PaletteEdit[],
  tolerance: number = REPLAY_TOLERANCE,
): ReplayResult {
  const kept: PaletteEdit[] = []
  const neverMade = new Set<string>()
  let current = svg
  for (const edit of edits) {
    const present = new Set(extractPalette(current).map((color) => color.hex))
    const orphaned = sources(edit)
      .map(normalizeHex)
      .some((color) => neverMade.has(color) && !present.has(color))
    const matched = orphaned ? null : rebase(current, edit, tolerance)
    if (matched === null) {
      if (edit.kind === 'recolor') neverMade.add(normalizeHex(edit.to))
      continue
    }
    kept.push(matched)
    current = applyEdit(current, matched)
  }
  return { svg: current, edits: kept, reapplied: kept.length, dropped: edits.length - kept.length }
}

/** The note shown after a retrace, e.g. `After the retrace: 3 edits reapplied, 1 dropped.` */
export function replayNoteText({ reapplied, dropped }: { reapplied: number; dropped: number }): string {
  return `After the retrace: ${reapplied} ${reapplied === 1 ? 'edit' : 'edits'} reapplied, ${dropped} dropped.`
}
