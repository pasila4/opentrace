import { describe, expect, it } from 'vitest'

import { isTheme, otherTheme, outlineColor, resolveTheme } from '@/lib/theme'

describe('resolveTheme', () => {
  it('follows the system setting when the user has not chosen', () => {
    expect(resolveTheme(null, true)).toBe('dark')
    expect(resolveTheme(null, false)).toBe('light')
  })

  it('keeps the user’s choice whatever the system says', () => {
    expect(resolveTheme('light', true)).toBe('light')
    expect(resolveTheme('dark', false)).toBe('dark')
  })
})

describe('otherTheme', () => {
  it('names the theme the toggle switches to', () => {
    expect(otherTheme('light')).toBe('dark')
    expect(otherTheme('dark')).toBe('light')
  })
})

describe('outlineColor', () => {
  it('is vector blue on the light theme and the lighter blue on the dark theme', () => {
    expect(outlineColor('light')).toBe('#2563EB')
    expect(outlineColor('dark')).toBe('#60A5FA')
  })
})

describe('isTheme', () => {
  it('accepts the two themes and nothing else', () => {
    expect(isTheme('light')).toBe(true)
    expect(isTheme('dark')).toBe(true)
    expect(['system', '', null, undefined, 1].some(isTheme)).toBe(false)
  })
})
