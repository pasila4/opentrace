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
  // The tolerance the removal on screen used. Until the user chooses one, the slider stands there.
  const used = outcome?.status === 'removed' ? outcome.tolerance : null

  return (
    <div className="space-y-4">
      <div className="space-y-1.5">
        <div className="flex items-center gap-2">
          <HelpLabel
            label={REMOVE_LABEL}
            tooltip="Erases the background behind your logo, so only the logo is left and everything around it is see-through. The app finds the background colour by itself from the edges of the picture."
            tip="Works best on a plain background of one colour, even a rough or grainy one. It cannot cut a logo out of a photo."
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
              tooltip="Also erases background-coloured areas that are closed in by the logo, such as the inside of an O."
              points={[
                { term: 'Off', text: 'Only the background around the logo is erased. Choose this when closed-in areas belong to the logo, such as white eyes on a white page.' },
                { term: 'On', text: 'Every area in the background colour is erased, wherever it is.' },
              ]}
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
                tooltip="How close to the background colour something must be to get erased. On Auto the app measures the best value from your picture, and also cleans faint smudges beside the logo."
                points={[
                  { term: 'Lower', text: 'Erases only colours almost identical to the background. Use it if pale or dark parts of your logo disappear.' },
                  { term: 'Higher', text: 'Erases more. Use it if bits of the background are left behind.' },
                ]}
                tip="Press Auto to go back to the measured value."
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
