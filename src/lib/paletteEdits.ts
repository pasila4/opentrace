/**
 * The ordered list of palette edits the user has made, as plain data.
 *
 * A colour picker reports many colours while the user drags through it. Recording each one as its
 * own recolour would chain them, and a colour the picker only passed over would swallow the paths
 * of any colour that already had that value. So the recolour in progress is held apart as a
 * draft, always measured from the colour the swatch had when picking began, and joins the list
 * only when it is committed.
 *
 * The list belongs to one image. Each trace of that image is reported with `traced`: a retrace
 * replays the list on the new SVG (see `replayEdits`), and the trace of another image empties it.
 * A trace is told from the one before it by its number, never by its SVG text: a retrace of a
 * clean logo often returns the very same SVG, and is a retrace all the same.
 */

import type { PaletteEdit } from '@/lib/palette'
import { replayEdits } from '@/lib/replay'
import { normalizeHex } from '@/lib/svg'

export type RecolorEdit = Extract<PaletteEdit, { kind: 'recolor' }>

/** What became of the edit list at the last retrace. */
export interface ReplayNote {
  reapplied: number
  dropped: number
}

export interface PaletteEditState {
  /** Finished edits, oldest first. */
  readonly edits: readonly PaletteEdit[]
  /** The recolour being picked right now, shown but not yet part of `edits`. */
  readonly draft: RecolorEdit | null
  /** The trace the edits apply to: which image, and which of its traces. `null` before any trace. */
  readonly basis: { readonly imageId: number; readonly traceId: number } | null
  /** The outcome of the last retrace that had edits to replay; `null` when there was none. */
  readonly lastReplay: ReplayNote | null
}

export type PaletteEditAction =
  /** The picker opened on colour `from` currently shows `to`. */
  | { type: 'preview'; from: string; to: string }
  /** Picking is over: the draft becomes a finished edit. */
  | { type: 'commit' }
  /** A finished edit; a draft in progress is committed before it. */
  | { type: 'apply'; edit: PaletteEdit }
  /** Forget every edit. */
  | { type: 'clear' }
  /**
   * Trace number `traceId` returned `svg` for image `imageId`: a first trace of that image or a
   * retrace. Every trace has its own number.
   */
  | { type: 'traced'; imageId: number; traceId: number; svg: string }

export const NO_EDITS: PaletteEditState = { edits: [], draft: null, basis: null, lastReplay: null }

/** Every edit to show and export, oldest first: the finished ones, then the draft. */
export function allEdits(state: PaletteEditState): readonly PaletteEdit[] {
  return state.draft === null ? state.edits : [...state.edits, state.draft]
}

export function reducePaletteEdits(state: PaletteEditState, action: PaletteEditAction): PaletteEditState {
  switch (action.type) {
    case 'preview': {
      const from = normalizeHex(action.from)
      const to = normalizeHex(action.to)
      const samePick = state.draft !== null && state.draft.from === from
      const edits = samePick ? state.edits : allEdits(state)
      return { ...state, edits, draft: from === to ? null : { kind: 'recolor', from, to } }
    }
    case 'commit':
      return state.draft === null ? state : { ...state, edits: allEdits(state), draft: null }
    case 'apply':
      return { ...state, edits: [...allEdits(state), action.edit], draft: null }
    case 'clear':
      return { ...NO_EDITS, basis: state.basis }
    case 'traced': {
      const basis = { imageId: action.imageId, traceId: action.traceId }
      if (state.basis === null || state.basis.imageId !== action.imageId) return { ...NO_EDITS, basis }
      if (state.basis.traceId === action.traceId) return state
      const pending = allEdits(state)
      if (pending.length === 0) return { ...NO_EDITS, basis }
      const { edits, reapplied, dropped } = replayEdits(action.svg, pending)
      return { edits, draft: null, basis, lastReplay: { reapplied, dropped } }
    }
  }
}
