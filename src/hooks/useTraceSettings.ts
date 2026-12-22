import { useCallback, useMemo, useReducer } from 'react'

import { initialTuning, isModified, tuningReducer, type PresetId } from '@/lib/presets'
import type { TraceSettings } from '@/lib/settings'

/** The chosen preset, the settings as tuned since, and the ways to change them. */
export interface TraceTuning {
  presetId: PresetId
  settings: TraceSettings
  /** Some setting differs from the preset's defaults. */
  modified: boolean
  setSetting: <K extends keyof TraceSettings>(key: K, value: TraceSettings[K]) => void
  /** Switches preset and replaces every setting with its defaults. */
  selectPreset: (presetId: PresetId) => void
  /** Restores the current preset's defaults. */
  reset: () => void
}

/** Holds the trace settings for the control panel. Starts on `initialPresetId` or Canva Logo. */
export function useTraceSettings(initialPresetId?: PresetId): TraceTuning {
  const [tuning, dispatch] = useReducer(tuningReducer, initialPresetId, initialTuning)

  const setSetting = useCallback(
    <K extends keyof TraceSettings>(key: K, value: TraceSettings[K]) =>
      dispatch({ type: 'set', key, value } as Parameters<typeof dispatch>[0]),
    [],
  )
  const selectPreset = useCallback((presetId: PresetId) => dispatch({ type: 'selectPreset', presetId }), [])
  const reset = useCallback(() => dispatch({ type: 'reset' }), [])

  return useMemo(
    () => ({ ...tuning, modified: isModified(tuning), setSetting, selectPreset, reset }),
    [tuning, setSetting, selectPreset, reset],
  )
}
