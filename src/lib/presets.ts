/**
 * The named presets and the state the control panel edits: which preset is chosen and the
 * settings as the user has tuned them since.
 */
import presetValues from '@/lib/presets.json'
import { CANVA_LOGO_SETTINGS, type TraceSettings } from '@/lib/settings'

export type PresetId = 'canva-logo' | 'monochrome' | 'geometric' | 'high-detail'

export interface Preset {
  id: PresetId
  label: string
  /** One line saying what the preset is for. */
  description: string
}

/** In the order the control panel lists them. */
export const PRESETS: readonly Preset[] = [
  {
    id: 'canva-logo',
    label: 'Canva Logo',
    description: 'Up to five flat colours in clean, non-overlapping shapes that recolour easily.',
  },
  {
    id: 'monochrome',
    label: 'Monochrome / Flat Icon',
    description: 'A single black shape, for icons and one-colour marks.',
  },
  {
    id: 'geometric',
    label: 'Geometric / Straight Edges',
    description: 'Straight lines and sharp corners, for angular logos.',
  },
  {
    id: 'high-detail',
    label: 'High Detail / Illustration',
    description: 'Keeps many colours and fine detail, for complex artwork.',
  },
]

export const DEFAULT_PRESET_ID: PresetId = 'canva-logo'

export function isPresetId(value: unknown): value is PresetId {
  return PRESETS.some((preset) => preset.id === value)
}

// `presets.json` is shared with the backend, which tests the same values. Settings the file does
// not mention keep the Canva Logo value.
const VALUES = presetValues as Record<PresetId, Partial<TraceSettings>>

/** A fresh copy of the settings a preset starts from. */
export function presetSettings(id: PresetId): TraceSettings {
  return { ...CANVA_LOGO_SETTINGS, ...VALUES[id] }
}

export interface Tuning {
  presetId: PresetId
  settings: TraceSettings
}

export type TuningAction =
  | { [K in keyof TraceSettings]: { type: 'set'; key: K; value: TraceSettings[K] } }[keyof TraceSettings]
  | { type: 'selectPreset'; presetId: PresetId }
  | { type: 'reset' }

/**
 * The background removal settings. They belong to no preset: choosing a preset or pressing Reset
 * leaves them as they are, and they never count as an adjustment of the preset.
 */
export type RemovalSettings = Pick<TraceSettings, 'removeBackground' | 'removeEnclosed' | 'backgroundTolerance'>

function removalOf(settings: TraceSettings): RemovalSettings {
  const { removeBackground, removeEnclosed, backgroundTolerance } = settings
  return { removeBackground, removeEnclosed, backgroundTolerance }
}

/** The settings a launch starts with: the preset's, with background removal as `removal` says. */
export function initialTuning(presetId: PresetId = DEFAULT_PRESET_ID, removal: Partial<RemovalSettings> = {}): Tuning {
  return { presetId, settings: { ...presetSettings(presetId), ...removal } }
}

export function tuningReducer(tuning: Tuning, action: TuningAction): Tuning {
  switch (action.type) {
    case 'set':
      // An unchanged value keeps the same object, so nothing that watches the settings reacts.
      if (tuning.settings[action.key] === action.value) return tuning
      return { ...tuning, settings: { ...tuning.settings, [action.key]: action.value } }
    case 'selectPreset':
      return initialTuning(action.presetId, removalOf(tuning.settings))
    case 'reset':
      return initialTuning(tuning.presetId, removalOf(tuning.settings))
  }
}

/** Whether any setting of the preset differs from the chosen preset's defaults. */
export function isModified(tuning: Tuning): boolean {
  const defaults = { ...presetSettings(tuning.presetId), ...removalOf(tuning.settings) }
  return (Object.keys(defaults) as (keyof TraceSettings)[]).some(
    (key) => tuning.settings[key] !== defaults[key],
  )
}
