import { describe, expect, it } from 'vitest'

import { canvaCheck } from '@/lib/canva'
import { extractPalette } from '@/lib/palette'
import { svgStats } from '@/lib/stats'
import { fillBox, mapPaths, pathFills, svgDataUrl } from '@/lib/svg'

const SVG = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 128 96" width="128" height="96">
<path d="M38.5,18.75c-2.6-.02-4.24,.13-6.63,1.21Z" fill="#DC2828"/>
</svg>
`

describe('svgDataUrl', () => {
  it('round-trips the SVG text through an image data URL', () => {
    const url = svgDataUrl(SVG)

    const prefix = 'data:image/svg+xml;charset=utf-8,'
    expect(url.startsWith(prefix)).toBe(true)
    expect(decodeURIComponent(url.slice(prefix.length))).toBe(SVG)
  })

  it('escapes the characters that would end or split a URL', () => {
    const payload = svgDataUrl(SVG).slice('data:image/svg+xml;charset=utf-8,'.length)

    expect(payload).not.toMatch(/[#"<> \n]/)
  })
})

describe('fillBox', () => {
  it('makes the screen copy fill its box, and leaves the paths and the size alone', () => {
    const copy = fillBox(SVG)

    expect(copy).toBe(SVG.replace('<svg ', '<svg preserveAspectRatio="none" '))
  })

  it('leaves an SVG that already says how it fits its box as it is', () => {
    const svg = '<svg preserveAspectRatio="xMinYMin" viewBox="0 0 2 2"></svg>'

    expect(fillBox(svg)).toBe(svg)
  })
})

describe('pathFills', () => {
  it('lists the fill of every path in document order, in uppercase', () => {
    const svg = '<svg><path d="M0,0Z" fill="#dc2828"/>\n<path d="M1,0Z" fill="#FFFFFF"/>\n<path d="M2,0Z" fill="#DC2828"/></svg>'

    expect(pathFills(svg)).toEqual(['#DC2828', '#FFFFFF', '#DC2828'])
  })

  it('reports a path without a six-digit hex fill as having no colour', () => {
    const svg = '<svg><path d="M0,0Z" fill="none"/><path d="M1,0Z"/><path d="M2,0Z" fill="red"/></svg>'

    expect(pathFills(svg)).toEqual([null, null, null])
  })
})

describe('mapPaths', () => {
  it('rewrites each path, line break included, and leaves the rest of the SVG alone', () => {
    const rewritten = mapPaths(SVG, (path) => (path.fill === '#DC2828' ? '' : path.element))

    expect(rewritten).toBe('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 128 96" width="128" height="96">\n</svg>\n')
  })
})

describe('the colours of an SVG', () => {
  // Every reading of the colours goes through the same parser, so the palette inspector, the
  // export bar and the Canva check can never count differently, whatever the SVG looks like.
  it.each([
    ['the app’s own output', SVG],
    ['mixed letter case', '<svg><path d="M0,0Z" fill="#dc2828"/><path d="M1,0Z" fill="#DC2828"/></svg>'],
    ['single quotes and named colours', `<svg><path d="M0,0Z" fill='#DC2828'/><path d="M1,0Z" fill="red"/><path d="M2,0Z" fill="#000000"/></svg>`],
    ['unfilled paths', '<svg><path d="M0,0Z" fill="none"/><path d="M1,0Z" fill = "#000000"/></svg>'],
  ])('are counted alike by the palette, the stats and the Canva check for %s', (_name, svg) => {
    const palette = extractPalette(svg)
    const stats = svgStats(svg)

    expect(stats.colors).toBe(palette.length)
    expect(stats.paths).toBe(pathFills(svg).length)
    expect(canvaCheck(stats).label).toBe(`Canva-friendly: ${palette.length}/5 colours`)
  })
})
