import { CircleHelp } from 'lucide-react'

import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip'
import { cn } from '@/lib/utils'

/** A control's name; hovering or focusing it explains the control in plain language. */
export function HelpLabel({ label, tooltip, className }: { label: string; tooltip: string; className?: string }) {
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
