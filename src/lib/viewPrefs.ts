/**
 * How the user likes to look at a trace: the view mode and the canvas background. This is the
 * one place that state is defined; the app holds a single `ViewPrefs` value and changes it only
 * through the functions here. Zoom, pan and the split position are not preferences.
 */

import { contrastRatio } from '@/lib/contrast'
import { outlineColor, type Theme } from '@/lib/theme'

export type ViewMode = 'split' | 'side-by-side' | 'svg' | 'outline'

export type BackgroundKind = 'checkerboard' | 'dark' | 'light' | 'custom'

// Records rather than arrays, so adding a mode or background without listing it here fails to compile.
const VIEW_MODES: Record<ViewMode, true> = { split: true, 'side-by-side': true, svg: true, outline: true }
const BACKGROUND_KINDS: Record<BackgroundKind, true> = { checkerboard: true, dark: true, light: true, custom: true }

function isOneOf<T extends string>(known: Record<T, true>, value: unknown): value is T {
  return typeof value === 'string' && Object.hasOwn(known, value)
}

/** Whether `value`, from a control or from storage, names a view mode. */
export function isViewMode(value: unknown): value is ViewMode {
  return isOneOf(VIEW_MODES, value)
}

/** Whether `value`, from a control or from storage, names a canvas background. */
export function isBackgroundKind(value: unknown): value is BackgroundKind {
  return isOneOf(BACKGROUND_KINDS, value)
}

export interface CanvasBackground {
  kind: BackgroundKind
  /** `#rrggbb`. Kept while another background is shown, so switching back restores it. */
  customColor: string
}

export interface ViewPrefs {
  mode: ViewMode
  background: CanvasBackground
}

export const DEFAULT_VIEW_PREFS: ViewPrefs = {
  mode: 'split',
  background: { kind: 'checkerboard', customColor: '#808080' },
}

export function withMode(prefs: ViewPrefs, mode: ViewMode): ViewPrefs {
  return { ...prefs, mode }
}

export function withBackgroundKind(prefs: ViewPrefs, kind: BackgroundKind): ViewPrefs {
  return { ...prefs, background: { ...prefs.background, kind } }
}

/** Sets the custom colour and shows it. */
export function withCustomColor(prefs: ViewPrefs, customColor: string): ViewPrefs {
  return { ...prefs, background: { kind: 'custom', customColor } }
}

/** Inline style properties that paint `background` behind the image. */
export interface BackgroundStyle {
  backgroundColor: string
  backgroundImage?: string
  backgroundSize?: string
}

// The dark and light backgrounds are the brand's deep slate and white whatever the app theme, so a
// logo can be checked against either. Only the checkerboard, which stands for "no background",
// takes its two squares from the theme (`--checker-a` and `--checker-b` in `index.css`).
const DARK = '#0F172A'
const LIGHT = '#FFFFFF'
const CHECKER_A = 'hsl(var(--checker-a))'
const CHECKER_B = 'hsl(var(--checker-b))'

export function backgroundStyle(background: CanvasBackground): BackgroundStyle {
  switch (background.kind) {
    case 'dark':
      return { backgroundColor: DARK }
    case 'light':
      return { backgroundColor: LIGHT }
    case 'custom':
      return { backgroundColor: background.customColor }
    case 'checkerboard':
      return {
        backgroundColor: CHECKER_A,
        backgroundImage: `repeating-conic-gradient(${CHECKER_B} 0% 25%, ${CHECKER_A} 0% 50%)`,
        backgroundSize: '16px 16px',
      }
  }
}

/**
 * The stroke of the outline view on `background`: the brand stroke made for the surface actually
 * behind the lines, which is not always the theme's. The checkerboard is painted by the theme and
 * so follows it; the dark and light backgrounds are the same in both themes; a custom colour gets
 * whichever of the two strokes stands out more against it.
 */
export function outlineStroke(background: CanvasBackground, theme: Theme): string {
  switch (background.kind) {
    case 'checkerboard':
      return outlineColor(theme)
    case 'dark':
      return outlineColor('dark')
    case 'light':
      return outlineColor('light')
    case 'custom': {
      const onLight = contrastRatio(outlineColor('light'), background.customColor)
      const onDark = contrastRatio(outlineColor('dark'), background.customColor)
      if (onLight === null || onDark === null) return outlineColor(theme)
      return outlineColor(onLight >= onDark ? 'light' : 'dark')
    }
  }
}
