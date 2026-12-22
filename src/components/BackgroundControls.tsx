import { useEffect, useState } from 'react'

import { HelpLabel } from '@/components/HelpLabel'
import { Button } from '@/components/ui/button'
import { Slider } from '@/components/ui/slider'
import { Switch } from '@/components/ui/switch'
import type { BackgroundOutcome } from '@/lib/api'
import type { RemovalSettings } from '@/lib/presets'
import type { TraceSettings } from '@/lib/settings'

interface BackgroundControlsProps {
  settings: RemovalSettings
  /** What removal did in the trace on screen; `null` while no image is traced. */
  outcome: BackgroundOutcome | null
  onChange: <K extends keyof TraceSettings>(key: K, value: TraceSettings[K]) => void
}

const REMOVE_LABEL = 'Remove background'
const ENCLOSED_LABEL = 'Also remove enclosed areas'
const TOLERANCE_LABEL = 'Tolerance'

/** The largest tolerance the backend accepts. Mirrors `MAX_TOLERANCE` in `src-tauri/src/background.rs`. */
const MAX_TOLERANCE = 64

/** Background removal: the switch, and while it is on, the enclosed-areas switch and the tolerance. */
export function BackgroundControls({ settings, outcome, onChange }: BackgroundControlsProps) {
  const chosen = settings.backgroundTolerance
  // The tolerance the last removal used. Until the user chooses one, the slider stands there.
  const [used, setUsed] = useState<number | null>(null)
  useEffect(() => {
    if (outcome?.status === 'removed') setUsed(outcome.tolerance)
  }, [outcome])

  return (
    <div className="space-y-4">
      <div className="space-y-1.5">
        <div className="flex items-center gap-2">
          <HelpLabel
            label={REMOVE_LABEL}
            tooltip="Clears a flat, single-colour backdrop before tracing, so the SVG holds only the logo. Works on plain backdrops, not on photos or gradients."
          />
          <Switch
            aria-label={REMOVE_LABEL}
            className="ml-auto"
            checked={settings.removeBackground}
            onCheckedChange={(on) => onChange('removeBackground', on)}
          />
        </div>
        {/* Present for as long as the switch is on, so that a screen reader announces each change of its text. */}
        {settings.removeBackground && (
          <p role="status" aria-label="Background removal" className="min-h-4 text-xs text-muted-foreground">
            <RemovalStatus outcome={outcome} />
          </p>
        )}
      </div>
      {settings.removeBackground && (
        <>
          <div className="flex items-center gap-2">
            <HelpLabel
              label={ENCLOSED_LABEL}
              tooltip="Also clears backdrop-coloured areas the logo surrounds, such as the inside of an O. Leave it off when those areas are part of the logo."
            />
            <Switch
              aria-label={ENCLOSED_LABEL}
              className="ml-auto"
              checked={settings.removeEnclosed}
              onCheckedChange={(on) => onChange('removeEnclosed', on)}
            />
          </div>
          <div className="space-y-2">
            <div className="flex items-center gap-2">
              <HelpLabel
                label={TOLERANCE_LABEL}
                tooltip="How far a colour may be from the backdrop and still be removed. It is measured from the image. Raise it if specks of backdrop remain; lower it if pale parts of the logo disappear."
              />
              <span className="ml-auto font-mono text-xs tabular-nums text-muted-foreground">
                {chosen ?? (used === null ? 'Auto' : `${used} (auto)`)}
              </span>
              <Button
                size="sm"
                variant="outline"
                className="h-6 px-2 text-xs"
                aria-label="Use the measured tolerance"
                disabled={chosen === null}
                onClick={() => onChange('backgroundTolerance', null)}
              >
                Auto
              </Button>
            </div>
            <Slider
              aria-label={TOLERANCE_LABEL}
              min={0}
              max={MAX_TOLERANCE}
              step={1}
              value={[chosen ?? used ?? 0]}
              onValueChange={([next]) => {
                if (next !== undefined) onChange('backgroundTolerance', next)
              }}
            />
          </div>
        </>
      )}
    </div>
  )
}

/** What removal did, in words. The swatch is decoration; the hex code beside it says the same. */
function RemovalStatus({ outcome }: { outcome: BackgroundOutcome | null }) {
  switch (outcome?.status) {
    case 'removed':
      return (
        <>
          Removing{' '}
          <span aria-hidden className="mr-1.5 inline-block h-3 w-3 rounded-sm border align-[-2px]" style={{ backgroundColor: outcome.color }} />
          <span className="font-mono">{outcome.color}</span>
        </>
      )
    case 'alreadyTransparent':
      return 'This image already has a transparent background'
    case 'notFound':
      return 'No flat background found'
    default:
      // No image yet, or the trace on screen was made before the switch was turned on.
      return null
  }
}
