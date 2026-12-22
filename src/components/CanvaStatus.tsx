import { CircleCheck, TriangleAlert, WandSparkles } from 'lucide-react'
import { useMemo } from 'react'

import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip'
import { CANVA_MAX_COLORS, canvaCheck } from '@/lib/canva'
import type { SvgStats } from '@/lib/stats'

interface CanvaStatusProps {
  /** Size and colours of the current SVG, palette edits included. */
  stats: SvgStats
  /** Cap the trace at five colours and retrace. */
  onOptimize: () => void
}

/**
 * Says at a glance if the SVG suits Canva: a badge at five colours or fewer, a warning with a
 * one-click fix above that, and a separate warning when the file is larger than Canva accepts.
 */
export function CanvaStatus({ stats, onOptimize }: CanvaStatusProps) {
  const check = useMemo(() => canvaCheck(stats), [stats])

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
        <TooltipContent className="max-w-64 leading-relaxed">{check.detail}</TooltipContent>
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
            <TooltipContent className="max-w-64 leading-relaxed">
              Joins similar shades until only {CANVA_MAX_COLORS} colours are left, so Canva lets you recolour the file. It sets Max colours to {CANVA_MAX_COLORS} and traces again.
            </TooltipContent>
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
