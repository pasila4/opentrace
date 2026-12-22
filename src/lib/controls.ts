/** What the control panel shows for each setting: its label, plain-language tooltip and limits. */
import type { HelpPoint } from '@/components/HelpLabel'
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
  /** What moving the slider down does. */
  lower?: string
  /** What moving the slider up does. */
  higher?: string
  /** A closing piece of advice. */
  tip?: string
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
    tooltip: 'Choose whether the result keeps the colours of your picture or becomes one plain black shape.',
    options: [
      { value: 'color', label: 'Colour', tooltip: 'Keeps the colours of your picture. Choose this for most logos.' },
      {
        value: 'bw',
        label: 'B&W',
        tooltip:
          'Black and white. Dark parts turn into solid black and light parts are left empty. Choose this for icons, stamps and signatures. A pale logo on a see-through background is kept as its whole shape.',
      },
    ],
  },
  {
    kind: 'choice',
    key: 'layering',
    label: 'Layering',
    tooltip:
      'How the coloured shapes are arranged in the finished file. Both look the same at first; the difference shows when you edit the file later.',
    options: [
      {
        value: 'cutout',
        label: 'Cutout',
        tooltip:
          'Shapes fit side by side like jigsaw pieces and never overlap. Best when you want to recolour or move pieces afterwards.',
      },
      {
        value: 'stacked',
        label: 'Stacked',
        tooltip:
          'Shapes lie on top of each other like sheets of cut paper. This hides thin gaps between colours, but single pieces are harder to edit.',
      },
    ],
  },
  {
    kind: 'choice',
    key: 'curveFitting',
    label: 'Curve fitting',
    tooltip: 'How the edges of the shapes are drawn.',
    options: [
      { value: 'spline', label: 'Smooth', tooltip: 'Soft, flowing curves. Best for most logos.' },
      {
        value: 'polygon',
        label: 'Straight',
        tooltip: 'Only straight lines and sharp corners. Best for angular designs made of triangles, squares and stripes.',
      },
      {
        value: 'pixel',
        label: 'Pixel',
        tooltip: 'Copies every tiny square of the picture exactly. Only for pixel art, the blocky style of old video games.',
      },
    ],
  },
  {
    kind: 'range',
    key: 'maxColors',
    label: 'Max colours',
    tooltip: 'The most colours the result is allowed to use. Shades that look alike are joined into one colour to fit.',
    lower: 'A simpler, cleaner picture that is easy to recolour. Soft shading is lost.',
    higher: 'Closer to the original picture, but harder to recolour.',
    tip: 'Canva only lets you change the colours when there are five or fewer. Switch this off to keep every colour.',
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
    tooltip:
      'Removes tiny dots and specks, which are usually dirt or blur in the picture and not part of the logo. The number is the size of the specks in pixels, the tiny squares every picture is made of.',
    lower: 'Keeps tiny details such as small dots and thin letters, but also keeps dirt.',
    higher: 'Cleans away more specks, but may erase small details too.',
    tip: 'Raise it if you see stray dots. Lower it if small parts of your logo go missing.',
    min: 0,
    max: 16,
    step: 1,
    unit: ' px',
  },
  {
    kind: 'range',
    key: 'colorPrecision',
    label: 'Colour precision',
    tooltip: 'How carefully the app tells similar colours apart.',
    lower: 'Shades that are close, such as two nearly equal blues, count as one colour. The result is cleaner.',
    higher: 'Even slightly different shades are kept apart. The result is closer to the picture but busier.',
    min: 1,
    max: 8,
    step: 1,
    appliesWhen: COLOUR_ONLY,
  },
  {
    kind: 'range',
    key: 'layerDifference',
    label: 'Layer difference',
    tooltip:
      'How different two shades must be before they become separate shapes. It matters most where one colour fades slowly into another.',
    lower: 'A fade is cut into many thin bands. It looks smoother but has many more shapes.',
    higher: 'A fade is cut into a few wide bands. It is simpler but looks more striped.',
    min: 0,
    max: 255,
    step: 1,
    appliesWhen: COLOUR_ONLY,
  },
  {
    kind: 'range',
    key: 'simplify',
    label: 'Simplify',
    tooltip:
      'Irons out the outlines so they are made of fewer points. The number is how far, in pixels, an outline may move away from the original.',
    lower: 'Outlines stay very close to the picture.',
    higher: 'Outlines are smoother and the file is smaller, but small details may be rounded away.',
    tip: 'Off keeps the outlines exactly as traced. Switch it on to remove small wobbles or shrink the file.',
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
    tooltip: 'How exactly the positions of the shapes are written in the file: the number of digits after the decimal point.',
    lower: 'A smaller file, but shapes may shift by a hair.',
    higher: 'Exact shapes, but a bigger file.',
    tip: '2 is right for almost every logo.',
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
    tooltip: 'Decides which turns in an outline stay sharp corners and which become rounded bends. Measured in degrees.',
    lower: 'More turns stay as sharp corners.',
    higher: 'More turns are rounded off. Only the sharpest stay corners.',
    min: 0,
    max: 180,
    step: 1,
    unit: '°',
  },
  {
    kind: 'range',
    key: 'segmentLength',
    label: 'Segment length',
    tooltip: 'An outline is drawn as many short pieces joined together. This is how long each piece may be.',
    lower: 'Short pieces follow the picture closely, with more points and a bigger file.',
    higher: 'Long pieces are smoother and simpler, but may cut across small details.',
    min: 3.5,
    max: 10,
    step: 0.5,
  },
  {
    kind: 'range',
    key: 'spliceThreshold',
    label: 'Splice threshold',
    tooltip: 'How much a curve may bend before the app cuts it into two separate curves. Measured in degrees.',
    lower: 'Curves are cut more often, so tight bends are followed better, with more points.',
    higher: 'Long sweeping curves stay in one piece. They are smoother but follow the picture less closely.',
    min: 0,
    max: 180,
    step: 1,
    unit: '°',
  },
]

/** The named lines of a control's help: its options, or what a lower and a higher value do. */
export function controlHelpPoints(control: ChoiceControl | RangeControl): HelpPoint[] {
  if (control.kind === 'choice') {
    return control.options.map((option) => ({ term: option.label, text: option.tooltip }))
  }
  return [
    ...(control.lower === undefined ? [] : [{ term: 'Lower', text: control.lower }]),
    ...(control.higher === undefined ? [] : [{ term: 'Higher', text: control.higher }]),
  ]
}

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
