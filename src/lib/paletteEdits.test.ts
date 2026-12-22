import { describe, expect, it } from 'vitest'

import { applyEdits, extractPalette } from '@/lib/palette'
import { allEdits, NO_EDITS, reducePaletteEdits, type PaletteEditAction } from '@/lib/paletteEdits'

const SVG = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 8 8" width="8" height="8">
<path d="M0,0Z" fill="#DC2828"/>
<path d="M1,0Z" fill="#DC2828"/>
<path d="M2,0Z" fill="#FFFFFF"/>
<path d="M3,0Z" fill="#102030"/>
</svg>
`

function run(...actions: PaletteEditAction[]) {
  return actions.reduce(reducePaletteEdits, NO_EDITS)
}

function paletteAfter(...actions: PaletteEditAction[]) {
  return extractPalette(applyEdits(SVG, allEdits(run(...actions))))
}

describe('palette edit list', () => {
  it('starts with no edits', () => {
    expect(allEdits(NO_EDITS)).toEqual([])
  })

  it('keeps applied edits in the order they were made', () => {
    const state = run(
      { type: 'apply', edit: { kind: 'delete', color: '#FFFFFF' } },
      { type: 'apply', edit: { kind: 'merge', from: '#102030', into: '#DC2828' } },
    )

    expect(allEdits(state)).toEqual([
      { kind: 'delete', color: '#FFFFFF' },
      { kind: 'merge', from: '#102030', into: '#DC2828' },
    ])
  })

  it('shows a recolour while the colour is still being picked', () => {
    expect(paletteAfter({ type: 'preview', from: '#102030', to: '#00AA55' })).toEqual([
      { hex: '#DC2828', paths: 2 },
      { hex: '#FFFFFF', paths: 1 },
      { hex: '#00AA55', paths: 1 },
    ])
  })

  it('records one recolour for a whole drag through the colour picker', () => {
    const state = run(
      { type: 'preview', from: '#102030', to: '#111111' },
      { type: 'preview', from: '#102030', to: '#222222' },
      { type: 'preview', from: '#102030', to: '#00AA55' },
      { type: 'commit' },
    )

    expect(allEdits(state)).toEqual([{ kind: 'recolor', from: '#102030', to: '#00AA55' }])
  })

  it('does not merge with a colour the picker only passed over', () => {
    const palette = paletteAfter(
      { type: 'preview', from: '#102030', to: '#FFFFFF' },
      { type: 'preview', from: '#102030', to: '#00AA55' },
      { type: 'commit' },
    )

    expect(palette).toEqual([
      { hex: '#DC2828', paths: 2 },
      { hex: '#FFFFFF', paths: 1 },
      { hex: '#00AA55', paths: 1 },
    ])
  })

  it('records nothing when the picker returns to the original colour', () => {
    const state = run(
      { type: 'preview', from: '#102030', to: '#00AA55' },
      { type: 'preview', from: '#102030', to: '#102030' },
      { type: 'commit' },
    )

    expect(allEdits(state)).toEqual([])
  })

  it('keeps an uncommitted recolour when another edit follows it', () => {
    const state = run(
      { type: 'preview', from: '#102030', to: '#00AA55' },
      { type: 'apply', edit: { kind: 'delete', color: '#FFFFFF' } },
    )

    expect(allEdits(state)).toEqual([
      { kind: 'recolor', from: '#102030', to: '#00AA55' },
      { kind: 'delete', color: '#FFFFFF' },
    ])
  })

  it('keeps an uncommitted recolour when another colour starts being picked', () => {
    const state = run(
      { type: 'preview', from: '#102030', to: '#00AA55' },
      { type: 'preview', from: '#FFFFFF', to: '#EEEEEE' },
    )

    expect(allEdits(state)).toEqual([
      { kind: 'recolor', from: '#102030', to: '#00AA55' },
      { kind: 'recolor', from: '#FFFFFF', to: '#EEEEEE' },
    ])
  })

  it('treats hex codes that differ only in case as the same colour', () => {
    const state = run({ type: 'preview', from: '#102030', to: '#abcdef' }, { type: 'preview', from: '#102030', to: '#102030' })

    expect(allEdits(state)).toEqual([])
  })

  it('forgets every edit, picked or applied, when cleared', () => {
    const state = run(
      { type: 'apply', edit: { kind: 'delete', color: '#FFFFFF' } },
      { type: 'preview', from: '#102030', to: '#00AA55' },
      { type: 'clear' },
    )

    expect(allEdits(state)).toEqual([])
  })
})

/** `SVG` traced again: every colour a few steps off, and the navy gone. */
const RETRACED = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 8 8" width="8" height="8">
<path d="M0,0Z" fill="#DA2A26"/>
<path d="M1,0Z" fill="#DA2A26"/>
<path d="M2,0Z" fill="#FDFEFF"/>
</svg>
`

describe('palette edits across traces', () => {
  const firstTrace: PaletteEditAction = { type: 'traced', imageId: 1, traceId: 1, svg: SVG }
  const retrace: PaletteEditAction = { type: 'traced', imageId: 1, traceId: 2, svg: RETRACED }
  const recolorRed: PaletteEditAction = { type: 'apply', edit: { kind: 'recolor', from: '#DC2828', to: '#00AA55' } }
  const deleteNavy: PaletteEditAction = { type: 'apply', edit: { kind: 'delete', color: '#102030' } }

  it('replays the edits on a retrace of the same image and notes how many were reapplied and dropped', () => {
    const state = run(firstTrace, recolorRed, deleteNavy, retrace)

    expect(extractPalette(applyEdits(RETRACED, allEdits(state))).map((color) => color.hex)).toEqual([
      '#00AA55',
      '#FDFEFF',
    ])
    expect(state.edits).toHaveLength(1)
    expect(state.lastReplay).toEqual({ reapplied: 1, dropped: 1 })
  })

  it('has no replay note before any retrace, or when a retrace had no edits to replay', () => {
    expect(run(firstTrace, recolorRed).lastReplay).toBeNull()
    expect(run(firstTrace, retrace).lastReplay).toBeNull()
  })

  it('keeps a recolour that was still being picked when the retrace arrived', () => {
    const state = run(
      firstTrace,
      { type: 'preview', from: '#DC2828', to: '#00AA55' },
      retrace,
    )

    expect(state.draft).toBeNull()
    expect(state.edits).toEqual([{ kind: 'recolor', from: '#DA2A26', to: '#00AA55' }])
  })

  it('replays and notes the edits when a retrace returns the very same SVG', () => {
    const state = run(firstTrace, recolorRed, deleteNavy, { type: 'traced', imageId: 1, traceId: 2, svg: SVG })

    expect(allEdits(state)).toEqual([
      { kind: 'recolor', from: '#DC2828', to: '#00AA55' },
      { kind: 'delete', color: '#102030' },
    ])
    expect(state.lastReplay).toEqual({ reapplied: 2, dropped: 0 })
  })

  it('changes nothing when the same trace is reported again', () => {
    const state = run(firstTrace, recolorRed)

    expect(reducePaletteEdits(state, firstTrace)).toBe(state)
  })

  it('forgets the edits and the replay note when another image is traced', () => {
    const state = run(firstTrace, recolorRed, deleteNavy, retrace, {
      type: 'traced',
      imageId: 2,
      traceId: 3,
      svg: RETRACED,
    })

    expect(allEdits(state)).toEqual([])
    expect(state.lastReplay).toBeNull()
  })

  it('clears the edit list and the replay note on clear, and still replays edits made afterwards', () => {
    const cleared = run(firstTrace, recolorRed, deleteNavy, retrace, {
      type: 'clear',
    })
    expect(allEdits(cleared)).toEqual([])
    expect(cleared.lastReplay).toBeNull()

    const state = [
      { type: 'apply', edit: { kind: 'delete', color: '#FDFEFF' } } as const,
      { type: 'traced', imageId: 1, traceId: 3, svg: SVG } as const,
    ].reduce<ReturnType<typeof run>>(reducePaletteEdits, cleared)
    expect(state.edits).toEqual([{ kind: 'delete', color: '#FFFFFF' }])
    expect(state.lastReplay).toEqual({ reapplied: 1, dropped: 0 })
  })
})
