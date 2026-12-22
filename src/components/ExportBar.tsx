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

function Readout({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex items-baseline gap-1.5">
      <dt className="text-muted-foreground">{label}</dt>
      <dd className="font-mono tabular-nums text-foreground">{value}</dd>
    </div>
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
        <Readout label="Size" value={formatBytes(stats.bytes)} />
        <Readout label="Paths" value={String(stats.paths)} />
        <Readout label="Colours" value={String(stats.colors)} />
        <Readout label="Trace" value={`${Math.round(traceMs)} ms`} />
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
          <TooltipContent>Copy the SVG code to the clipboard</TooltipContent>
        </Tooltip>
        <Tooltip>
          <TooltipTrigger asChild>
            <Button size="sm" onClick={() => void save()} disabled={saving}>
              <Download aria-hidden />
              Save SVG
            </Button>
          </TooltipTrigger>
          <TooltipContent>Save the SVG to a file</TooltipContent>
        </Tooltip>
      </div>
    </section>
  )
}
