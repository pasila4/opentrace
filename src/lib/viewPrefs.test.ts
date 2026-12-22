import { describe, expect, it } from 'vitest'

import { DEFAULT_VIEW_PREFS, backgroundStyle, withBackgroundKind, withCustomColor, withMode } from '@/lib/viewPrefs'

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
