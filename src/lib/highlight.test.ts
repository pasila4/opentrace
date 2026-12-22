import { describe, expect, it } from 'vitest'

import { highlightSvg, type SvgToken } from '@/lib/highlight'

const SVG = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 128 96" width="128" height="96">
<path d="M0,0H128V96H0Z" fill="#DC2828"/>
</svg>
`

function ofKind(tokens: SvgToken[], kind: SvgToken['kind']): string[] {
  return tokens.filter((token) => token.kind === kind).map((token) => token.text)
}

describe('highlightSvg', () => {
  it('loses nothing: the token texts join back into the exact SVG', () => {
    expect(
      highlightSvg(SVG)
        .map((token) => token.text)
        .join(''),
    ).toBe(SVG)
  })

  it('marks element names, including the closing tag', () => {
    expect(ofKind(highlightSvg(SVG), 'tag')).toEqual(['svg', 'path', 'svg'])
  })

  it('marks attribute names', () => {
    expect(ofKind(highlightSvg(SVG), 'attribute')).toEqual(['xmlns', 'viewBox', 'width', 'height', 'd', 'fill'])
  })

  it('marks attribute values with their quotes, and hex colours as their own kind', () => {
    const tokens = highlightSvg(SVG)

    expect(ofKind(tokens, 'value')).toEqual([
      '"http://www.w3.org/2000/svg"',
      '"0 0 128 96"',
      '"128"',
      '"96"',
      '"M0,0H128V96H0Z"',
    ])
    expect(ofKind(tokens, 'color')).toEqual(['"#DC2828"'])
  })

  it('marks angle brackets and equals signs as punctuation', () => {
    const tokens = highlightSvg('<path d="M0,0Z"/>')

    expect(tokens).toEqual([
      { kind: 'punctuation', text: '<' },
      { kind: 'tag', text: 'path' },
      { kind: 'text', text: ' ' },
      { kind: 'attribute', text: 'd' },
      { kind: 'punctuation', text: '=' },
      { kind: 'value', text: '"M0,0Z"' },
      { kind: 'punctuation', text: '/>' },
    ])
  })

  it('marks comments and the XML declaration as a whole', () => {
    const source = '<?xml version="1.0"?><!-- made by OpenTrace --><svg/>'

    const tokens = highlightSvg(source)

    expect(ofKind(tokens, 'comment')).toEqual(['<?xml version="1.0"?>', '<!-- made by OpenTrace -->'])
    expect(ofKind(tokens, 'tag')).toEqual(['svg'])
  })

  it('accepts single-quoted values and namespaced names', () => {
    const tokens = highlightSvg("<svg xmlns:xlink='http://www.w3.org/1999/xlink'/>")

    expect(ofKind(tokens, 'attribute')).toEqual(['xmlns:xlink'])
    expect(ofKind(tokens, 'value')).toEqual(["'http://www.w3.org/1999/xlink'"])
  })

  it('still returns every character of text that is not well-formed SVG', () => {
    for (const source of ['', 'plain words', '<path d="M0,0', '<<>> = "', '<!-- never closed']) {
      expect(
        highlightSvg(source)
          .map((token) => token.text)
          .join(''),
      ).toBe(source)
    }
  })
})
