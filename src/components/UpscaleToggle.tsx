import { useId } from 'react'

import { Switch } from '@/components/ui/switch'
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip'

interface UpscaleToggleProps {
  checked: boolean
  /** False when the image is too large for the upscale; the switch is then unavailable. */
  available: boolean
  onCheckedChange: (checked: boolean) => void
}

/** The 2x upscale setting: trace an enlarged copy of a low-resolution logo for smoother curves. */
export function UpscaleToggle({ checked, available, onCheckedChange }: UpscaleToggleProps) {
  const id = useId()
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <div className="flex items-center gap-2">
          <label
            htmlFor={id}
            className={available ? 'text-sm font-medium' : 'text-sm font-medium text-muted-foreground'}
          >
            2x upscale
          </label>
          <Switch
            id={id}
            className="ml-auto"
            checked={available && checked}
            disabled={!available}
            onCheckedChange={onCheckedChange}
          />
        </div>
      </TooltipTrigger>
      <TooltipContent side="left" className="max-w-64 leading-relaxed">
        {available
          ? 'Enlarges the image to twice its size before tracing, which gives small or low-resolution logos smoother curves. The SVG keeps the original size.'
          : 'Not available: this image is over 2048 px on its longest side, which is already large enough to trace well.'}
      </TooltipContent>
    </Tooltip>
  )
}
