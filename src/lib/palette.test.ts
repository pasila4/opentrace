import { describe, expect, it } from 'vitest'

import { applyEdit, applyEdits, extractPalette, type PaletteEdit } from '@/lib/palette'

const HEAD = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 128 96" width="128" height="96">'

/** Builds an SVG the way the backend writes it: one path per line, uppercase hex fill. */
function svgOf(...fills: string[]): string {
  const paths = fills.map((fill, index) => `<path d="M${index},0L${index + 1},1Z" fill="${fill}"/>`)
  return [HEAD, ...paths, '</svg>', ''].join('\n')
}

describe('extractPalette', () => {
  it('lists each unique colour once with the number of paths that use it', () => {
    const svg = svgOf('#DC2828', '#FFFFFF', '#DC2828', '#102030', '#DC2828', '#FFFFFF')

    expect(extractPalette(svg)).toEqual([
      { hex: '#DC2828', paths: 3 },
      { hex: '#FFFFFF', paths: 2 },
      { hex: '#102030', paths: 1 },
    ])
  })

  it('puts the most used colour first and keeps document order between ties', () => {
    const svg = svgOf('#000001', '#000002', '#000003', '#000003')

    expect(extractPalette(svg).map((color) => color.hex)).toEqual(['#000003', '#000001', '#000002'])
  })

  it('treats differently cased hex codes as one colour', () => {
    expect(extractPalette(svgOf('#abcdef', '#ABCDEF'))).toEqual([{ hex: '#ABCDEF', paths: 2 }])
  })

  it('returns no colours for an SVG without paths', () => {
    expect(extractPalette(svgOf())).toEqual([])
  })
})

describe('recolour', () => {
  it('changes every path of the source colour and leaves the others alone', () => {
    const svg = svgOf('#DC2828', '#FFFFFF', '#DC2828', '#102030')

    const edited = applyEdit(svg, { kind: 'recolor', from: '#DC2828', to: '#00AA55' })

    expect(edited).toBe(svgOf('#00AA55', '#FFFFFF', '#00AA55', '#102030'))
  })

  it('accepts the lowercase hex a colour input reports and writes uppercase', () => {
    const edited = applyEdit(svgOf('#DC2828'), { kind: 'recolor', from: '#dc2828', to: '#00aa55' })

    expect(edited).toBe(svgOf('#00AA55'))
  })

  it('does not touch path data that happens to contain the hex code', () => {
    const svg = `${HEAD}\n<path id="#DC2828" d="M0,0Z" fill="#DC2828"/>\n</svg>\n`

    const edited = applyEdit(svg, { kind: 'recolor', from: '#DC2828', to: '#000000' })

    expect(edited).toBe(`${HEAD}\n<path id="#DC2828" d="M0,0Z" fill="#000000"/>\n</svg>\n`)
  })

  it('leaves the SVG unchanged when no path has the source colour', () => {
    const svg = svgOf('#DC2828', '#FFFFFF')

    expect(applyEdit(svg, { kind: 'recolor', from: '#123456', to: '#000000' })).toBe(svg)
  })
})

describe('merge', () => {
  it('leaves one colour where there were two, holding the paths of both', () => {
    const svg = svgOf('#DC2828', '#DD2A2A', '#FFFFFF', '#DD2A2A')

    const edited = applyEdit(svg, { kind: 'merge', from: '#DD2A2A', into: '#DC2828' })

    expect(extractPalette(edited)).toEqual([
      { hex: '#DC2828', paths: 3 },
      { hex: '#FFFFFF', paths: 1 },
    ])
    expect(edited).toBe(svgOf('#DC2828', '#DC2828', '#FFFFFF', '#DC2828'))
  })
})

describe('delete', () => {
  it('removes exactly the paths of that colour, lines included', () => {
    const svg = svgOf('#FFFFFF', '#DC2828', '#FFFFFF', '#102030')

    const edited = applyEdit(svg, { kind: 'delete', color: '#FFFFFF' })

    expect(edited).toBe(
      [HEAD, '<path d="M1,0L2,1Z" fill="#DC2828"/>', '<path d="M3,0L4,1Z" fill="#102030"/>', '</svg>', ''].join('\n'),
    )
  })

  it('can remove the last colour, leaving an empty drawing', () => {
    expect(applyEdit(svgOf('#FFFFFF'), { kind: 'delete', color: '#FFFFFF' })).toBe(svgOf())
  })
})

describe('applyEdits', () => {
  it('applies the edits in order, each one seeing the result of the one before', () => {
    const svg = svgOf('#DC2828', '#FFFFFF', '#102030', '#DC2828')
    const edits: PaletteEdit[] = [
      { kind: 'recolor', from: '#DC2828', to: '#00AA55' },
      { kind: 'merge', from: '#102030', into: '#00AA55' },
      { kind: 'delete', color: '#FFFFFF' },
      { kind: 'recolor', from: '#00AA55', to: '#0000FF' },
    ]

    expect(extractPalette(applyEdits(svg, edits))).toEqual([{ hex: '#0000FF', paths: 3 }])
  })

  it('returns the SVG as it is when there are no edits', () => {
    const svg = svgOf('#DC2828')

    expect(applyEdits(svg, [])).toBe(svg)
  })
})
