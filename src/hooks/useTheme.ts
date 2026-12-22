import { createContext, useCallback, useContext, useEffect, useLayoutEffect, useState } from 'react'

import { otherTheme, readThemeChoice, resolveTheme, writeThemeChoice, type Theme } from '@/lib/theme'

const SYSTEM_DARK = '(prefers-color-scheme: dark)'

function systemPrefersDark(): boolean {
  return window.matchMedia(SYSTEM_DARK).matches
}

/** Switches the page to `theme`: the `.dark` class selects the dark variables of `index.css`. */
export function applyTheme(theme: Theme): void {
  document.documentElement.classList.toggle('dark', theme === 'dark')
}

/** The theme to show right now: the remembered choice, or the system setting if there is none. */
export function currentTheme(): Theme {
  return resolveTheme(readThemeChoice(window.localStorage), systemPrefersDark())
}

export interface ThemeState {
  theme: Theme
  /** Switches to the other theme and remembers it for later launches. */
  toggleTheme: () => void
}

/**
 * Owns the theme for the whole app; `ThemeProvider` calls this once. Until the user picks a theme
 * the app follows the system setting, including while it is running.
 */
export function useThemeState(): ThemeState {
  const [choice, setChoice] = useState<Theme | null>(() => readThemeChoice(window.localStorage))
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

  const toggleTheme = useCallback(() => {
    const next = otherTheme(theme)
    writeThemeChoice(window.localStorage, next)
    setChoice(next)
  }, [theme])

  return { theme, toggleTheme }
}

export const ThemeContext = createContext<ThemeState | null>(null)

/** The theme on screen and the way to switch it. */
export function useTheme(): ThemeState {
  const state = useContext(ThemeContext)
  if (state === null) throw new Error('useTheme needs a ThemeProvider above it')
  return state
}
