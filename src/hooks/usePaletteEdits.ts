import { useCallback, useEffect, useMemo, useReducer } from 'react'

import { applyEdit, applyEdits, extractPalette, type PaletteColor, type PaletteEdit } from '@/lib/palette'
import { allEdits, NO_EDITS, reducePaletteEdits, type RecolorEdit, type ReplayNote } from '@/lib/paletteEdits'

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

/**
 * Holds the user's palette edits and applies them to the traced SVG. The traced SVG is never
 * changed: the edited SVG is always derived from it and the edit list.
 *
 * `imageId` names the image `tracedSvg` was traced from. A new SVG for the same image is a
 * retrace, and the edits are replayed on it; an SVG for another image starts with no edits.
 */
export function usePaletteEdits(tracedSvg: string | null, imageId: number | null): PaletteEdits {
  const [stored, dispatch] = useReducer(reducePaletteEdits, NO_EDITS)

  // The stored list catches up with a new trace in the effect below. Until it has, the same step
  // is worked out here, so no render ever shows a new trace with the old list.
  const state = useMemo(
    () =>
      tracedSvg === null || imageId === null
        ? stored
        : reducePaletteEdits(stored, { type: 'traced', imageId, svg: tracedSvg }),
    [stored, tracedSvg, imageId],
  )
  useEffect(() => {
    if (tracedSvg !== null && imageId !== null) dispatch({ type: 'traced', imageId, svg: tracedSvg })
  }, [tracedSvg, imageId])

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
