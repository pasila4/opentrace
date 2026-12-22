import type { ReactNode } from 'react'

import { ThemeContext, useThemeState } from '@/hooks/useTheme'

/** Keeps the page on the user's theme and gives it to everything inside through `useTheme`. */
export function ThemeProvider({ children }: { children: ReactNode }) {
  return <ThemeContext.Provider value={useThemeState()}>{children}</ThemeContext.Provider>
}
