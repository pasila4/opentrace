/**
 * The app theme: which one is shown, and the user's remembered choice. Self-contained on purpose:
 * the choice has its own storage key and nothing else reads or writes it.
 *
 * The colours themselves are CSS variables in `src/index.css`. The one colour kept here is the
 * outline stroke, because the outline view is an SVG shown through an `<img>`, where the page's
 * CSS variables do not reach.
 */

export type Theme = 'light' | 'dark'

/** Where the choice is kept. `localStorage` satisfies this. */
export interface ThemeStorage {
  getItem(key: string): string | null
  setItem(key: string, value: string): void
}

export const THEME_STORAGE_KEY = 'opentrace.theme'

function isTheme(value: unknown): value is Theme {
  return value === 'light' || value === 'dark'
}

/** The theme the user chose with the toggle, or `null` if they never chose. */
export function readThemeChoice(storage: ThemeStorage): Theme | null {
  try {
    const stored = storage.getItem(THEME_STORAGE_KEY)
    return isTheme(stored) ? stored : null
  } catch {
    return null
  }
}

/** Remembers the user's choice. A storage failure only costs the memory, never the switch itself. */
export function writeThemeChoice(storage: ThemeStorage, theme: Theme): void {
  try {
    storage.setItem(THEME_STORAGE_KEY, theme)
  } catch {
    // The theme still changes for this launch.
  }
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

/** The stroke of the outline view: the theme's accent colour. */
export function outlineColor(theme: Theme): string {
  return OUTLINE_COLORS[theme]
}
