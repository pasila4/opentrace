import { describe, expect, it } from 'vitest'

import {
  THEME_STORAGE_KEY,
  otherTheme,
  outlineColor,
  readThemeChoice,
  resolveTheme,
  writeThemeChoice,
  type ThemeStorage,
} from '@/lib/theme'

function memoryStorage(initial: Record<string, string> = {}): ThemeStorage & { items: Map<string, string> } {
  const items = new Map(Object.entries(initial))
  return {
    items,
    getItem: (key) => items.get(key) ?? null,
    setItem: (key, value) => void items.set(key, value),
  }
}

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

describe('the remembered theme choice', () => {
  it('is absent on first launch', () => {
    expect(readThemeChoice(memoryStorage())).toBeNull()
  })

  it('is read back after it is written', () => {
    const storage = memoryStorage()
    writeThemeChoice(storage, 'dark')
    expect(readThemeChoice(storage)).toBe('dark')
    writeThemeChoice(storage, 'light')
    expect(readThemeChoice(storage)).toBe('light')
  })

  it('ignores a stored value that is not a theme', () => {
    expect(readThemeChoice(memoryStorage({ [THEME_STORAGE_KEY]: 'sepia' }))).toBeNull()
  })

  it('is treated as absent when storage cannot be read, and writing then does not throw', () => {
    const broken: ThemeStorage = {
      getItem: () => {
        throw new Error('storage is unavailable')
      },
      setItem: () => {
        throw new Error('storage is unavailable')
      },
    }
    expect(readThemeChoice(broken)).toBeNull()
    expect(() => writeThemeChoice(broken, 'dark')).not.toThrow()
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
