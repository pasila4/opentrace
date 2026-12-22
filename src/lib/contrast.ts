/** How well two colours stand apart, by the WCAG 2.1 definition. Pure functions over `#RRGGBB`. */

const HEX_COLOR = /^#[0-9a-f]{6}$/i

/** Relative luminance of `hex`, 0 (black) to 1 (white), or `null` when `hex` is not `#RRGGBB`. */
function luminance(hex: string): number | null {
  if (!HEX_COLOR.test(hex)) return null
  const value = Number.parseInt(hex.slice(1), 16)
  const [r, g, b] = [value >> 16, (value >> 8) & 0xff, value & 0xff].map((channel) => {
    const share = channel / 255
    return share <= 0.04045 ? share / 12.92 : ((share + 0.055) / 1.055) ** 2.4
  })
  return 0.2126 * r! + 0.7152 * g! + 0.0722 * b!
}

/**
 * The contrast ratio of two `#RRGGBB` colours, from 1 (the same) to 21 (black on white), or
 * `null` when either is not such a colour.
 */
export function contrastRatio(a: string, b: string): number | null {
  const first = luminance(a)
  const second = luminance(b)
  if (first === null || second === null) return null
  return (Math.max(first, second) + 0.05) / (Math.min(first, second) + 0.05)
}
