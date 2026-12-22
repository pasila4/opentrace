import { ChevronRight, CircleHelp, LoaderCircle, RefreshCw, RotateCcw, TriangleAlert } from 'lucide-react'
import { useEffect, useState, type ReactNode } from 'react'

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
    <aside className="flex h-full w-80 shrink-0 flex-col border-l bg-background" aria-label="Trace settings">
      <div className="min-h-0 flex-1 space-y-5 overflow-y-auto px-4 py-4">
        <section className="space-y-2">
          <HelpLabel label="Preset" tooltip="A starting point for the kind of image you are tracing. Choosing one sets every control below." />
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
              Fine-tuning for how outlines are turned into curves. The defaults suit most logos.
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
            <TooltipContent className="max-w-64">Trace the image again from scratch with these settings.</TooltipContent>
          </Tooltip>
          <Tooltip>
            <TooltipTrigger asChild>
              <Button size="sm" variant="outline" onClick={onReset} disabled={!tuning.modified && !resettable}>
                <RotateCcw aria-hidden />
                Reset
              </Button>
            </TooltipTrigger>
            <TooltipContent className="max-w-64">Put every control back to this preset's defaults and clear the palette edits.</TooltipContent>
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

/** A control's name; hovering or focusing it explains the control in plain language. */
function HelpLabel({ label, tooltip, className }: { label: string; tooltip: string; className?: string }) {
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <button
          type="button"
          className={cn(
            'flex cursor-help items-center gap-1.5 rounded-sm text-sm font-medium focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring',
            className,
          )}
        >
          {label}
          <CircleHelp className="h-3.5 w-3.5 text-muted-foreground" aria-hidden />
          <span className="sr-only">: {tooltip}</span>
        </button>
      </TooltipTrigger>
      <TooltipContent side="left" className="max-w-64 leading-relaxed">
        {tooltip}
      </TooltipContent>
    </Tooltip>
  )
}

function ChoiceRow({ control, tuning }: { control: ChoiceControl; tuning: TraceTuning }) {
  const options: ChoiceControl['options'] = control.options
  return (
    <div className="space-y-2">
      <HelpLabel label={control.label} tooltip={control.tooltip} />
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
        <HelpLabel label={control.label} tooltip={control.tooltip} />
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
