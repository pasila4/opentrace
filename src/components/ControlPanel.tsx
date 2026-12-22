import { ChevronRight, LoaderCircle, RefreshCw, RotateCcw, TriangleAlert } from 'lucide-react'
import { useEffect, useState, type ReactNode } from 'react'

import { HelpLabel } from '@/components/HelpLabel'
import { Button } from '@/components/ui/button'
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from '@/components/ui/collapsible'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Slider } from '@/components/ui/slider'
import { Switch } from '@/components/ui/switch'
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group'
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip'
import type { TraceTuning } from '@/hooks/useTraceSettings'
import {
  ADVANCED_CONTROLS,
  controlApplies,
  controlHelpPoints,
  formatControlValue,
  MAIN_CONTROLS,
  type ChoiceControl,
  type Control,
  type RangeControl,
} from '@/lib/controls'
import { isPresetId, PRESETS } from '@/lib/presets'
import { cn } from '@/lib/utils'

interface ControlPanelProps {
  tuning: TraceTuning
  /** A trace is running. */
  busy: boolean
  /** Why the last trace failed, if it did. */
  error: string | null
  /** An image is open, so there is something to retrace. */
  canRetrace: boolean
  onRetrace: () => void
  onReset: () => void
  /** Reset has something to undo besides changed settings, such as palette edits. */
  resettable?: boolean
  /** Extra controls from other features, shown after the main controls. */
  children?: ReactNode
}

/** The tuning sidebar: preset, trace controls, advanced thresholds, Retrace and Reset. */
export function ControlPanel({ tuning, busy, error, canRetrace, onRetrace, onReset, resettable = false, children }: ControlPanelProps) {
  const preset = PRESETS.find((candidate) => candidate.id === tuning.presetId)

  return (
    <aside className="flex h-full w-72 shrink-0 flex-col border-l bg-background" aria-label="Trace settings">
      <div className="min-h-0 flex-1 space-y-5 overflow-y-auto px-4 py-4 [scrollbar-gutter:stable]">
        <section className="space-y-2">
          <HelpLabel
            label="Preset"
            tooltip="A preset is a ready-made recipe. Pick the one that matches your picture and the app sets all the controls below for you, except background removal. You can still fine-tune them afterwards."
            points={PRESETS.map(({ label, help }) => ({ term: label, text: help }))}
          />
          <Select
            value={tuning.presetId}
            onValueChange={(value) => {
              if (isPresetId(value)) tuning.selectPreset(value)
            }}
          >
            <SelectTrigger aria-label="Preset">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {PRESETS.map(({ id, label }) => (
                <SelectItem key={id} value={id}>
                  {label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <p className="text-xs leading-relaxed text-muted-foreground">
            {preset?.description}
            {tuning.modified && <span className="text-foreground"> Adjusted.</span>}
          </p>
        </section>

        <section className="space-y-4 border-t pt-4">
          {MAIN_CONTROLS.map((control) => (
            <ControlRow key={control.key} control={control} tuning={tuning} />
          ))}
          {children}
        </section>

        <Collapsible className="border-t pt-3">
          <Tooltip>
            <TooltipTrigger asChild>
              <CollapsibleTrigger className="group flex w-full items-center gap-1.5 rounded-sm py-1 text-sm font-medium text-secondary-foreground transition-colors hover:text-foreground focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring">
                {/* Keyed off `aria-expanded`: as a tooltip trigger the button carries the tooltip's `data-state`. */}
                <ChevronRight className="h-3.5 w-3.5 transition-transform group-aria-expanded:rotate-90" aria-hidden />
                Advanced
              </CollapsibleTrigger>
            </TooltipTrigger>
            <TooltipContent side="left" className="max-w-64">
              Extra fine-tuning for how the outlines of shapes are turned into curves. Most people never need to change these.
            </TooltipContent>
          </Tooltip>
          <CollapsibleContent className="space-y-4 pt-3">
            {ADVANCED_CONTROLS.map((control) => (
              <ControlRow key={control.key} control={control} tuning={tuning} />
            ))}
          </CollapsibleContent>
        </Collapsible>
      </div>

      <div className="shrink-0 space-y-3 border-t px-4 py-3">
        {error !== null && (
          <p role="alert" className="flex items-start gap-2 text-xs leading-relaxed text-destructive-text">
            <TriangleAlert className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden />
            <span>{error}</span>
          </p>
        )}
        <div className="grid grid-cols-2 gap-2">
          <Tooltip>
            <TooltipTrigger asChild>
              <Button size="sm" variant="outline" onClick={onRetrace} disabled={!canRetrace}>
                {busy ? <LoaderCircle className="animate-spin text-brand" aria-hidden /> : <RefreshCw aria-hidden />}
                {busy ? 'Tracing…' : 'Retrace'}
              </Button>
            </TooltipTrigger>
            <TooltipContent className="max-w-64">Convert the picture again from the beginning with the settings shown above.</TooltipContent>
          </Tooltip>
          <Tooltip>
            <TooltipTrigger asChild>
              <Button size="sm" variant="outline" onClick={onReset} disabled={!tuning.modified && !resettable}>
                <RotateCcw aria-hidden />
                Reset
              </Button>
            </TooltipTrigger>
            <TooltipContent className="max-w-64">Undo your changes: every control goes back to what the chosen preset started with, and your colour changes in the palette are cleared. Background removal stays as it is.</TooltipContent>
          </Tooltip>
        </div>
        <span className="sr-only" role="status">
          {busy ? 'Tracing' : ''}
        </span>
      </div>
    </aside>
  )
}

function ControlRow({ control, tuning }: { control: Control; tuning: TraceTuning }) {
  return control.kind === 'choice' ? (
    <ChoiceRow control={control} tuning={tuning} />
  ) : (
    <RangeRow control={control} tuning={tuning} />
  )
}

function ChoiceRow({ control, tuning }: { control: ChoiceControl; tuning: TraceTuning }) {
  const options: ChoiceControl['options'] = control.options
  return (
    <div className="space-y-2">
      <HelpLabel label={control.label} tooltip={control.tooltip} points={controlHelpPoints(control)} />
      <ToggleGroup
        type="single"
        variant="outline"
        size="sm"
        aria-label={control.label}
        className="grid auto-cols-fr grid-flow-col gap-1"
        value={tuning.settings[control.key]}
        onValueChange={(value) => {
          // Radix reports '' when the active item is clicked again; one option always stays chosen.
          const chosen = options.find((option) => option.value === value)
          if (chosen !== undefined) tuning.setSetting(control.key, chosen.value)
        }}
      >
        {options.map((option) => (
          <Tooltip key={option.value}>
            <TooltipTrigger asChild>
              <ToggleGroupItem
                value={option.value}
                className="w-full text-xs"
              >
                {option.label}
              </ToggleGroupItem>
            </TooltipTrigger>
            <TooltipContent side="bottom" className="max-w-64">
              {option.tooltip}
            </TooltipContent>
          </Tooltip>
        ))}
      </ToggleGroup>
    </div>
  )
}

function RangeRow({ control, tuning }: { control: RangeControl; tuning: TraceTuning }) {
  const value = tuning.settings[control.key]
  const applies = controlApplies(control, tuning.settings)
  const canBeOff = control.offValue !== undefined
  // Remembers where the slider stood while the setting is switched off.
  const [lastOn, setLastOn] = useState(value ?? control.offValue ?? control.min)
  useEffect(() => {
    if (value !== null) setLastOn(value)
  }, [value])
  const shown = value ?? lastOn

  return (
    <div className={cn('space-y-2', !applies && 'opacity-50')}>
      <div className="flex items-center gap-2">
        <HelpLabel label={control.label} tooltip={control.tooltip} points={controlHelpPoints(control)} tip={control.tip} />
        <span className="ml-auto font-mono text-xs tabular-nums text-muted-foreground">
          {applies ? formatControlValue(control, value) : control.appliesWhen?.hint}
        </span>
        {canBeOff && (
          <Switch
            aria-label={`Limit ${control.label.toLowerCase()}`}
            checked={value !== null}
            disabled={!applies}
            onCheckedChange={(on) => tuning.setSetting(control.key, on ? lastOn : null)}
          />
        )}
      </div>
      <Slider
        aria-label={control.label}
        min={control.min}
        max={control.max}
        step={control.step}
        value={[shown]}
        disabled={!applies || value === null}
        className={cn(value === null && 'opacity-40')}
        onValueChange={([next]) => {
          if (next !== undefined) tuning.setSetting(control.key, next)
        }}
      />
    </div>
  )
}
