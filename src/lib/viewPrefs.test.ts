import { describe, expect, it } from 'vitest'

import {
  DEFAULT_VIEW_PREFS,
  backgroundStyle,
  outlineStroke,
  withBackgroundKind,
  withCustomColor,
  withMode,
  type BackgroundKind,
} from '@/lib/viewPrefs'

describe('view preferences', () => {
  it('start in the split view on a checkerboard', () => {
    expect(DEFAULT_VIEW_PREFS.mode).toBe('split')
    expect(DEFAULT_VIEW_PREFS.background.kind).toBe('checkerboard')
  })

  it('switch the view mode without touching the background', () => {
    const prefs = withMode(DEFAULT_VIEW_PREFS, 'outline')

    expect(prefs.mode).toBe('outline')
    expect(prefs.background).toEqual(DEFAULT_VIEW_PREFS.background)
  })

  it('choosing a custom colour switches the background to it', () => {
    const prefs = withCustomColor(DEFAULT_VIEW_PREFS, '#ff00aa')

    expect(prefs.background).toEqual({ kind: 'custom', customColor: '#ff00aa' })
  })

  it('remember the custom colour while another background is shown', () => {
    const custom = withCustomColor(DEFAULT_VIEW_PREFS, '#ff00aa')
    const light = withBackgroundKind(custom, 'light')
    const back = withBackgroundKind(light, 'custom')

    expect(light.background).toEqual({ kind: 'light', customColor: '#ff00aa' })
    expect(back.background).toEqual({ kind: 'custom', customColor: '#ff00aa' })
  })
})

describe('backgroundStyle', () => {
  it('paints the dark canvas colour, white, or the custom colour as a flat fill', () => {
    expect(backgroundStyle({ kind: 'dark', customColor: '#ff00aa' })).toEqual({ backgroundColor: '#0F172A' })
    expect(backgroundStyle({ kind: 'light', customColor: '#ff00aa' })).toEqual({ backgroundColor: '#FFFFFF' })
    expect(backgroundStyle({ kind: 'custom', customColor: '#ff00aa' })).toEqual({ backgroundColor: '#ff00aa' })
  })

  it('paints the checkerboard as a repeating two-tone pattern', () => {
    const style = backgroundStyle({ kind: 'checkerboard', customColor: '#ff00aa' })

    expect(style.backgroundImage).toMatch(/^repeating-conic-gradient\(/)
    expect(style.backgroundSize).toBe('16px 16px')
    expect(JSON.stringify(style)).not.toContain('#ff00aa')
  })

  it('paints the dark and light backgrounds the same on either theme', () => {
    const flat = JSON.stringify([
      backgroundStyle({ kind: 'dark', customColor: '#ff00aa' }),
      backgroundStyle({ kind: 'light', customColor: '#ff00aa' }),
      backgroundStyle({ kind: 'custom', customColor: '#ff00aa' }),
    ])

    expect(flat).not.toContain('var(')
  })

  it('takes the checkerboard squares from the theme', () => {
    const style = backgroundStyle({ kind: 'checkerboard', customColor: '#ff00aa' })

    expect(style.backgroundColor).toBe('hsl(var(--checker-a))')
    expect(style.backgroundImage).toContain('hsl(var(--checker-a))')
    expect(style.backgroundImage).toContain('hsl(var(--checker-b))')
  })
})

describe('outline stroke', () => {
  const VECTOR_BLUE = '#2563EB'
  const LIGHT_BLUE = '#60A5FA'
  const on = (kind: BackgroundKind, customColor = '#808080') => ({ kind, customColor })

  it('follows the theme on the checkerboard, which the theme paints', () => {
    expect(outlineStroke(on('checkerboard'), 'light')).toBe(VECTOR_BLUE)
    expect(outlineStroke(on('checkerboard'), 'dark')).toBe(LIGHT_BLUE)
  })

  it('is vector blue on the light background in either theme', () => {
    expect(outlineStroke(on('light'), 'light')).toBe(VECTOR_BLUE)
    expect(outlineStroke(on('light'), 'dark')).toBe(VECTOR_BLUE)
  })

  it('is the light blue on the dark background in either theme', () => {
    expect(outlineStroke(on('dark'), 'light')).toBe(LIGHT_BLUE)
    expect(outlineStroke(on('dark'), 'dark')).toBe(LIGHT_BLUE)
  })

  it('takes the brand stroke that stands out more against a custom colour', () => {
    for (const theme of ['light', 'dark'] as const) {
      expect(outlineStroke(on('custom', '#ffffff'), theme)).toBe(VECTOR_BLUE)
      expect(outlineStroke(on('custom', '#fff7d6'), theme)).toBe(VECTOR_BLUE)
      expect(outlineStroke(on('custom', '#000000'), theme)).toBe(LIGHT_BLUE)
      expect(outlineStroke(on('custom', '#3b0a0a'), theme)).toBe(LIGHT_BLUE)
    }
  })

  it('ignores the remembered custom colour while another background is shown', () => {
    expect(outlineStroke(on('light', '#000000'), 'dark')).toBe(VECTOR_BLUE)
    expect(outlineStroke(on('dark', '#ffffff'), 'light')).toBe(LIGHT_BLUE)
  })

  it('follows the theme when the custom colour cannot be read', () => {
    expect(outlineStroke(on('custom', 'nonsense'), 'light')).toBe(VECTOR_BLUE)
    expect(outlineStroke(on('custom', 'nonsense'), 'dark')).toBe(LIGHT_BLUE)
  })
})
