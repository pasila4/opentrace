import { describe, expect, it } from 'vitest'

import {
  ADVANCED_CONTROLS,
  controlApplies,
  formatControlValue,
  MAIN_CONTROLS,
  type Control,
  type RangeControl,
} from '@/lib/controls'
import { PRESETS, presetSettings } from '@/lib/presets'
import { CANVA_LOGO_SETTINGS, type TraceSettings } from '@/lib/settings'

const range = (controls: readonly Control[], key: keyof TraceSettings) =>
  controls.find((control): control is RangeControl => control.kind === 'range' && control.key === key)

describe('control definitions', () => {
  it('lists the main controls in panel order', () => {
    expect(MAIN_CONTROLS.map((control) => control.key)).toEqual([
      'colorMode',
      'layering',
      'curveFitting',
      'maxColors',
      'filterSpeckle',
      'colorPrecision',
      'layerDifference',
      'simplify',
      'pathPrecision',
    ])
  })

  it('keeps the three curve thresholds in the advanced section', () => {
    expect(ADVANCED_CONTROLS.map((control) => control.key)).toEqual([
      'cornerThreshold',
      'segmentLength',
      'spliceThreshold',
    ])
  })

  it('offers the ranges the spec gives', () => {
    const limits = [...MAIN_CONTROLS, ...ADVANCED_CONTROLS]
      .filter((control) => control.kind === 'range')
      .map(({ key, min, max, offValue }) => ({ key, min, max, canBeOff: offValue !== undefined }))

    expect(limits).toEqual([
      { key: 'maxColors', min: 2, max: 16, canBeOff: true },
      { key: 'filterSpeckle', min: 0, max: 16, canBeOff: false },
      { key: 'colorPrecision', min: 1, max: 8, canBeOff: false },
      { key: 'layerDifference', min: 0, max: 255, canBeOff: false },
      { key: 'simplify', min: 0.5, max: 3, canBeOff: true },
      { key: 'pathPrecision', min: 1, max: 8, canBeOff: false },
      { key: 'cornerThreshold', min: 0, max: 180, canBeOff: false },
      { key: 'segmentLength', min: 3.5, max: 10, canBeOff: false },
      { key: 'spliceThreshold', min: 0, max: 180, canBeOff: false },
    ])
  })

  it('offers every colour, layering and curve option', () => {
    const options = MAIN_CONTROLS.filter((control) => control.kind === 'choice').map((control) =>
      control.options.map((option) => option.value),
    )

    expect(options).toEqual([
      ['color', 'bw'],
      ['cutout', 'stacked'],
      ['spline', 'polygon', 'pixel'],
    ])
  })

  it('gives every control and every option a tooltip in full sentences', () => {
    for (const control of [...MAIN_CONTROLS, ...ADVANCED_CONTROLS]) {
      expect(control.tooltip, control.key).toMatch(/^[A-Z].{20,}\.$/)
      if (control.kind === 'choice') {
        for (const option of control.options) {
          expect(option.tooltip, `${control.key}.${option.value}`).toMatch(/^[A-Z].{10,}\.$/)
        }
      }
    }
  })

  it('can reach every preset value on its slider', () => {
    for (const { id } of PRESETS) {
      const settings = presetSettings(id)
      for (const control of [...MAIN_CONTROLS, ...ADVANCED_CONTROLS]) {
        if (control.kind !== 'range') continue
        const value = settings[control.key]
        if (value === null) {
          expect(control.offValue, `${id}.${control.key}`).toBeDefined()
          continue
        }
        expect(value, `${id}.${control.key}`).toBeGreaterThanOrEqual(control.min)
        expect(value, `${id}.${control.key}`).toBeLessThanOrEqual(control.max)
        const steps = (value - control.min) / control.step
        expect(Math.abs(steps - Math.round(steps)), `${id}.${control.key}`).toBeLessThan(1e-9)
      }
    }
  })
})

describe('controlApplies', () => {
  const bw: TraceSettings = { ...CANVA_LOGO_SETTINGS, colorMode: 'bw' }
  const polygon: TraceSettings = { ...CANVA_LOGO_SETTINGS, curveFitting: 'polygon' }
  const applying = (settings: TraceSettings) =>
    [...MAIN_CONTROLS, ...ADVANCED_CONTROLS]
      .filter((control) => !controlApplies(control, settings))
      .map((control) => control.key)

  it('uses every control for a colour trace with smooth curves', () => {
    expect(applying(CANVA_LOGO_SETTINGS)).toEqual([])
  })

  it('sets the colour controls aside in black and white', () => {
    expect(applying(bw)).toEqual(['maxColors', 'colorPrecision', 'layerDifference'])
  })

  it('sets simplify aside unless curves are smooth', () => {
    expect(applying(polygon)).toEqual(['simplify'])
  })
})

describe('formatControlValue', () => {
  it('shows whole numbers, decimals to the step, units and Off', () => {
    expect(formatControlValue(range(MAIN_CONTROLS, 'filterSpeckle')!, 4)).toBe('4 px')
    expect(formatControlValue(range(MAIN_CONTROLS, 'maxColors')!, null)).toBe('Off')
    expect(formatControlValue(range(MAIN_CONTROLS, 'maxColors')!, 5)).toBe('5')
    expect(formatControlValue(range(MAIN_CONTROLS, 'simplify')!, 1)).toBe('1.0 px')
    expect(formatControlValue(range(ADVANCED_CONTROLS, 'cornerThreshold')!, 60)).toBe('60°')
    expect(formatControlValue(range(ADVANCED_CONTROLS, 'segmentLength')!, 4)).toBe('4.0')
  })
})
