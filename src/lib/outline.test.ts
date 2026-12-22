import { describe, expect, it } from 'vitest'

import { outlineSvg } from '@/lib/outline'

const EXPORTABLE = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 128 96" width="128" height="96">
<path d="M38.5,18.75c-2.6-.02-4.24,.13-6.63,1.21Z" fill="#DC2828"/>
<path d="M70,40h40v40h-40Z" fill="#1E3CC8"/>
</svg>
`

describe('outlineSvg', () => {
  it('draws every path with no fill and a 1 px accent stroke', () => {
    expect(outlineSvg(EXPORTABLE)).toBe(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 128 96" width="128" height="96">
<path d="M38.5,18.75c-2.6-.02-4.24,.13-6.63,1.21Z" fill="none" stroke="#bbfe17" stroke-width="1" vector-effect="non-scaling-stroke"/>
<path d="M70,40h40v40h-40Z" fill="none" stroke="#bbfe17" stroke-width="1" vector-effect="non-scaling-stroke"/>
</svg>
`)
  })

  it('leaves the exportable SVG unchanged', () => {
    const exportable = EXPORTABLE.slice()

    outlineSvg(exportable)

    expect(exportable).toBe(EXPORTABLE)
    expect(exportable).not.toContain('stroke')
  })

  it('keeps the geometry and the canvas size of the exportable SVG', () => {
    const outlined = outlineSvg(EXPORTABLE)
    const geometry = (svg: string) => [...svg.matchAll(/ d="([^"]*)"/g)].map((match) => match[1])

    expect(geometry(outlined)).toEqual(geometry(EXPORTABLE))
    expect(outlined.split('\n')[0]).toBe(EXPORTABLE.split('\n')[0])
  })

  it('replaces paint a path already carries, whatever the attribute order', () => {
    const svg = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 4 4"><path fill="#FFFFFF" stroke="#000000" stroke-width="3" d="M0,0h4v4Z"/></svg>'

    expect(outlineSvg(svg)).toBe(
      '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 4 4"><path d="M0,0h4v4Z" fill="none" stroke="#bbfe17" stroke-width="1" vector-effect="non-scaling-stroke"/></svg>',
    )
  })
})
