/// <reference types="node" />
import { readFileSync } from 'node:fs'

import { describe, expect, it } from 'vitest'

import { outlineColor, type Theme } from '@/lib/theme'

import readme from '../../README.md?raw'
import indexHtml from '../../index.html?raw'
import favicon from '../../public/favicon.svg?raw'
import appIcon from '../../src-tauri/app-icon.svg?raw'
import tailwindConfig from '../../tailwind.config.ts?raw'

/**
 * Holds the app to the brand palette of ticket #11: the theme variables carry the ticket's
 * values, the pairs the interface uses meet WCAG AA, nothing outside the stylesheet names a
 * palette colour, and blue stays in the places it is allowed.
 */

// Vitest serves stylesheets as empty modules, so this one is read from disk.
const stylesheet = readFileSync(new URL('../index.css', import.meta.url), 'utf8')

const sources: Record<string, string> = {
  ...import.meta.glob<string>(['/src/**/*.{ts,tsx}', '!/src/lib/brandPalette.test.ts'], {
    query: '?raw',
    import: 'default',
    eager: true,
  }),
  '/src/index.css': stylesheet,
}

// ---------------------------------------------------------------------------------------------
// Reading the stylesheet

function hslToHex(channels: string): string {
  const match = /^([\d.]+) ([\d.]+)% ([\d.]+)%$/.exec(channels)
  if (match === null) throw new Error(`Not HSL channels: "${channels}"`)
  const [hue, saturation, lightness] = [Number(match[1]), Number(match[2]) / 100, Number(match[3]) / 100]
  const chroma = (1 - Math.abs(2 * lightness - 1)) * saturation
  const channel = (offset: number) => {
    const k = (offset + hue / 30) % 12
    const value = lightness - (chroma / 2) * Math.max(-1, Math.min(k - 3, 9 - k, 1))
    return Math.round(value * 255)
      .toString(16)
      .padStart(2, '0')
  }
  return `#${channel(0)}${channel(8)}${channel(4)}`.toUpperCase()
}

/** The colour variables of one theme block of `index.css`, as hex. */
function themeColors(selector: ':root' | '.dark'): Record<string, string> {
  const start = stylesheet.indexOf(`${selector} {`)
  if (start === -1) throw new Error(`index.css has no "${selector}" block`)
  const block = stylesheet.slice(start, stylesheet.indexOf('}', start))
  const colors: Record<string, string> = {}
  for (const [, name, value] of block.matchAll(/--([a-z-]+):\s*([\d.]+ [\d.]+% [\d.]+%);/g)) {
    colors[name] = hslToHex(value)
  }
  return colors
}

const THEMES: Record<Theme, Record<string, string>> = { light: themeColors(':root'), dark: themeColors('.dark') }

// ---------------------------------------------------------------------------------------------
// The ticket's semantic tokens

/** [variable, light, dark], straight from the ticket's table. */
const TICKET_TOKENS: [string, string, string][] = [
  ['background', '#FFFFFF', '#0F172A'],
  ['canvas', '#F8FAFC', '#0B1120'],
  ['card', '#FFFFFF', '#1E293B'],
  ['popover', '#FFFFFF', '#1E293B'],
  ['muted', '#F1F5F9', '#273449'],
  ['border', '#E2E8F0', '#334155'],
  ['input', '#CBD5E1', '#475569'],
  ['foreground', '#0F172A', '#FFFFFF'],
  ['secondary-foreground', '#475569', '#CBD5E1'],
  ['muted-foreground', '#64748B', '#94A3B8'],
  ['primary', '#2563EB', '#2563EB'],
  ['primary-foreground', '#FFFFFF', '#FFFFFF'],
  ['brand', '#2563EB', '#60A5FA'],
  ['ring', '#2563EB', '#60A5FA'],
  ['selected', '#EFF6FF', '#172554'],
  ['selected-foreground', '#1D4ED8', '#93C5FD'],
  ['success', '#16A34A', '#22C55E'],
  ['warning', '#D97706', '#F59E0B'],
  ['destructive', '#DC2626', '#EF4444'],
]

describe('theme variables', () => {
  it.each(TICKET_TOKENS)('--%s is %s on light and %s on dark', (name, light, dark) => {
    expect(THEMES.light[name]).toBe(light)
    expect(THEMES.dark[name]).toBe(dark)
  })

  it('primary hover and pressed are the ticket’s light values', () => {
    expect(THEMES.light['primary-hover']).toBe('#1D4ED8')
    expect(THEMES.light['primary-active']).toBe('#1E40AF')
  })

  it('both themes define the same variables', () => {
    expect(Object.keys(THEMES.dark).sort()).toEqual(Object.keys(THEMES.light).sort())
  })

  it('the outline stroke is the theme’s accent', () => {
    expect(outlineColor('light')).toBe(THEMES.light.brand)
    expect(outlineColor('dark')).toBe(THEMES.dark.brand)
  })

  it('every Tailwind colour is a theme variable', () => {
    const colors = tailwindConfig.slice(tailwindConfig.indexOf('colors: {'), tailwindConfig.indexOf('plugins:'))
    const values = [...colors.matchAll(/'([^']*)'/g)].map((match) => match[1]).filter((value) => value !== '')
    expect(values.length).toBeGreaterThan(20)
    for (const value of values) expect(value).toMatch(/^hsl\(var\(--[a-z-]+\)( \/ <alpha-value>)?\)$/)
  })
})

// ---------------------------------------------------------------------------------------------
// Contrast (WCAG 2.1 relative luminance)

function luminance(hex: string): number {
  const [r, g, b] = [1, 3, 5]
    .map((at) => parseInt(hex.slice(at, at + 2), 16) / 255)
    .map((value) => (value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4))
  return 0.2126 * r + 0.7152 * g + 0.0722 * b
}

function contrast(a: string, b: string): number {
  const [lighter, darker] = [luminance(a), luminance(b)].sort((x, y) => y - x)
  return (lighter + 0.05) / (darker + 0.05)
}

describe('contrast', () => {
  it('the contrast function agrees with known ratios', () => {
    expect(contrast('#FFFFFF', '#000000')).toBeCloseTo(21, 5)
    // The ticket's own figure: vector blue on deep slate is about 3.4:1.
    expect(contrast('#2563EB', '#0F172A')).toBeCloseTo(3.45, 1)
  })

  /** Text pairs the components use: [text variable, surface variable]. AA for normal text is 4.5:1. */
  const TEXT_PAIRS: [string, string][] = [
    // Body text on every surface.
    ['foreground', 'background'],
    ['foreground', 'canvas'],
    ['foreground', 'card'],
    ['foreground', 'muted'],
    ['card-foreground', 'card'],
    ['popover-foreground', 'popover'],
    ['accent-foreground', 'accent'],
    // Secondary text, including on the muted surface (secondary buttons, hovered toggles).
    ['secondary-foreground', 'background'],
    ['secondary-foreground', 'card'],
    ['secondary-foreground', 'secondary'],
    ['secondary-foreground', 'muted'],
    // Muted text and readout labels: only ever placed on the app background, canvas or a card.
    ['muted-foreground', 'background'],
    ['muted-foreground', 'canvas'],
    ['muted-foreground', 'card'],
    // Primary buttons at rest, hovered and pressed.
    ['primary-foreground', 'primary'],
    ['primary-foreground', 'primary-hover'],
    ['primary-foreground', 'primary-active'],
    // Accent text and links.
    ['brand', 'background'],
    ['brand', 'canvas'],
    ['brand', 'card'],
    // Selected toggles and the active drop zone.
    ['selected-foreground', 'selected'],
    // Status text.
    ['success-text', 'background'],
    ['success-text', 'card'],
    ['warning-text', 'background'],
    ['warning-text', 'card'],
    ['destructive-text', 'background'],
    ['destructive-text', 'canvas'],
    ['destructive-text', 'card'],
    ['destructive-foreground', 'destructive'],
    ['success-foreground', 'success'],
    ['warning-foreground', 'warning'],
    // Tooltips are the inverse of the page.
    ['background', 'foreground'],
  ]

  /** Meaningful shapes without text (WCAG 1.4.11): 3:1 against what they sit on. */
  const SHAPE_PAIRS: [string, string][] = [
    // Focus rings, slider range and thumb, divider handle, busy indicator, drop-zone edge.
    ['ring', 'background'],
    ['ring', 'card'],
    ['ring', 'canvas'],
    ['brand', 'muted'],
    ['brand', 'checker-a'],
    ['brand', 'checker-b'],
    // The outline stroke on the checkerboard is the pair above; these are the status marks.
    ['success', 'background'],
    ['success', 'card'],
    ['warning', 'background'],
    ['warning', 'card'],
    ['destructive', 'background'],
    ['destructive', 'card'],
    // A switch that is off, and its thumb in both positions.
    ['control', 'background'],
    ['control', 'card'],
    ['primary-foreground', 'control'],
    ['primary-foreground', 'primary'],
  ]

  /** `tint` painted over `surface` at `alpha`, as the browser composites a translucent fill. */
  function over(tint: string, surface: string, alpha: number): string {
    const channel = (hex: string, at: number) => parseInt(hex.slice(at, at + 2), 16)
    return `#${[1, 3, 5]
      .map((at) => Math.round(channel(tint, at) * alpha + channel(surface, at) * (1 - alpha)))
      .map((value) => value.toString(16).padStart(2, '0'))
      .join('')}`
  }

  /** The alpha of the tinted fill of the success and warning badges (`bg-success/[0.08]`, `bg-warning/[0.08]`). */
  const BADGE_TINT = 0.08

  it('the badge tint tested here is the one the badge uses', () => {
    const badge = sources['/src/components/ui/badge.tsx']
    expect(badge).toContain('bg-success/[0.08] text-success-text')
    expect(badge).toContain('bg-warning/[0.08] text-warning-text')
  })

  describe.each(['light', 'dark'] as const)('%s theme', (theme) => {
    const colors = THEMES[theme]

    it.each(['success', 'warning'])('%s badge text on its own tint is at least 4.5:1', (status) => {
      for (const surface of [colors.background, colors.card]) {
        const fill = over(colors[status], surface, BADGE_TINT)
        expect(contrast(colors[`${status}-text`], fill)).toBeGreaterThanOrEqual(4.5)
      }
    })

    it.each(TEXT_PAIRS)('%s text on %s is at least 4.5:1', (text, surface) => {
      expect(colors[text], `--${text} is not defined`).toBeDefined()
      expect(colors[surface], `--${surface} is not defined`).toBeDefined()
      expect(contrast(colors[text], colors[surface])).toBeGreaterThanOrEqual(4.5)
    })

    it.each(SHAPE_PAIRS)('%s against %s is at least 3:1', (shape, surface) => {
      expect(colors[shape], `--${shape} is not defined`).toBeDefined()
      expect(colors[surface], `--${surface} is not defined`).toBeDefined()
      expect(contrast(colors[shape], colors[surface])).toBeGreaterThanOrEqual(3)
    })
  })
})

// ---------------------------------------------------------------------------------------------
// No colour outside the stylesheet

const components = Object.entries(sources).filter(
  ([path]) => path.startsWith('/src/components/') || path === '/src/App.tsx' || path === '/src/main.tsx',
)

describe('components', () => {
  it('are found', () => {
    expect(components.length).toBeGreaterThan(20)
  })

  it.each(components)('%s hard-codes no colour', (_path, source) => {
    expect(source.match(/#[0-9a-fA-F]{3,8}\b/g) ?? []).toEqual([])
    expect(source.match(/\b(?:rgba?|hsla?|oklch)\((?!var\()/g) ?? []).toEqual([])
  })

  const TAILWIND_PALETTE =
    /(?<![\w-])(?:bg|text|border|ring|ring-offset|outline|fill|stroke|from|via|to|shadow|divide|decoration|caret|accent|placeholder)-(?:black|white|(?:slate|gray|zinc|neutral|stone|red|orange|amber|yellow|lime|green|emerald|teal|cyan|sky|blue|indigo|violet|purple|fuchsia|pink|rose)-\d{2,3})\b/g

  it.each(components)('%s uses theme tokens, not Tailwind’s built-in palette', (_path, source) => {
    expect(source.match(TAILWIND_PALETTE) ?? []).toEqual([])
  })

  /**
   * The only components that may paint with blue, and what they use it for. Focus rings use the
   * separate `ring` token and are allowed everywhere.
   */
  const BLUE_ALLOWED: Record<string, string> = {
    '/src/components/ui/button.tsx': 'the primary action; link text',
    '/src/components/ui/slider.tsx': 'slider range and thumb',
    '/src/components/ui/switch.tsx': 'switch that is on',
    '/src/components/ui/toggle.tsx': 'selected toggles, toggle groups and view-mode buttons',
    '/src/components/PaletteInspector.tsx': 'swatches selected for merging',
    '/src/components/ViewportToolbar.tsx': 'the selected custom-colour swatch',
    '/src/components/SplitDivider.tsx': 'the split-view divider handle',
    '/src/components/DropZone.tsx': 'the active drop zone',
    '/src/components/Viewport.tsx': 'the active drop zone and the busy indicator',
    '/src/components/ControlPanel.tsx': 'the busy indicator',
  }
  const BLUE_CLASS = /\b(?:bg|text|border|fill|stroke|outline|decoration|shadow|from|via|to|ring)-(?:primary|brand|selected)\b(?:-[a-z]+)?(?:\/\d+)?/g

  it.each(components)('%s uses blue only where the brand allows it', (path, source) => {
    const blue = source.match(BLUE_CLASS) ?? []
    if (!(path in BLUE_ALLOWED)) expect(blue).toEqual([])
  })

  it('the blue allow-list names only components that exist and use blue', () => {
    const paths = new Map(components)
    for (const path of Object.keys(BLUE_ALLOWED)) {
      expect(paths.get(path)?.match(BLUE_CLASS) ?? [], path).not.toEqual([])
    }
  })

  it('secondary buttons are neutral', () => {
    const button = sources['/src/components/ui/button.tsx']
    for (const variant of ['outline', 'secondary', 'ghost']) {
      const classes = new RegExp(`\\b${variant}:\\s*\\n?\\s*"([^"]*)"`).exec(button)?.[1]
      expect(classes, variant).toBeDefined()
      expect(classes?.match(BLUE_CLASS) ?? [], variant).toEqual([])
    }
  })
})

// ---------------------------------------------------------------------------------------------
// The old palette and the icon

describe('the old palette', () => {
  const OLD = ['#bbfe17', '#0B0D0E', '#14171A', '#24292E', '#E6EAED', '#1B1F23', '#2A3036']
  const everything: [string, string][] = [
    ...Object.entries(sources),
    ['/README.md', readme],
    ['/index.html', indexHtml],
    ['/public/favicon.svg', favicon],
    ['/src-tauri/app-icon.svg', appIcon],
    ['/tailwind.config.ts', tailwindConfig],
  ]

  it.each(everything)('is gone from %s', (_path, source) => {
    const lower = source.toLowerCase()
    expect(OLD.filter((hex) => lower.includes(hex.toLowerCase()))).toEqual([])
    expect(lower).not.toMatch(/\blime\b/)
  })
})

describe('the app icon', () => {
  it('is the OpenTrace logo, a white ring and a vector-blue pen nib, on a deep-slate rounded square', () => {
    expect(appIcon).toMatch(/<rect[^>]*\brx="\d+"[^>]*fill="#0F172A"/)
    expect(appIcon.match(/<path[^>]*fill="#2563EB"/g)).toHaveLength(1)
    expect(appIcon.match(/<path[^>]*fill="#FFFFFF"/g)).toHaveLength(1)
    const colors = new Set(appIcon.match(/#[0-9A-Fa-f]{6}\b/g))
    expect([...colors].sort()).toEqual(['#0F172A', '#2563EB', '#FFFFFF'])
  })

  it('is also the mark shown in the app', () => {
    expect(favicon).toBe(appIcon)
  })
})
