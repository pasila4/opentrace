/**
 * What the app remembers between launches: the last preset, view mode, canvas background, the
 * theme the user chose and whether backgrounds are removed.
 * Images, the other trace settings and palette edits are deliberately not here.
 *
 * To remember one more thing, add it to `Preferences` and give it a reader in `READERS`; the
 * compiler insists on both, and loading and saving follow from that table.
 */
import { DEFAULT_PRESET_ID, isPresetId, type PresetId } from '@/lib/presets'
import { isTheme, type Theme } from '@/lib/theme'
import { DEFAULT_VIEW_PREFS, isBackgroundKind, isViewMode, type ViewPrefs } from '@/lib/viewPrefs'

export interface Preferences {
  presetId: PresetId
  view: ViewPrefs
  /** The theme picked with the toggle; `null` until the user picks one, and the app follows the system setting. */
  theme: Theme | null
  /** Whether "Remove background" was left on. The only trace setting that is remembered. */
  removeBackground: boolean
}

/** The part of `localStorage` preferences need. */
export type PreferenceStorage = Pick<Storage, 'getItem' | 'setItem'>

/** The single storage entry everything is kept under. */
export const PREFERENCES_KEY = 'opentrace.preferences'

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function readView(saved: unknown): ViewPrefs {
  const view = isRecord(saved) ? saved : {}
  const background = isRecord(view.background) ? view.background : {}
  const { customColor } = background
  return {
    mode: isViewMode(view.mode) ? view.mode : DEFAULT_VIEW_PREFS.mode,
    background: {
      kind: isBackgroundKind(background.kind) ? background.kind : DEFAULT_VIEW_PREFS.background.kind,
      customColor:
        typeof customColor === 'string' && /^#[0-9a-f]{6}$/i.test(customColor)
          ? customColor
          : DEFAULT_VIEW_PREFS.background.customColor,
    },
  }
}

/**
 * One reader per preference. Each is given whatever was saved under its key, which may be
 * missing, damaged or written by another version, and returns a value that is safe to use.
 */
const READERS: { [K in keyof Preferences]: (saved: unknown) => Preferences[K] } = {
  presetId: (saved) => (isPresetId(saved) ? saved : DEFAULT_PRESET_ID),
  view: readView,
  theme: (saved) => (isTheme(saved) ? saved : null),
  removeBackground: (saved) => saved === true,
}

const KEYS = Object.keys(READERS) as (keyof Preferences)[]

function read(saved: Record<string, unknown>): Preferences {
  const entries = KEYS.map((key) => [key, READERS[key](saved[key])])
  return Object.fromEntries(entries) as Preferences
}

/** The preferences saved by the last launch; anything missing or invalid takes its default. */
export function loadPreferences(storage: PreferenceStorage): Preferences {
  try {
    const saved: unknown = JSON.parse(storage.getItem(PREFERENCES_KEY) ?? 'null')
    return read(isRecord(saved) ? saved : {})
  } catch {
    return read({})
  }
}

/** Saves `preferences` for the next launch. Storage that refuses the write is not an error worth showing. */
export function savePreferences(storage: PreferenceStorage, preferences: Preferences): void {
  try {
    // Passing the values back through the readers keeps anything that is not a preference out of storage.
    storage.setItem(PREFERENCES_KEY, JSON.stringify(read({ ...preferences })))
  } catch {
    // The app works the same without remembered preferences.
  }
}
