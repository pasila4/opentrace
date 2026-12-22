import { CircleCheck, TriangleAlert, WandSparkles } from 'lucide-react'
import { useMemo } from 'react'

import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip'
import { CANVA_MAX_COLORS, canvaCheck } from '@/lib/canva'
import { svgStats } from '@/lib/stats'

interface CanvaStatusProps {
  /** The current SVG text, palette edits included. */
  svg: string
  /** Cap the trace at five colours and retrace. */
  onOptimize: () => void
}

/**
 * Says at a glance if the SVG suits Canva: a badge at five colours or fewer, a warning with a
 * one-click fix above that, and a separate warning when the file is over 3 MB.
 */
export function CanvaStatus({ svg, onOptimize }: CanvaStatusProps) {
  const check = useMemo(() => canvaCheck(svgStats(svg)), [svg])

  return (
    <section aria-label="Canva check" className="shrink-0 space-y-2 border-b p-3" aria-live="polite">
      <Tooltip>
        <TooltipTrigger asChild>
          <Badge variant={check.friendly ? 'success' : 'warning'} className="gap-1.5" tabIndex={0}>
            {check.friendly ? (
              <CircleCheck aria-hidden className="h-3.5 w-3.5" />
            ) : (
              <TriangleAlert aria-hidden className="h-3.5 w-3.5" />
            )}
            {check.label}
          </Badge>
        </TooltipTrigger>
        <TooltipContent>{check.detail}</TooltipContent>
      </Tooltip>

      {!check.friendly && (
        <>
          <p className="text-xs text-muted-foreground">{check.detail}</p>
          <Tooltip>
            <TooltipTrigger asChild>
              <Button variant="outline" size="sm" className="w-full" onClick={onOptimize}>
                <WandSparkles aria-hidden />
                Optimize for Canva
              </Button>
            </TooltipTrigger>
            <TooltipContent>Set max colours to {CANVA_MAX_COLORS} and retrace</TooltipContent>
          </Tooltip>
        </>
      )}

      {check.sizeWarning !== null && (
        <p role="status" className="flex items-start gap-1.5 text-xs text-warning-text">
          <TriangleAlert aria-hidden className="mt-0.5 h-3.5 w-3.5 shrink-0" />
          {check.sizeWarning}
        </p>
      )}
    </section>
  )
}
