import { FolderOpen } from 'lucide-react'
import { useCallback, useEffect, useRef, useState } from 'react'
import { toast } from 'sonner'

import { CanvaStatus } from '@/components/CanvaStatus'
import { ControlPanel } from '@/components/ControlPanel'
import { DropZone } from '@/components/DropZone'
import { ExportBar } from '@/components/ExportBar'
import { PaletteInspector } from '@/components/PaletteInspector'
import { ReplayNote } from '@/components/ReplayNote'
import { StatusBar } from '@/components/StatusBar'
import { ThemeToggle } from '@/components/ThemeToggle'
import { Button } from '@/components/ui/button'
import { Toaster } from '@/components/ui/sonner'
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from '@/components/ui/tooltip'
import { UpscaleToggle } from '@/components/UpscaleToggle'
import { Viewport } from '@/components/Viewport'
import { useFileDrop } from '@/hooks/useFileDrop'
import { useLiveTrace } from '@/hooks/useLiveTrace'
import { useOriginalImage } from '@/hooks/useOriginalImage'
import { usePaletteEdits } from '@/hooks/usePaletteEdits'
import { usePasteImage } from '@/hooks/usePasteImage'
import { useRememberPreferences, useSavedPreferences } from '@/hooks/usePreferences'
import { useTheme } from '@/hooks/useTheme'
import { useTraceSettings } from '@/hooks/useTraceSettings'
import { errorMessage, pickImage } from '@/lib/api'
import { CANVA_MAX_COLORS } from '@/lib/canva'
import { downscaleNotice } from '@/lib/imageInfo'
import type { ViewPrefs } from '@/lib/viewPrefs'

export default function App() {
  // The preset, view mode, canvas background and theme of the last launch. Images are never remembered.
  const saved = useSavedPreferences()
  const tuning = useTraceSettings(saved.presetId)
  const { reset: resetSettings, setSetting } = tuning
  const { traced, busy, error, open, paste, retrace } = useLiveTrace(tuning.settings)
  // Names the image on screen. It changes only when a newly opened image is traced, never on a retrace.
  const imageId = traced?.imageId ?? null
  const originalUrl = useOriginalImage(imageId)
  // View mode and canvas background: the viewport state that outlives an image.
  const [viewPrefs, setViewPrefs] = useState<ViewPrefs>(saved.view)
  const { choice: themeChoice } = useTheme()
  useRememberPreferences({ presetId: tuning.presetId, view: viewPrefs, theme: themeChoice })
  // `traced.result.svg` is the trace as the backend returned it; `palette.editedSvg` is that SVG
  // with the user's palette edits applied, and is what the preview shows. The edits belong to one
  // image: they are replayed on each retrace and forgotten when another image is traced.
  const palette = usePaletteEdits(traced?.result.svg ?? null, imageId)
  const { clearEdits } = palette

  // Reset starts over: the preset's settings and no palette edits.
  const reset = useCallback(() => {
    resetSettings()
    clearEdits()
  }, [resetSettings, clearEdits])

  // "Optimize for Canva" only caps the colours of the trace; the retrace follows from the settings.
  const optimizeForCanva = useCallback(() => setSetting('maxColors', CANVA_MAX_COLORS), [setSetting])

  useEffect(() => {
    if (error !== null) toast.error(error)
  }, [error])

  // Says once per newly opened image that it was too large to trace at full size.
  const noticedImage = useRef<number | null>(null)
  useEffect(() => {
    if (traced === null || noticedImage.current === traced.imageId) return
    noticedImage.current = traced.imageId
    if (traced.result.downscaled) toast.info(downscaleNotice(traced.result.image))
  }, [traced])

  // A newly opened image starts with the 2x upscale off, whatever the previous image used.
  const openPath = useCallback(
    (path: string) => {
      setSetting('upscale', false)
      open(path, { upscale: false })
    },
    [open, setSetting],
  )

  const chooseImage = useCallback(async () => {
    try {
      const path = await pickImage()
      if (path !== null) openPath(path)
    } catch (reason) {
      toast.error(errorMessage(reason))
    }
  }, [openPath])

  const hovering = useFileDrop(openPath)
  // Cmd/Ctrl+V loads the clipboard image; a clipboard without one is reported like any failed open
  // and leaves the open image and its settings alone.
  const pasteImage = useCallback(async () => {
    if (await paste({ upscale: false })) setSetting('upscale', false)
  }, [paste, setSetting])
  usePasteImage(() => void pasteImage())

  return (
    <TooltipProvider delayDuration={300}>
      <div className="flex h-screen flex-col bg-background text-foreground">
        <header className="flex h-12 shrink-0 items-center gap-3 border-b bg-background px-4">
          <img src="/favicon.svg" alt="" className="h-6 w-6" />
          <h1 className="text-sm font-semibold tracking-tight">OpenTrace</h1>
          <Tooltip>
            <TooltipTrigger asChild>
              <Button
                variant="outline"
                size="sm"
                className="ml-auto"
                onClick={() => void chooseImage()}
              >
                <FolderOpen aria-hidden />
                Open image
              </Button>
            </TooltipTrigger>
            <TooltipContent>Choose a PNG, JPG or WebP file to trace</TooltipContent>
          </Tooltip>
          <ThemeToggle />
        </header>

        <div className="flex min-h-0 flex-1">
          <main className="min-h-0 min-w-0 flex-1">
            {traced === null ? (
              <DropZone hovering={hovering} busy={busy} error={error} onChoose={() => void chooseImage()} />
            ) : (
              <div className="flex h-full">
                <div className="min-w-0 flex-1">
                  <Viewport
                    key={traced.imageId}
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
                >
                  <CanvaStatus svg={palette.editedSvg ?? traced.result.svg} onOptimize={optimizeForCanva} />
                  <ReplayNote note={palette.lastReplay} />
                </PaletteInspector>
              </div>
            )}
          </main>
          <ControlPanel
            tuning={tuning}
            busy={busy}
            error={traced === null ? null : error}
            canRetrace={traced !== null}
            onRetrace={retrace}
            onReset={reset}
            resettable={palette.edits.length > 0}
          >
            {traced !== null && (
              <UpscaleToggle
                checked={tuning.settings.upscale}
                available={traced.result.image.canUpscale}
                onCheckedChange={(next) => setSetting('upscale', next)}
              />
            )}
          </ControlPanel>
        </div>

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
