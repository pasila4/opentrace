import { HelpLabel } from '@/components/HelpLabel'
import { Switch } from '@/components/ui/switch'
import { upscaleUnavailableNotice } from '@/lib/imageInfo'

interface UpscaleToggleProps {
  checked: boolean
  /** False when the image is too large for the upscale; the switch is then unavailable. */
  available: boolean
  onCheckedChange: (checked: boolean) => void
}

const LABEL = '2x upscale'

/** The 2x upscale setting: trace an enlarged copy of a low-resolution logo for smoother curves. */
export function UpscaleToggle({ checked, available, onCheckedChange }: UpscaleToggleProps) {
  return (
    <div className="flex items-center gap-2">
      {/* The label stays live while the switch is unavailable, so its tooltip can say why. */}
      <HelpLabel
        label={LABEL}
        className={available ? undefined : 'text-muted-foreground'}
        tooltip={
          available
            ? 'Enlarges the picture to twice its size before tracing. This gives smoother curves and straighter lines, most of all on small or blurry logos. The finished file keeps the original size. Switch it off if tracing feels slow.'
            : upscaleUnavailableNotice()
        }
      />
      <Switch
        aria-label={LABEL}
        className="ml-auto"
        checked={available && checked}
        disabled={!available}
        onCheckedChange={onCheckedChange}
      />
    </div>
  )
}
