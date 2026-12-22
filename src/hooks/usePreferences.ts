import { useEffect, useState } from 'react'

import { loadPreferences, savePreferences, type Preferences } from '@/lib/preferences'

/** The preferences the last launch left behind, read once when the app starts. */
export function useSavedPreferences(): Preferences {
  const [saved] = useState(() => loadPreferences(window.localStorage))
  return saved
}

/** Saves `preferences` for the next launch whenever one of them changes. */
export function useRememberPreferences(preferences: Preferences): void {
  const { presetId, view, theme, removeBackground } = preferences
  useEffect(() => {
    savePreferences(window.localStorage, { presetId, view, theme, removeBackground })
  }, [presetId, view, theme, removeBackground])
}
