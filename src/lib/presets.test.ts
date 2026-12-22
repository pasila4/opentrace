import { describe, expect, it } from 'vitest'

import {
  DEFAULT_PRESET_ID,
  initialTuning,
  isModified,
  PRESETS,
  presetSettings,
  tuningReducer,
} from '@/lib/presets'
import { CANVA_LOGO_SETTINGS } from '@/lib/settings'

describe('presets', () => {
  it('offers the four presets in order, Canva Logo first and default', () => {
    expect(PRESETS.map((preset) => preset.label)).toEqual([
      'Canva Logo',
      'Monochrome / Flat Icon',
      'Geometric / Straight Edges',
      'High Detail / Illustration',
    ])
    expect(DEFAULT_PRESET_ID).toBe('canva-logo')
    expect(presetSettings('canva-logo')).toEqual(CANVA_LOGO_SETTINGS)
  })

  it('gives each preset its defining settings', () => {
    expect(presetSettings('monochrome').colorMode).toBe('bw')
    expect(presetSettings('geometric').curveFitting).toBe('polygon')
    expect(presetSettings('high-detail')).toMatchObject({ layering: 'stacked', maxColors: null })
  })

  it('starts every preset from the advanced defaults', () => {
    for (const { id } of PRESETS) {
      expect(presetSettings(id)).toMatchObject({
        pathPrecision: 2,
        cornerThreshold: 60,
        segmentLength: 4,
        spliceThreshold: 45,
      })
    }
  })
})

describe('tuning', () => {
  it('starts on the Canva Logo preset unless told otherwise', () => {
    expect(initialTuning()).toEqual({ presetId: 'canva-logo', settings: CANVA_LOGO_SETTINGS })
    expect(initialTuning('monochrome').settings.colorMode).toBe('bw')
  })

  it('changes one setting and leaves the rest and the preset alone', () => {
    const tuned = tuningReducer(initialTuning(), { type: 'set', key: 'filterSpeckle', value: 9 })

    expect(tuned).toEqual({
      presetId: 'canva-logo',
      settings: { ...CANVA_LOGO_SETTINGS, filterSpeckle: 9 },
    })
  })

  it('replaces every setting when a preset is chosen', () => {
    let tuning = tuningReducer(initialTuning(), { type: 'set', key: 'cornerThreshold', value: 120 })
    tuning = tuningReducer(tuning, { type: 'set', key: 'simplify', value: 1.5 })

    tuning = tuningReducer(tuning, { type: 'selectPreset', presetId: 'high-detail' })

    expect(tuning).toEqual({ presetId: 'high-detail', settings: presetSettings('high-detail') })
  })

  it('resets to the defaults of the current preset, not the first one', () => {
    let tuning = tuningReducer(initialTuning(), { type: 'selectPreset', presetId: 'geometric' })
    tuning = tuningReducer(tuning, { type: 'set', key: 'curveFitting', value: 'spline' })
    tuning = tuningReducer(tuning, { type: 'set', key: 'maxColors', value: null })

    tuning = tuningReducer(tuning, { type: 'reset' })

    expect(tuning).toEqual({ presetId: 'geometric', settings: presetSettings('geometric') })
  })

  it('treats the 2x upscale like any other setting: off in every preset, cleared by a preset and by Reset', () => {
    for (const { id } of PRESETS) expect(presetSettings(id).upscale).toBe(false)

    const upscaled = tuningReducer(initialTuning(), { type: 'set', key: 'upscale', value: true })
    expect(upscaled.settings.upscale).toBe(true)
    expect(isModified(upscaled)).toBe(true)
    expect(tuningReducer(upscaled, { type: 'reset' }).settings.upscale).toBe(false)
    expect(tuningReducer(upscaled, { type: 'selectPreset', presetId: 'geometric' }).settings.upscale).toBe(false)
  })

  it('leaves background removal alone: it belongs to no preset, so a preset and Reset keep it and it never counts as adjusted', () => {
    let tuning = tuningReducer(initialTuning(), { type: 'set', key: 'removeBackground', value: true })
    tuning = tuningReducer(tuning, { type: 'set', key: 'removeEnclosed', value: true })
    tuning = tuningReducer(tuning, { type: 'set', key: 'backgroundTolerance', value: 12 })
    const removal = { removeBackground: true, removeEnclosed: true, backgroundTolerance: 12 }

    expect(isModified(tuning)).toBe(false)
    expect(tuningReducer(tuning, { type: 'selectPreset', presetId: 'monochrome' })).toEqual({
      presetId: 'monochrome',
      settings: { ...presetSettings('monochrome'), ...removal },
    })
    const adjusted = tuningReducer(tuning, { type: 'set', key: 'filterSpeckle', value: 9 })
    expect(isModified(adjusted)).toBe(true)
    expect(tuningReducer(adjusted, { type: 'reset' })).toEqual({
      presetId: 'canva-logo',
      settings: { ...CANVA_LOGO_SETTINGS, ...removal },
    })
  })

  it('starts with background removal on when told to, and still unadjusted', () => {
    const tuning = initialTuning('geometric', { removeBackground: true })

    expect(tuning.settings).toEqual({ ...presetSettings('geometric'), removeBackground: true })
    expect(isModified(tuning)).toBe(false)
  })

  it('keeps the very same settings object when a setting is set to the value it already has', () => {
    const tuning = initialTuning()

    const same = tuningReducer(tuning, { type: 'set', key: 'upscale', value: false })

    expect(same.settings).toBe(tuning.settings)
    expect(same).toBe(tuning)
  })

  it('knows when the settings have moved away from the preset', () => {
    const untouched = initialTuning()
    const moved = tuningReducer(untouched, { type: 'set', key: 'maxColors', value: 8 })
    const movedBack = tuningReducer(moved, { type: 'set', key: 'maxColors', value: 5 })

    expect(isModified(untouched)).toBe(false)
    expect(isModified(moved)).toBe(true)
    expect(isModified(movedBack)).toBe(false)
  })

  it('never hands out a preset object that a later edit could change', () => {
    const tuning = initialTuning('monochrome')
    tuningReducer(tuning, { type: 'set', key: 'filterSpeckle', value: 0 })

    expect(presetSettings('monochrome').filterSpeckle).toBe(4)
    expect(tuning.settings.filterSpeckle).toBe(4)
  })
})
