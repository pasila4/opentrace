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
