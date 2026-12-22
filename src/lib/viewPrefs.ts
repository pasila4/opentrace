/**
 * How the user likes to look at a trace: the view mode and the canvas background. This is the
 * one place that state is defined; the app holds a single `ViewPrefs` value and changes it only
 * through the functions here. Zoom, pan and the split position are not preferences.
 */

export type ViewMode = 'split' | 'side-by-side' | 'svg' | 'outline'

export type BackgroundKind = 'checkerboard' | 'dark' | 'light' | 'custom'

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

const DARK = '#0B0D0E'
const LIGHT = '#FFFFFF'
const CHECKER_DARK = '#1B1F23'
const CHECKER_LIGHT = '#2A3036'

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
        backgroundColor: CHECKER_DARK,
        backgroundImage: `repeating-conic-gradient(${CHECKER_LIGHT} 0% 25%, ${CHECKER_DARK} 0% 50%)`,
        backgroundSize: '16px 16px',
      }
  }
}
