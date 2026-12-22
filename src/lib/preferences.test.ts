import { describe, expect, it } from 'vitest'

import {
  loadPreferences,
  PREFERENCES_KEY,
  savePreferences,
  type Preferences,
  type PreferenceStorage,
} from '@/lib/preferences'

/** Stands in for the window's local storage, which outlives the app between launches. */
function fakeStorage(initial: Record<string, string> = {}) {
  const items = new Map(Object.entries(initial))
  const storage: PreferenceStorage = {
    getItem: (key) => items.get(key) ?? null,
    setItem: (key, value) => {
      items.set(key, value)
    },
  }
  return { storage, items }
}

const stored = (value: unknown) => fakeStorage({ [PREFERENCES_KEY]: JSON.stringify(value) }).storage

/** What a first launch starts with. */
const DEFAULTS: Preferences = {
  presetId: 'canva-logo',
  view: { mode: 'split', background: { kind: 'checkerboard', customColor: '#808080' } },
  theme: null,
  removeBackground: false,
}

const CHOSEN: Preferences = {
  presetId: 'geometric',
  view: { mode: 'outline', background: { kind: 'custom', customColor: '#12ab9f' } },
  theme: 'dark',
  removeBackground: true,
}

describe('preferences', () => {
  it('start as Canva Logo in split view on the checkerboard, with no theme chosen and background removal off, when nothing was saved', () => {
    expect(loadPreferences(fakeStorage().storage)).toEqual({
      presetId: 'canva-logo',
      view: { mode: 'split', background: { kind: 'checkerboard', customColor: '#808080' } },
      theme: null,
      removeBackground: false,
    })
  })

  it('come back on the next launch as they were left: preset, view mode, custom background, theme and background removal', () => {
    const { storage } = fakeStorage()

    savePreferences(storage, CHOSEN)

    expect(loadPreferences(storage)).toEqual(CHOSEN)
  })

  it('keep the custom colour while another background is showing', () => {
    const { storage } = fakeStorage()
    const prefs: Preferences = {
      presetId: 'monochrome',
      view: { mode: 'side-by-side', background: { kind: 'light', customColor: '#ff8800' } },
      theme: 'light',
      removeBackground: false,
    }

    savePreferences(storage, prefs)

    expect(loadPreferences(storage)).toEqual(prefs)
  })

  it('store nothing but the preset, the view, the theme and whether to remove backgrounds, so no image is ever remembered', () => {
    const { storage, items } = fakeStorage()

    savePreferences(storage, { ...CHOSEN, image: 'data:image/png;base64,AAAA', name: 'logo.png' } as Preferences)

    expect([...items.keys()]).toEqual([PREFERENCES_KEY])
    expect(JSON.parse(items.get(PREFERENCES_KEY) ?? '')).toEqual(CHOSEN)
  })

  it('fall back to the defaults when the saved text is not JSON', () => {
    const { storage } = fakeStorage({ [PREFERENCES_KEY]: '{"presetId": "geo' })

    expect(loadPreferences(storage)).toEqual(DEFAULTS)
  })

  it.each([null, 7, 'geometric', []])('fall back to the defaults when the saved value is %j', (value) => {
    expect(loadPreferences(stored(value))).toEqual(DEFAULTS)
  })

  it('replace only the values that are no longer valid', () => {
    const loaded = loadPreferences(
      stored({
        presetId: 'a-preset-from-an-older-version',
        view: { mode: 'outline', background: { kind: 'plaid', customColor: 'red' } },
        theme: 'sepia',
        removeBackground: 'yes',
      }),
    )

    expect(loaded).toEqual({
      presetId: 'canva-logo',
      view: { mode: 'outline', background: { kind: 'checkerboard', customColor: '#808080' } },
      theme: null,
      removeBackground: false,
    })
  })

  it('remember background removal being switched off again', () => {
    const { storage } = fakeStorage()
    savePreferences(storage, CHOSEN)

    savePreferences(storage, { ...CHOSEN, removeBackground: false })

    expect(loadPreferences(storage).removeBackground).toBe(false)
  })

  it.each([1, 'true', null, { on: true }])('leave background removal off when %j was saved for it', (value) => {
    expect(loadPreferences(stored({ removeBackground: value })).removeBackground).toBe(false)
  })

  it('keep background removal on for a launch that saved nothing else', () => {
    expect(loadPreferences(stored({ removeBackground: true }))).toEqual({ ...DEFAULTS, removeBackground: true })
  })

  it('remember that no theme was chosen, so the app keeps following the system setting', () => {
    const { storage } = fakeStorage()

    savePreferences(storage, { ...CHOSEN, theme: null })

    expect(loadPreferences(storage).theme).toBeNull()
  })

  it('keep a theme saved by a launch that saved nothing else', () => {
    expect(loadPreferences(stored({ theme: 'light' }))).toEqual({ ...DEFAULTS, theme: 'light' })
  })

  it('keep a valid preset when the view was never saved', () => {
    expect(loadPreferences(stored({ presetId: 'high-detail' }))).toEqual({
      ...DEFAULTS,
      presetId: 'high-detail',
    })
  })

  it('fall back to the defaults when storage cannot be read', () => {
    const storage: PreferenceStorage = {
      getItem: () => {
        throw new Error('storage is disabled')
      },
      setItem: () => {},
    }

    expect(loadPreferences(storage)).toEqual(DEFAULTS)
  })

  it('carry on when storage cannot be written', () => {
    const storage: PreferenceStorage = {
      getItem: () => null,
      setItem: () => {
        throw new Error('quota exceeded')
      },
    }

    expect(() => savePreferences(storage, CHOSEN)).not.toThrow()
  })
})
