/**
 * The ordered list of palette edits the user has made, as plain data.
 *
 * A colour picker reports many colours while the user drags through it. Recording each one as its
 * own recolour would chain them, and a colour the picker only passed over would swallow the paths
 * of any colour that already had that value. So the recolour in progress is held apart as a
 * draft, always measured from the colour the swatch had when picking began, and joins the list
 * only when it is committed.
 */

import { normalizeHex, type PaletteEdit } from '@/lib/palette'

export type RecolorEdit = Extract<PaletteEdit, { kind: 'recolor' }>

export interface PaletteEditState {
  /** Finished edits, oldest first. */
  readonly edits: readonly PaletteEdit[]
  /** The recolour being picked right now, shown but not yet part of `edits`. */
  readonly draft: RecolorEdit | null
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

export const NO_EDITS: PaletteEditState = { edits: [], draft: null }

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
      return { edits, draft: from === to ? null : { kind: 'recolor', from, to } }
    }
    case 'commit':
      return state.draft === null ? state : { edits: allEdits(state), draft: null }
    case 'apply':
      return { edits: [...allEdits(state), action.edit], draft: null }
    case 'clear':
      return NO_EDITS
  }
}
