import { Copy, Download } from 'lucide-react'
import { useCallback, useState } from 'react'
import { toast } from 'sonner'

import { SvgCodeDialog } from '@/components/SvgCodeDialog'
import { Button } from '@/components/ui/button'
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip'
import { errorMessage } from '@/lib/api'
import { formatBytes } from '@/lib/bytes'
import { copySvg, saveSvg } from '@/lib/export'
import { fileName } from '@/lib/files'
import type { SvgStats } from '@/lib/stats'

function Readout({ label, value, help }: { label: string; value: string; help: string }) {
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <div className="flex cursor-help items-baseline gap-1.5">
          <dt className="text-muted-foreground">{label}</dt>
          <dd className="font-mono tabular-nums text-foreground">{value}</dd>
        </div>
      </TooltipTrigger>
      <TooltipContent className="max-w-64 leading-relaxed">{help}</TooltipContent>
    </Tooltip>
  )
}

interface ExportBarProps {
  /** Name of the source image; the save dialog suggests it with an `.svg` extension. */
  name: string
  /** The current SVG text, palette edits included: what Save, Copy and the code view work from. */
  svg: string
  /** Size, paths and colours of `svg`. */
  stats: SvgStats
  /** How long the last trace took, in milliseconds. */
  traceMs: number
}

/** Live output stats on the left; save, copy and view-code actions on the right. */
export function ExportBar({ name, svg, stats, traceMs }: ExportBarProps) {
  const [saving, setSaving] = useState(false)

  const save = useCallback(async () => {
    setSaving(true)
    try {
      const path = await saveSvg(name, svg)
      if (path !== null) toast.success(`Saved ${fileName(path)}`)
    } catch (reason) {
      toast.error(errorMessage(reason))
    } finally {
      setSaving(false)
    }
  }, [name, svg])

  const copy = useCallback(async () => {
    try {
      await copySvg(svg)
      toast.success('SVG code copied to the clipboard')
    } catch (reason) {
      toast.error(`The SVG code could not be copied: ${errorMessage(reason)}`)
    }
  }, [svg])

  return (
    <section
      aria-label="Export"
      className="flex h-12 shrink-0 items-center gap-4 border-t bg-background px-4 text-xs"
    >
      <dl aria-label="Output stats" className="flex min-w-0 items-center gap-5 overflow-hidden whitespace-nowrap">
        <Readout label="Size" value={formatBytes(stats.bytes)} help="How big the finished file is. Smaller files load faster. Canva accepts files up to 3 MB." />
        <Readout label="Paths" value={String(stats.paths)} help="How many separate shapes the result is made of. Fewer shapes are easier to edit." />
        <Readout label="Colours" value={String(stats.colors)} help="How many different colours the result uses. Canva lets you recolour files with five or fewer." />
        <Readout label="Trace" value={`${Math.round(traceMs)} ms`} help="How long the last conversion took, in thousandths of a second." />
      </dl>

      <div className="ml-auto flex shrink-0 items-center gap-2">
        <SvgCodeDialog svg={svg} stats={stats} onCopy={() => void copy()} />
        <Tooltip>
          <TooltipTrigger asChild>
            <Button variant="outline" size="sm" onClick={() => void copy()}>
              <Copy aria-hidden />
              Copy SVG
            </Button>
          </TooltipTrigger>
          <TooltipContent className="max-w-64 leading-relaxed">Copies the result as text, ready to paste into a design tool or a web page</TooltipContent>
        </Tooltip>
        <Tooltip>
          <TooltipTrigger asChild>
            <Button size="sm" onClick={() => void save()} disabled={saving}>
              <Download aria-hidden />
              Save SVG
            </Button>
          </TooltipTrigger>
          <TooltipContent className="max-w-64 leading-relaxed">
            Saves the result as an SVG file: a picture that stays sharp at any size and opens in Canva, Figma, Illustrator and web browsers
          </TooltipContent>
        </Tooltip>
      </div>
    </section>
  )
}
