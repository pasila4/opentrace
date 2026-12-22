import { LoaderCircle } from 'lucide-react'
import { useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties, type PointerEvent } from 'react'

import { SplitDivider } from '@/components/SplitDivider'
import { ViewportToolbar } from '@/components/ViewportToolbar'
import { useTheme } from '@/hooks/useTheme'
import { outlineSvg } from '@/lib/outline'
import { fillBox, svgDataUrl } from '@/lib/svg'
import { cn } from '@/lib/utils'
import { backgroundStyle, outlineStroke, type ViewPrefs } from '@/lib/viewPrefs'
import {
  ACTUAL_SIZE,
  contentRect,
  fitView,
  panBy,
  wheelZoom,
  zoomLabel,
  type Rect,
  type Size,
  type View,
} from '@/lib/viewport'

interface ViewportProps {
  /** The exportable SVG. It is only ever read here; outline mode draws a derived copy. */
  svg: string
  /** URL of the original image, or `null` while it is still loading. */
  originalUrl: string | null
  /** Size of the original image in pixels: the size both layers have at 100%. */
  imageSize: Size
  /** File name, used in image descriptions. */
  name: string
  prefs: ViewPrefs
  onPrefsChange: (prefs: ViewPrefs) => void
  /** A new trace is running; the current vector is about to be replaced. */
  busy: boolean
  /** A file is being dragged over the window. */
  hovering: boolean
}

/** Above this zoom the original is drawn with hard pixel edges, so its pixels can be inspected. */
const PIXELATED_FROM_ZOOM = 4

interface LayerProps {
  src: string
  alt: string
  rect: Rect
  pixelated?: boolean
}

/** One image, placed at `rect` inside its pane. */
function Layer({ src, alt, rect, pixelated = false }: LayerProps) {
  const style: CSSProperties = {
    left: rect.left,
    top: rect.top,
    width: rect.width,
    height: rect.height,
    imageRendering: pixelated ? 'pixelated' : undefined,
  }
  return <img src={src} alt={alt} draggable={false} className="absolute max-w-none select-none" style={style} />
}

function PaneLabel({ side, children }: { side: 'left' | 'right'; children: string }) {
  return (
    <span
      className={cn(
        'pointer-events-none absolute top-2 rounded border bg-card px-1.5 py-0.5 text-[11px] font-medium text-secondary-foreground shadow-sm',
        side === 'left' ? 'left-2' : 'right-2',
      )}
    >
      {children}
    </span>
  )
}

/**
 * The comparison viewport: the original and the vector in one of four view modes, with one zoom
 * and pan shared by both so they always show the same region.
 */
export function Viewport({
  svg,
  originalUrl,
  imageSize,
  name,
  prefs,
  onPrefsChange,
  busy,
  hovering,
}: ViewportProps) {
  const stage = useRef<HTMLDivElement>(null)
  const [stageSize, setStageSize] = useState<Size>({ width: 0, height: 0 })
  // `null` means "fit to screen": the view follows the pane size until the user zooms or pans.
  const [chosenView, setChosenView] = useState<View | null>(null)
  const [split, setSplit] = useState(0.5)
  const [panning, setPanning] = useState(false)
  const lastPointer = useRef({ x: 0, y: 0 })

  const { mode } = prefs
  const sideBySide = mode === 'side-by-side'
  const pane: Size = sideBySide ? { width: stageSize.width / 2, height: stageSize.height } : stageSize
  const view = chosenView ?? fitView(imageSize, pane)
  const rect = contentRect(view, imageSize, pane)

  // The outline is a copy drawn for the screen, stroked in the brand accent that shows on the
  // canvas background, and every copy is made to fill its box like the original. `svg` itself is
  // never changed.
  const { theme } = useTheme()
  const stroke = outlineStroke(prefs.background, theme)
  const vectorUrl = useMemo(
    () => svgDataUrl(fillBox(mode === 'outline' ? outlineSvg(svg, stroke) : svg)),
    [svg, mode, stroke],
  )

  // Measured before the first paint, so a new image appears already fitted.
  useLayoutEffect(() => {
    const element = stage.current
    if (element === null) return
    const measure = () => setStageSize({ width: element.clientWidth, height: element.clientHeight })
    measure()
    const observer = new ResizeObserver(measure)
    observer.observe(element)
    return () => observer.disconnect()
  }, [])

  // Event handlers read the latest view and pane from here, so several events arriving between
  // two renders build on each other instead of on a stale view.
  const live = useRef({ view, pane, imageSize })
  live.current = { view, pane, imageSize }
  const changeView = (change: (current: View) => View) => {
    const next = change(live.current.view)
    live.current = { ...live.current, view: next }
    setChosenView(next)
  }

  useEffect(() => {
    const element = stage.current
    if (element === null) return
    const onWheel = (event: WheelEvent) => {
      // Not passive: the wheel zooms the image and must never scroll or pinch-zoom the window.
      event.preventDefault()
      const { pane: currentPane } = live.current
      if (currentPane.width === 0) return
      const bounds = element.getBoundingClientRect()
      // In side-by-side both panes share the view, so the anchor is taken within whichever pane
      // the cursor is over.
      const x = (event.clientX - bounds.left) % currentPane.width
      const y = event.clientY - bounds.top
      const lines = event.deltaMode === WheelEvent.DOM_DELTA_LINE
      const deltaY = lines ? event.deltaY * 33 : event.deltaY
      const anchor = { x: x - currentPane.width / 2, y: y - currentPane.height / 2 }
      // The wheel can zoom out as far as the fitted view, however small that is for a large image.
      const fitZoom = fitView(live.current.imageSize, currentPane).zoom
      const next = wheelZoom(live.current.view, deltaY, anchor, fitZoom)
      live.current = { ...live.current, view: next }
      setChosenView(next)
    }
    element.addEventListener('wheel', onWheel, { passive: false })
    return () => element.removeEventListener('wheel', onWheel)
  }, [])

  const startPan = (event: PointerEvent<HTMLDivElement>) => {
    if (event.button !== 0) return
    event.currentTarget.setPointerCapture(event.pointerId)
    lastPointer.current = { x: event.clientX, y: event.clientY }
    setPanning(true)
  }

  const pan = (event: PointerEvent<HTMLDivElement>) => {
    if (!panning) return
    const dx = event.clientX - lastPointer.current.x
    const dy = event.clientY - lastPointer.current.y
    lastPointer.current = { x: event.clientX, y: event.clientY }
    changeView((current) => panBy(current, dx, dy))
  }

  const endPan = () => setPanning(false)

  const original =
    originalUrl === null ? null : (
      <Layer
        src={originalUrl}
        alt={`Original image ${name}`}
        rect={rect}
        pixelated={view.zoom >= PIXELATED_FROM_ZOOM}
      />
    )
  const vector = (
    <Layer
      src={vectorUrl}
      alt={mode === 'outline' ? `Path outlines of ${name}` : `Vector trace of ${name}`}
      rect={rect}
    />
  )

  return (
    <div className="flex h-full w-full flex-col">
      <ViewportToolbar
        prefs={prefs}
        onPrefsChange={onPrefsChange}
        zoom={zoomLabel(view)}
        onFit={() => setChosenView(null)}
        onActualSize={() => setChosenView(ACTUAL_SIZE)}
      />
      <div
        ref={stage}
        className={cn(
          'relative min-h-0 flex-1 touch-none overflow-hidden',
          panning ? 'cursor-grabbing' : 'cursor-grab',
        )}
        style={backgroundStyle(prefs.background)}
        onPointerDown={startPan}
        onPointerMove={pan}
        onPointerUp={endPan}
        onPointerCancel={endPan}
        onLostPointerCapture={endPan}
      >
        <div className={cn('absolute inset-0 transition-opacity', busy && 'opacity-40')}>
          {mode === 'split' && (
            <>
              <div className="absolute inset-0" style={{ clipPath: `inset(0 ${(1 - split) * 100}% 0 0)` }}>
                {original}
              </div>
              <div className="absolute inset-0" style={{ clipPath: `inset(0 0 0 ${split * 100}%)` }}>
                {vector}
              </div>
            </>
          )}
          {sideBySide && (
            <>
              <div className="absolute inset-y-0 left-0 w-1/2 overflow-hidden">{original}</div>
              <div className="absolute inset-y-0 right-0 w-1/2 overflow-hidden">{vector}</div>
              <div className="absolute inset-y-0 left-1/2 w-px -translate-x-1/2 bg-border" aria-hidden />
            </>
          )}
          {(mode === 'svg' || mode === 'outline') && vector}
        </div>

        {(mode === 'split' || sideBySide) && (
          <>
            <PaneLabel side="left">Original</PaneLabel>
            <PaneLabel side="right">Vector</PaneLabel>
          </>
        )}
        {mode === 'split' && <SplitDivider position={split} onPositionChange={setSplit} />}

        {busy && (
          <div
            className="pointer-events-none absolute inset-0 flex items-center justify-center"
            role="status"
            aria-label="Tracing"
          >
            <LoaderCircle className="h-8 w-8 animate-spin text-brand" aria-hidden />
          </div>
        )}
        {hovering && (
          <div className="pointer-events-none absolute inset-4 flex items-center justify-center rounded-lg border border-dashed border-brand bg-selected/95 text-sm font-medium text-selected-foreground">
            Drop to trace this image
          </div>
        )}
      </div>
    </div>
  )
}
