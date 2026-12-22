import { useCallback, useEffect, useMemo, useReducer } from 'react'

import { applyEdit, applyEdits, extractPalette, type PaletteColor, type PaletteEdit } from '@/lib/palette'
import {
  allEdits,
  NO_EDITS,
  reducePaletteEdits,
  type PaletteEditAction,
  type PaletteEditState,
  type RecolorEdit,
  type ReplayNote,
} from '@/lib/paletteEdits'

export interface PaletteEdits {
  /** The traced SVG with every edit applied, draft included: what to show and export. */
  editedSvg: string | null
  /** Colours of the SVG with the finished edits applied; the draft is not applied here. */
  palette: PaletteColor[]
  /** The recolour being picked right now, if any. */
  draft: RecolorEdit | null
  /** Every edit behind `editedSvg`, oldest first. */
  edits: readonly PaletteEdit[]
  /** How many edits the last retrace reapplied and dropped; `null` when it had none to replay. */
  lastReplay: ReplayNote | null
  /** Show colour `from` as `to` while the user is still picking. */
  previewRecolor: (from: string, to: string) => void
  /** Picking is over: keep the previewed recolour. */
  commitRecolor: () => void
  /** Record a finished edit. */
  applyEdit: (edit: PaletteEdit) => void
  /** Forget every edit and show the traced SVG again. */
  clearEdits: () => void
}

/** The edit list's own actions, plus storing a state that was already worked out during render. */
type StoredAction = PaletteEditAction | { type: 'store'; state: PaletteEditState }

function reduce(state: PaletteEditState, action: StoredAction): PaletteEditState {
  return action.type === 'store' ? action.state : reducePaletteEdits(state, action)
}

/**
 * Holds the user's palette edits and applies them to the traced SVG. The traced SVG is never
 * changed: the edited SVG is always derived from it and the edit list.
 *
 * `imageId` names the image `tracedSvg` was traced from and `traceId` the trace that returned it.
 * Another trace of the same image is a retrace, and the edits are replayed on it, whether or not
 * its SVG differs; a trace of another image starts with no edits.
 */
export function usePaletteEdits(
  tracedSvg: string | null,
  imageId: number | null,
  traceId: number | null,
): PaletteEdits {
  const [stored, dispatch] = useReducer(reduce, NO_EDITS)

  // A new trace is taken into the list here, during render, so no render ever shows a new trace
  // with the old list. The effect below then stores that very result: the replay runs once.
  const state = useMemo(
    () =>
      tracedSvg === null || imageId === null || traceId === null
        ? stored
        : reducePaletteEdits(stored, { type: 'traced', imageId, traceId, svg: tracedSvg }),
    [stored, tracedSvg, imageId, traceId],
  )
  useEffect(() => {
    if (state !== stored) dispatch({ type: 'store', state })
  }, [state, stored])

  const committedSvg = useMemo(
    () => (tracedSvg === null ? null : applyEdits(tracedSvg, state.edits)),
    [tracedSvg, state.edits],
  )
  const palette = useMemo(() => (committedSvg === null ? [] : extractPalette(committedSvg)), [committedSvg])
  const editedSvg = useMemo(
    () => (committedSvg === null || state.draft === null ? committedSvg : applyEdit(committedSvg, state.draft)),
    [committedSvg, state.draft],
  )
  const edits = useMemo(() => allEdits(state), [state])

  return {
    editedSvg,
    palette,
    draft: state.draft,
    edits,
    lastReplay: state.lastReplay,
    previewRecolor: useCallback((from: string, to: string) => dispatch({ type: 'preview', from, to }), []),
    commitRecolor: useCallback(() => dispatch({ type: 'commit' }), []),
    applyEdit: useCallback((edit: PaletteEdit) => dispatch({ type: 'apply', edit }), []),
    clearEdits: useCallback(() => dispatch({ type: 'clear' }), []),
  }
}
