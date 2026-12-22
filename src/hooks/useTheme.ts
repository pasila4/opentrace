import { createContext, useCallback, useContext, useEffect, useLayoutEffect, useState } from 'react'

import { loadPreferences } from '@/lib/preferences'
import { otherTheme, resolveTheme, type Theme } from '@/lib/theme'

const SYSTEM_DARK = '(prefers-color-scheme: dark)'

function systemPrefersDark(): boolean {
  return window.matchMedia(SYSTEM_DARK).matches
}

/** Switches the page to `theme`: the `.dark` class selects the dark variables of `index.css`. */
export function applyTheme(theme: Theme): void {
  document.documentElement.classList.toggle('dark', theme === 'dark')
}

/** The theme the user chose on an earlier launch, or `null` if they never chose. */
function savedChoice(): Theme | null {
  return loadPreferences(window.localStorage).theme
}

/** The theme to show right now: the remembered choice, or the system setting if there is none. */
export function currentTheme(): Theme {
  return resolveTheme(savedChoice(), systemPrefersDark())
}

export interface ThemeState {
  /** The theme on screen. */
  theme: Theme
  /**
   * The theme the user picked, or `null` while the app follows the system setting. This is the
   * value to remember: the app passes it to `useRememberPreferences` with the other preferences.
   */
  choice: Theme | null
  /** Switches to the other theme, which becomes the user's choice. */
  toggleTheme: () => void
}

/**
 * Owns the theme for the whole app; `ThemeProvider` calls this once. Until the user picks a theme
 * the app follows the system setting, including while it is running.
 */
export function useThemeState(): ThemeState {
  const [choice, setChoice] = useState<Theme | null>(savedChoice)
  const [systemDark, setSystemDark] = useState(systemPrefersDark)
  const theme = resolveTheme(choice, systemDark)

  useEffect(() => {
    const query = window.matchMedia(SYSTEM_DARK)
    const follow = () => setSystemDark(query.matches)
    query.addEventListener('change', follow)
    return () => query.removeEventListener('change', follow)
  }, [])

  useLayoutEffect(() => {
    applyTheme(theme)
  }, [theme])

  const toggleTheme = useCallback(() => setChoice(otherTheme(theme)), [theme])

  return { theme, choice, toggleTheme }
}

export const ThemeContext = createContext<ThemeState | null>(null)

/** The theme on screen and the way to switch it. */
export function useTheme(): ThemeState {
  const state = useContext(ThemeContext)
  if (state === null) throw new Error('useTheme needs a ThemeProvider above it')
  return state
}
