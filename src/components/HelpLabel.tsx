import { CircleHelp } from 'lucide-react'

import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip'
import { cn } from '@/lib/utils'

/** One named line of a help tooltip, such as what an option does or what a lower value does. */
export interface HelpPoint {
  term: string
  text: string
}

interface HelpLabelProps {
  label: string
  /** What the control is, in plain words. */
  tooltip: string
  /** What each option or each direction of the slider does. */
  points?: readonly HelpPoint[]
  /** A closing piece of advice. */
  tip?: string
  className?: string
}

/** A control's name; hovering or focusing it explains the control in plain language. */
export function HelpLabel({ label, tooltip, points = [], tip, className }: HelpLabelProps) {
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
          <span className="sr-only">
            : {tooltip}
            {points.map((point) => ` ${point.term}: ${point.text}`)}
            {tip !== undefined && ` ${tip}`}
          </span>
        </button>
      </TooltipTrigger>
      <TooltipContent side="left" className="max-w-72 space-y-2 py-2.5 leading-relaxed">
        <p>{tooltip}</p>
        {points.length > 0 && (
          <ul className="space-y-1.5">
            {points.map((point) => (
              <li key={point.term}>
                <span className="font-semibold">{point.term}:</span> {point.text}
              </li>
            ))}
          </ul>
        )}
        {tip !== undefined && <p className="opacity-80">{tip}</p>}
      </TooltipContent>
    </Tooltip>
  )
}
