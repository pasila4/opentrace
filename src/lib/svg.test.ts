import { describe, expect, it } from 'vitest'

import { svgDataUrl } from '@/lib/svg'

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
