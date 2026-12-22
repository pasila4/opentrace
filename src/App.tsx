import { FolderOpen } from 'lucide-react'
import { useCallback, useRef, useState } from 'react'
import { toast } from 'sonner'

import { DropZone } from '@/components/DropZone'
import { ExportBar } from '@/components/ExportBar'
import { PaletteInspector } from '@/components/PaletteInspector'
import { StatusBar } from '@/components/StatusBar'
import { Button } from '@/components/ui/button'
import { Toaster } from '@/components/ui/sonner'
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from '@/components/ui/tooltip'
import { UpscaleToggle } from '@/components/UpscaleToggle'
import { Viewport } from '@/components/Viewport'
import { useFileDrop } from '@/hooks/useFileDrop'
import { useOriginalImage } from '@/hooks/useOriginalImage'
import { usePaletteEdits } from '@/hooks/usePaletteEdits'
import { errorMessage, loadImage, pickImage, traceImage, type TraceResult } from '@/lib/api'
import { fileName } from '@/lib/files'
import { downscaleNotice } from '@/lib/imageInfo'
import { CANVA_LOGO_SETTINGS } from '@/lib/settings'
import { DEFAULT_VIEW_PREFS, type ViewPrefs } from '@/lib/viewPrefs'

interface Traced {
  name: string
  result: TraceResult
}

export default function App() {
  const [traced, setTraced] = useState<Traced | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [upscale, setUpscale] = useState(false)
  // Only the most recent request may change what is on screen.
  const latestRequest = useRef(0)
  // Names the image on screen. It changes only when a different image is loaded, never on a retrace.
  const [imageId, setImageId] = useState<number | null>(null)
  const originalUrl = useOriginalImage(imageId)
  // View mode and canvas background: the viewport state that outlives an image.
  const [viewPrefs, setViewPrefs] = useState<ViewPrefs>(DEFAULT_VIEW_PREFS)
  // `traced.result.svg` is the trace as the backend returned it; `palette.editedSvg` is that SVG
  // with the user's palette edits applied, and is what the preview shows.
  const palette = usePaletteEdits(traced?.result.svg ?? null)
  const { clearEdits } = palette

  const openPath = useCallback(async (path: string) => {
    const request = ++latestRequest.current
    setBusy(true)
    setError(null)
    try {
      await loadImage(path)
      const result = await traceImage({ ...CANVA_LOGO_SETTINGS, upscale: false })
      if (request !== latestRequest.current) return
      setTraced({ name: fileName(path), result })
      setUpscale(false)
      if (result.downscaled) toast.info(downscaleNotice(result.image))
      setImageId(request)
      clearEdits()
    } catch (reason) {
      if (request !== latestRequest.current) return
      const message = errorMessage(reason)
      setError(message)
      toast.error(message)
    } finally {
      if (request === latestRequest.current) setBusy(false)
    }
  }, [clearEdits])

  // Retraces the open image with the 2x upscale switched on or off.
  const changeUpscale = useCallback(async (next: boolean) => {
    const request = ++latestRequest.current
    setUpscale(next)
    setBusy(true)
    try {
      const result = await traceImage({ ...CANVA_LOGO_SETTINGS, upscale: next })
      if (request !== latestRequest.current) return
      setTraced((current) => (current === null ? current : { ...current, result }))
    } catch (reason) {
      if (request !== latestRequest.current) return
      setUpscale(!next)
      toast.error(errorMessage(reason))
    } finally {
      if (request === latestRequest.current) setBusy(false)
    }
  }, [])

  const chooseImage = useCallback(async () => {
    try {
      const path = await pickImage()
      if (path !== null) await openPath(path)
    } catch (reason) {
      toast.error(errorMessage(reason))
    }
  }, [openPath])

  const hovering = useFileDrop((path) => void openPath(path))

  return (
    <TooltipProvider delayDuration={300}>
      <div className="flex h-screen flex-col bg-background text-foreground">
        <header className="flex h-12 shrink-0 items-center gap-3 border-b bg-card px-4">
          <img src="/favicon.svg" alt="" className="h-6 w-6" />
          <h1 className="text-sm font-semibold tracking-wide">OpenTrace</h1>
          <div className="ml-auto">
            {traced !== null && (
              <UpscaleToggle
                checked={upscale}
                available={traced.result.image.canUpscale}
                onCheckedChange={(next) => void changeUpscale(next)}
              />
            )}
          </div>
          <Tooltip>
            <TooltipTrigger asChild>
              <Button
                variant="outline"
                size="sm"
                onClick={() => void chooseImage()}
                disabled={busy}
              >
                <FolderOpen aria-hidden />
                Open image
              </Button>
            </TooltipTrigger>
            <TooltipContent>Choose a PNG, JPG or WebP file to trace</TooltipContent>
          </Tooltip>
        </header>

        <main className="min-h-0 flex-1">
          {traced === null ? (
            <DropZone hovering={hovering} busy={busy} error={error} onChoose={() => void chooseImage()} />
          ) : (
            <div className="flex h-full">
              <div className="min-w-0 flex-1">
                <Viewport
                  key={imageId}
                  svg={palette.editedSvg ?? traced.result.svg}
                  originalUrl={originalUrl}
                  imageSize={traced.result.image}
                  name={traced.name}
                  prefs={viewPrefs}
                  onPrefsChange={setViewPrefs}
                  busy={busy}
                  hovering={hovering}
                />
              </div>
              <PaletteInspector
                palette={palette.palette}
                draft={palette.draft}
                onPreviewRecolor={palette.previewRecolor}
                onCommitRecolor={palette.commitRecolor}
                onDelete={(color) => palette.applyEdit({ kind: 'delete', color })}
                onMerge={(from, into) => palette.applyEdit({ kind: 'merge', from, into })}
              />
            </div>
          )}
        </main>

        {traced !== null && (
          // `svg` is the current SVG text, palette edits included: stats, save, copy and the code view all follow it.
          <ExportBar
            name={traced.name}
            svg={palette.editedSvg ?? traced.result.svg}
            traceMs={traced.result.stats.traceMs}
          />
        )}
        {traced !== null && <StatusBar name={traced.name} result={traced.result} />}
      </div>
      <Toaster position="bottom-right" />
    </TooltipProvider>
  )
}
