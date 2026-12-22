import { describe, expect, it } from 'vitest'

import { extractPalette, type PaletteEdit } from '@/lib/palette'
import { replayEdits, replayNoteText } from '@/lib/replay'

/** A retrace of a red, white and navy logo: every colour came out a few steps off the first trace. */
const RETRACED = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 8 8" width="8" height="8">
<path d="M0,0Z" fill="#DA2A26"/>
<path d="M1,0Z" fill="#DA2A26"/>
<path d="M2,0Z" fill="#FDFEFF"/>
<path d="M3,0Z" fill="#122133"/>
</svg>
`

function fills(svg: string) {
  return extractPalette(svg).map((color) => color.hex)
}

describe('replaying palette edits on a retraced SVG', () => {
  it('recolours the nearest new colour when the source colour shifted slightly', () => {
    const edits: PaletteEdit[] = [{ kind: 'recolor', from: '#DC2828', to: '#00AA55' }]

    const replay = replayEdits(RETRACED, edits)

    expect(fills(replay.svg)).toEqual(['#00AA55', '#FDFEFF', '#122133'])
    expect(replay).toMatchObject({ reapplied: 1, dropped: 0 })
  })

  it('drops an edit whose colour is no longer in the SVG and counts it', () => {
    const edits: PaletteEdit[] = [
      { kind: 'recolor', from: '#DC2828', to: '#00AA55' },
      { kind: 'delete', color: '#F0C000' },
      { kind: 'delete', color: '#FFFFFF' },
    ]

    const replay = replayEdits(RETRACED, edits)

    expect(fills(replay.svg)).toEqual(['#00AA55', '#122133'])
    expect(replay).toMatchObject({ reapplied: 2, dropped: 1 })
  })

  it('returns the kept edits naming the colours of the retraced SVG', () => {
    const edits: PaletteEdit[] = [
      { kind: 'delete', color: '#F0C000' },
      { kind: 'merge', from: '#102030', into: '#DC2828' },
    ]

    const replay = replayEdits(RETRACED, edits)

    expect(replay.edits).toEqual([{ kind: 'merge', from: '#122133', into: '#DA2A26' }])
    expect(extractPalette(replay.svg)).toEqual([
      { hex: '#DA2A26', paths: 3 },
      { hex: '#FDFEFF', paths: 1 },
    ])
  })

  it('does not match a colour that moved further than the tolerance', () => {
    // #DA2A26 is 40 steps of red away: a different colour, not a shifted one.
    const replay = replayEdits(RETRACED, [{ kind: 'delete', color: '#B22A26' }])

    expect(fills(replay.svg)).toEqual(['#DA2A26', '#FDFEFF', '#122133'])
    expect(replay).toMatchObject({ reapplied: 0, dropped: 1 })
  })

  it('picks the nearest of two colours within the tolerance', () => {
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 8 8" width="8" height="8">
<path d="M0,0Z" fill="#E03030"/>
<path d="M1,0Z" fill="#DA2A26"/>
</svg>
`
    const replay = replayEdits(svg, [{ kind: 'recolor', from: '#DC2828', to: '#000000' }])

    expect(fills(replay.svg)).toEqual(['#E03030', '#000000'])
  })

  it('replays an edit made on the result of an earlier edit', () => {
    const edits: PaletteEdit[] = [
      { kind: 'recolor', from: '#DC2828', to: '#00AA55' },
      { kind: 'recolor', from: '#00AA55', to: '#0055AA' },
    ]

    const replay = replayEdits(RETRACED, edits)

    expect(fills(replay.svg)).toEqual(['#0055AA', '#FDFEFF', '#122133'])
    expect(replay).toMatchObject({ reapplied: 2, dropped: 0 })
  })

  it('drops an edit made on the result of a dropped edit, even when a real colour is close to it', () => {
    // The yellow is gone, so nothing was recoloured to #FAFAFA; the delete must not take the white instead.
    const edits: PaletteEdit[] = [
      { kind: 'recolor', from: '#F0C000', to: '#FAFAFA' },
      { kind: 'delete', color: '#FAFAFA' },
    ]

    expect(replayEdits(RETRACED, edits)).toMatchObject({ svg: RETRACED, reapplied: 0, dropped: 2 })
  })

  it('drops a merge when either of its colours is gone', () => {
    const edits: PaletteEdit[] = [
      { kind: 'merge', from: '#F0C000', into: '#DC2828' },
      { kind: 'merge', from: '#DC2828', into: '#F0C000' },
    ]

    expect(replayEdits(RETRACED, edits)).toMatchObject({ svg: RETRACED, reapplied: 0, dropped: 2 })
  })

  it('leaves the SVG alone when there are no edits', () => {
    expect(replayEdits(RETRACED, [])).toEqual({ svg: RETRACED, edits: [], reapplied: 0, dropped: 0 })
  })
})

describe('replay note', () => {
  it('says how many edits were reapplied and how many dropped', () => {
    expect(replayNoteText({ reapplied: 3, dropped: 1 })).toBe('After the retrace: 3 edits reapplied, 1 dropped.')
    expect(replayNoteText({ reapplied: 1, dropped: 0 })).toBe('After the retrace: 1 edit reapplied, 0 dropped.')
  })
})
