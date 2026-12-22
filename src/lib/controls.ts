/** What the control panel shows for each setting: its label, plain-language tooltip and limits. */
import type { TraceSettings } from '@/lib/settings'

type KeysOfType<T> = {
  [K in keyof TraceSettings]: TraceSettings[K] extends T ? K : never
}[keyof TraceSettings]

/** Settings chosen from a short list. */
export type ChoiceKey = KeysOfType<string>
/** Numeric settings, including the two that can be switched off (`null`). */
export type RangeKey = KeysOfType<number | null>

export interface ChoiceOption<V extends string = string> {
  value: V
  label: string
  tooltip: string
}

export interface ChoiceControl<K extends ChoiceKey = ChoiceKey> {
  kind: 'choice'
  key: K
  label: string
  tooltip: string
  options: readonly ChoiceOption<TraceSettings[K]>[]
}

export interface RangeControl {
  kind: 'range'
  key: RangeKey
  label: string
  tooltip: string
  min: number
  max: number
  step: number
  /** Written after the number, such as ` px` or `°`. */
  unit?: string
  /** Present when the setting can be switched off: the value it takes when switched back on. */
  offValue?: number
  /** The setting only matters when this holds; otherwise the control is set aside. */
  appliesWhen?: { test: (settings: TraceSettings) => boolean; hint: string }
}

export type Control =
  | { [K in ChoiceKey]: ChoiceControl<K> }[ChoiceKey]
  | RangeControl

const COLOUR_ONLY = {
  test: (settings: TraceSettings) => settings.colorMode === 'color',
  hint: 'Colour mode only',
}

const SMOOTH_ONLY = {
  test: (settings: TraceSettings) => settings.curveFitting === 'spline',
  hint: 'Smooth curves only',
}

export const MAIN_CONTROLS: readonly Control[] = [
  {
    kind: 'choice',
    key: 'colorMode',
    label: 'Colour mode',
    tooltip: 'Trace the image in full colour, or as a single black shape.',
    options: [
      { value: 'color', label: 'Colour', tooltip: 'Keeps the colours of the image.' },
      { value: 'bw', label: 'B&W', tooltip: 'Dark areas become black shapes and light areas are left empty. A mostly light logo on a transparent background is traced as its whole silhouette.' },
    ],
  },
  {
    kind: 'choice',
    key: 'layering',
    label: 'Layering',
    tooltip: 'How shapes sit together: side by side like a jigsaw, or stacked on top of each other.',
    options: [
      {
        value: 'cutout',
        label: 'Cutout',
        tooltip: 'Shapes never overlap, so each one can be recoloured or moved on its own.',
      },
      {
        value: 'stacked',
        label: 'Stacked',
        tooltip: 'Shapes are painted on top of larger ones, which hides hairline gaps between colours.',
      },
    ],
  },
  {
    kind: 'choice',
    key: 'curveFitting',
    label: 'Curve fitting',
    tooltip: 'How outlines are drawn: smooth curves, straight edges, or exact pixel steps.',
    options: [
      { value: 'spline', label: 'Smooth', tooltip: 'Flowing curves, best for most logos.' },
      { value: 'polygon', label: 'Straight', tooltip: 'Straight lines only, for angular artwork.' },
      { value: 'pixel', label: 'Pixel', tooltip: 'Follows every pixel edge exactly, for pixel art.' },
    ],
  },
  {
    kind: 'range',
    key: 'maxColors',
    label: 'Max colours',
    tooltip: 'The most colours the result may use. Fewer colours are easier to recolour; Canva edits up to five.',
    min: 2,
    max: 16,
    step: 1,
    offValue: 5,
    appliesWhen: COLOUR_ONLY,
  },
  {
    kind: 'range',
    key: 'filterSpeckle',
    label: 'Filter speckle',
    tooltip: 'Removes specks smaller than this many pixels across. Raise it to clean up noisy or compressed images.',
    min: 0,
    max: 16,
    step: 1,
    unit: ' px',
  },
  {
    kind: 'range',
    key: 'colorPrecision',
    label: 'Colour precision',
    tooltip: 'How closely colours are told apart. Lower values treat near-identical shades as one colour.',
    min: 1,
    max: 8,
    step: 1,
    appliesWhen: COLOUR_ONLY,
  },
  {
    kind: 'range',
    key: 'layerDifference',
    label: 'Layer difference',
    tooltip: 'How different two shades must be to become separate shapes. Higher values split gradients into fewer steps.',
    min: 0,
    max: 255,
    step: 1,
    appliesWhen: COLOUR_ONLY,
  },
  {
    kind: 'range',
    key: 'simplify',
    label: 'Simplify',
    tooltip: 'Lets curves drift up to this far from the original so they need fewer points and the file is smaller.',
    min: 0.5,
    max: 3,
    step: 0.1,
    unit: ' px',
    offValue: 1,
    appliesWhen: SMOOTH_ONLY,
  },
  {
    kind: 'range',
    key: 'pathPrecision',
    label: 'Path precision',
    tooltip: 'Decimal places kept in coordinates. Fewer makes a smaller file; more keeps shapes exact.',
    min: 1,
    max: 8,
    step: 1,
  },
]

export const ADVANCED_CONTROLS: readonly Control[] = [
  {
    kind: 'range',
    key: 'cornerThreshold',
    label: 'Corner threshold',
    tooltip: 'How sharp a turn must be to stay a corner. Lower keeps more corners; higher rounds more of them off.',
    min: 0,
    max: 180,
    step: 1,
    unit: '°',
  },
  {
    kind: 'range',
    key: 'segmentLength',
    label: 'Segment length',
    tooltip: 'The longest stretch of outline fitted in one piece. Shorter follows the image more closely with more points.',
    min: 3.5,
    max: 10,
    step: 0.5,
  },
  {
    kind: 'range',
    key: 'spliceThreshold',
    label: 'Splice threshold',
    tooltip: 'How much a curve may bend before it is split into two. Lower gives more, tighter curve pieces.',
    min: 0,
    max: 180,
    step: 1,
    unit: '°',
  },
]

/** Whether the setting behind `control` has any effect with the other settings as they are. */
export function controlApplies(control: Control, settings: TraceSettings): boolean {
  return control.kind !== 'range' || control.appliesWhen === undefined || control.appliesWhen.test(settings)
}

/** The readout beside a slider. */
export function formatControlValue(control: RangeControl, value: number | null): string {
  if (value === null) return 'Off'
  const decimals = Number.isInteger(control.step) ? 0 : 1
  return `${value.toFixed(decimals)}${control.unit ?? ''}`
}
