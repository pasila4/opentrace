import { LoaderCircle } from 'lucide-react'

import { svgDataUrl } from '@/lib/svg'
import { cn } from '@/lib/utils'

interface PreviewCanvasProps {
  svg: string
  /** Shown to assistive technology as the image description. */
  label: string
  /** A new trace is running; the current vector is about to be replaced. */
  busy: boolean
  /** A file is being dragged over the window. */
  hovering: boolean
}

/** Shows the traced vector, fitted to the available space. */
export function PreviewCanvas({ svg, label, busy, hovering }: PreviewCanvasProps) {
  return (
    <div className="relative h-full w-full p-8">
      <img
        src={svgDataUrl(svg)}
        alt={label}
        draggable={false}
        className={cn('h-full w-full select-none object-contain transition-opacity', busy && 'opacity-40')}
      />
      {busy && (
        <div className="absolute inset-0 flex items-center justify-center" role="status" aria-label="Tracing">
          <LoaderCircle className="h-8 w-8 animate-spin text-primary" aria-hidden />
        </div>
      )}
      {hovering && (
        <div className="pointer-events-none absolute inset-4 flex items-center justify-center rounded-lg border border-dashed border-primary bg-background/80 text-sm text-primary">
          Drop to trace this image
        </div>
      )}
    </div>
  )
}
