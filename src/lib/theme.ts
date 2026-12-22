/**
 * The app theme: which one is shown, given the user's choice and the system setting. The choice
 * is remembered with the other preferences (`theme` in `preferences.ts`).
 *
 * The colours themselves are CSS variables in `src/index.css`. The one colour kept here is the
 * outline stroke, because the outline view is an SVG shown through an `<img>`, where the page's
 * CSS variables do not reach.
 */

export type Theme = 'light' | 'dark'

export function isTheme(value: unknown): value is Theme {
  return value === 'light' || value === 'dark'
}

/** The theme to show: the user's choice if there is one, otherwise the system setting. */
export function resolveTheme(choice: Theme | null, systemPrefersDark: boolean): Theme {
  return choice ?? (systemPrefersDark ? 'dark' : 'light')
}

export function otherTheme(theme: Theme): Theme {
  return theme === 'dark' ? 'light' : 'dark'
}

/** Must equal the `--brand` variable of each theme in `src/index.css`; a test holds them together. */
const OUTLINE_COLORS: Record<Theme, string> = { light: '#2563EB', dark: '#60A5FA' }

/**
 * The outline view's stroke for a surface of `theme`: that theme's accent colour. Which surface
 * is behind the outline depends on the canvas background; see `outlineStroke` in `viewPrefs.ts`.
 */
export function outlineColor(theme: Theme): string {
  return OUTLINE_COLORS[theme]
}
