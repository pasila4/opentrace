import { describe, expect, it } from 'vitest'

import { formatKb, svgStats } from '@/lib/stats'

const THREE_PATHS = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 128 96" width="128" height="96">
<path d="M0,0H128V96H0Z" fill="#FFFFFF"/>
<path d="M20,20H60V60H20Z" fill="#DC2828"/>
<path d="M70,20H110V60H70Z" fill="#DC2828"/>
</svg>
`

describe('svgStats', () => {
  it('counts the paths and the unique fill colours of the SVG text', () => {
    const stats = svgStats(THREE_PATHS)

    expect(stats.paths).toBe(3)
    expect(stats.colors).toBe(2)
  })

  it('reports the size the SVG has as a UTF-8 file', () => {
    expect(svgStats('<svg/>').bytes).toBe(6)
    // "é" is one character but two bytes on disk.
    expect(svgStats('<svg id="é"/>').bytes).toBe(14)
  })

  it('follows a palette edit that merges two colours into one', () => {
    const edited = THREE_PATHS.replaceAll('#DC2828', '#FFFFFF')

    expect(svgStats(edited)).toEqual({ bytes: svgStats(THREE_PATHS).bytes, paths: 3, colors: 1 })
  })

  it('follows a palette edit that deletes a colour and its paths', () => {
    const edited = THREE_PATHS.split('\n')
      .filter((line) => !line.includes('#DC2828'))
      .join('\n')

    const stats = svgStats(edited)

    expect(stats.paths).toBe(1)
    expect(stats.colors).toBe(1)
    expect(stats.bytes).toBeLessThan(svgStats(THREE_PATHS).bytes)
  })

  it('treats the same colour in different letter case as one colour', () => {
    const svg = '<svg><path d="M0,0H1V1Z" fill="#dc2828"/><path d="M2,2H3V3Z" fill="#DC2828"/></svg>'

    expect(svgStats(svg).colors).toBe(1)
  })

  it('does not count an unfilled outline path as a colour', () => {
    const svg = '<svg><path d="M0,0H1V1Z" fill="none"/><path d="M2,2H3V3Z" fill="#000000"/></svg>'

    expect(svgStats(svg)).toMatchObject({ paths: 2, colors: 1 })
  })

  it('reports zero paths and colours for an SVG with nothing in it', () => {
    expect(svgStats('<svg xmlns="http://www.w3.org/2000/svg"/>')).toMatchObject({ paths: 0, colors: 0 })
  })
})

describe('formatKb', () => {
  it('shows bytes as kilobytes with one decimal', () => {
    expect(formatKb(1024)).toBe('1.0 KB')
    expect(formatKb(1536)).toBe('1.5 KB')
    expect(formatKb(250_880)).toBe('245.0 KB')
  })

  it('shows two decimals below one kilobyte so a tiny file never reads as zero', () => {
    expect(formatKb(512)).toBe('0.50 KB')
    expect(formatKb(101)).toBe('0.10 KB')
  })
})
