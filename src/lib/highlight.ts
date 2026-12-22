/**
 * A small hand-written highlighter for SVG text. It splits the text into tokens whose texts join
 * back into the input exactly, so the view can colour each kind without changing a character.
 * It never throws: text that is not well-formed still comes back whole.
 */

export type SvgTokenKind =
  /** `<`, `</`, `>`, `/>` and `=`. */
  | 'punctuation'
  /** An element name. */
  | 'tag'
  /** An attribute name. */
  | 'attribute'
  /** A quoted attribute value, quotes included. */
  | 'value'
  /** A quoted attribute value that is a hex colour, quotes included. */
  | 'color'
  /** A comment, XML declaration, doctype or CDATA section. */
  | 'comment'
  /** Whitespace and anything else. */
  | 'text'

export interface SvgToken {
  kind: SvgTokenKind
  text: string
}

const HEX_COLOR = /^#(?:[0-9a-f]{3,4}|[0-9a-f]{6}|[0-9a-f]{8})$/i

/** Markup that is shown as one muted block, with the text that ends it. */
const BLOCKS: ReadonlyArray<readonly [start: string, end: string]> = [
  ['<!--', '-->'],
  ['<![CDATA[', ']]>'],
  ['<?', '?>'],
  ['<!', '>'],
]

/** Splits `source` into highlightable tokens. */
export function highlightSvg(source: string): SvgToken[] {
  const tokens: SvgToken[] = []
  const push = (kind: SvgTokenKind, text: string) => {
    if (text !== '') tokens.push({ kind, text })
  }
  /** The run matching the sticky `pattern` at `at`, or an empty string. */
  const run = (pattern: RegExp, at: number): string => {
    pattern.lastIndex = at
    return pattern.exec(source)?.[0] ?? ''
  }
  const name = /[^\s<>/="']+/y
  const space = /\s+/y

  let at = 0
  while (at < source.length) {
    const open = source.indexOf('<', at)
    if (open === -1) {
      push('text', source.slice(at))
      break
    }
    push('text', source.slice(at, open))
    at = open

    const block = BLOCKS.find(([start]) => source.startsWith(start, at))
    if (block !== undefined) {
      const close = source.indexOf(block[1], at + block[0].length)
      const end = close === -1 ? source.length : close + block[1].length
      push('comment', source.slice(at, end))
      at = end
      continue
    }

    const bracket = source.startsWith('</', at) ? '</' : '<'
    push('punctuation', bracket)
    at += bracket.length
    const tag = run(name, at)
    push('tag', tag)
    at += tag.length

    // Inside the tag: attributes until it closes, the text ends or another tag starts.
    while (at < source.length && source[at] !== '<') {
      if (source.startsWith('/>', at)) {
        push('punctuation', '/>')
        at += 2
        break
      }
      const char = source[at]
      if (char === '>') {
        push('punctuation', '>')
        at += 1
        break
      }
      if (char === '=') {
        push('punctuation', '=')
        at += 1
      } else if (char === '"' || char === "'") {
        const close = source.indexOf(char, at + 1)
        const end = close === -1 ? source.length : close + 1
        const inner = source.slice(at + 1, close === -1 ? end : close)
        push(HEX_COLOR.test(inner) ? 'color' : 'value', source.slice(at, end))
        at = end
      } else {
        const blank = run(space, at)
        const word = blank === '' ? run(name, at) : ''
        // A lone "/" matches neither; take it as text so the scan always moves on.
        const text = blank || word || char
        push(word !== '' ? 'attribute' : 'text', text)
        at += text.length
      }
    }
  }
  return tokens
}
