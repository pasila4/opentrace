import { Columns2, Image, Maximize, Moon, Pipette, Spline, SquareSplitHorizontal, Sun } from 'lucide-react'
import type { ReactNode } from 'react'

import { Button } from '@/components/ui/button'
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group'
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip'
import { cn } from '@/lib/utils'
import {
  backgroundStyle,
  isBackgroundKind,
  isViewMode,
  withBackgroundKind,
  withCustomColor,
  withMode,
  type BackgroundKind,
  type ViewMode,
  type ViewPrefs,
} from '@/lib/viewPrefs'

interface ViewportToolbarProps {
  prefs: ViewPrefs
  onPrefsChange: (prefs: ViewPrefs) => void
  /** The current zoom as text, such as `100%`. */
  zoom: string
  onFit: () => void
  onActualSize: () => void
}

const MODES: { value: ViewMode; label: string; hint: string; icon: ReactNode }[] = [
  {
    value: 'split',
    label: 'Split view',
    hint: 'Split: your original picture on the left, the traced result on the right. Drag the line to compare them.',
    icon: <SquareSplitHorizontal aria-hidden />,
  },
  {
    value: 'side-by-side',
    label: 'Side-by-side view',
    hint: 'Side by side: your original picture and the traced result next to each other',
    icon: <Columns2 aria-hidden />,
  },
  { value: 'svg', label: 'SVG only view', hint: 'Result only: just the traced result, as it will be saved', icon: <Image aria-hidden /> },
  {
    value: 'outline',
    label: 'Outline view',
    hint: 'Outline: only the edges of the shapes, without colour, to check how clean the lines are',
    icon: <Spline aria-hidden />,
  },
]

const CHECKER_SWATCH = backgroundStyle({ kind: 'checkerboard', customColor: '' })

const BACKGROUNDS: { value: BackgroundKind; label: string; hint: string; icon: ReactNode }[] = [
  {
    value: 'checkerboard',
    label: 'Checkerboard background',
    hint: 'Grey squares mark the see-through parts of the result. They are not saved in the file.',
    icon: (
      <span
        aria-hidden
        className="h-4 w-4 rounded-sm border border-foreground/30"
        style={{ ...CHECKER_SWATCH, backgroundSize: '8px 8px' }}
      />
    ),
  },
  { value: 'dark', label: 'Dark background', hint: 'Shows the result on a dark surface, to check light logos', icon: <Moon aria-hidden /> },
  { value: 'light', label: 'Light background', hint: 'Shows the result on a white surface', icon: <Sun aria-hidden /> },
  { value: 'custom', label: 'Custom colour background', hint: 'Shows the result on a colour you choose, such as your brand colour', icon: <Pipette aria-hidden /> },
]

/** View mode, canvas background and zoom controls above the viewport. */
export function ViewportToolbar({ prefs, onPrefsChange, zoom, onFit, onActualSize }: ViewportToolbarProps) {
  const { background } = prefs
  return (
    <div className="flex h-10 shrink-0 items-center gap-3 border-b bg-background px-3">
      <ToggleGroup
        type="single"
        size="sm"
        aria-label="View mode"
        value={prefs.mode}
        onValueChange={(value) => {
          // Radix reports an empty value when the active item is clicked again: keep the mode.
          if (isViewMode(value)) onPrefsChange(withMode(prefs, value))
        }}
      >
        {MODES.map((mode) => (
          <Tooltip key={mode.value}>
            <TooltipTrigger asChild>
              <ToggleGroupItem value={mode.value} aria-label={mode.label}>
                {mode.icon}
              </ToggleGroupItem>
            </TooltipTrigger>
            <TooltipContent className="max-w-64 leading-relaxed">{mode.hint}</TooltipContent>
          </Tooltip>
        ))}
      </ToggleGroup>

      <div className="h-5 w-px bg-border" aria-hidden />

      <ToggleGroup
        type="single"
        size="sm"
        aria-label="Canvas background"
        value={background.kind}
        onValueChange={(value) => {
          if (isBackgroundKind(value)) onPrefsChange(withBackgroundKind(prefs, value))
        }}
      >
        {BACKGROUNDS.map((option) => (
          <Tooltip key={option.value}>
            <TooltipTrigger asChild>
              <ToggleGroupItem value={option.value} aria-label={option.label}>
                {option.icon}
              </ToggleGroupItem>
            </TooltipTrigger>
            <TooltipContent className="max-w-64 leading-relaxed">{option.hint}</TooltipContent>
          </Tooltip>
        ))}
      </ToggleGroup>
      <Tooltip>
        <TooltipTrigger asChild>
          <input
            type="color"
            aria-label="Custom background colour"
            value={background.customColor}
            onChange={(event) => onPrefsChange(withCustomColor(prefs, event.target.value))}
            className={cn(
              'h-6 w-7 cursor-pointer rounded border border-input bg-transparent p-0.5',
              'focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring',
              background.kind === 'custom' && 'border-brand',
            )}
          />
        </TooltipTrigger>
        <TooltipContent>Choose the colour shown behind the result. It is only for viewing and is not saved.</TooltipContent>
      </Tooltip>

      <div className="ml-auto flex items-center gap-1">
        <span className="w-14 text-right font-mono text-xs text-muted-foreground" aria-label="Zoom">
          {zoom}
        </span>
        <Tooltip>
          <TooltipTrigger asChild>
            <Button variant="ghost" size="sm" onClick={onFit}>
              <Maximize aria-hidden />
              Fit
            </Button>
          </TooltipTrigger>
          <TooltipContent>Fit the whole image on screen</TooltipContent>
        </Tooltip>
        <Tooltip>
          <TooltipTrigger asChild>
            <Button variant="ghost" size="sm" className="font-mono" onClick={onActualSize}>
              100%
            </Button>
          </TooltipTrigger>
          <TooltipContent>Show the image at its actual size</TooltipContent>
        </Tooltip>
      </div>
    </div>
  )
}
