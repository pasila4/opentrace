import { FolderOpen } from 'lucide-react'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { toast } from 'sonner'

import { BackgroundControls } from '@/components/BackgroundControls'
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
import type { TraceSettings } from '@/lib/settings'
import { svgStats } from '@/lib/stats'
import type { ViewPrefs } from '@/lib/viewPrefs'

export default function App() {
  // The preset, view mode, canvas background, theme and background removal switch of the last
  // launch. Images are never remembered.
  const saved = useSavedPreferences()
  const tuning = useTraceSettings(saved.presetId, { removeBackground: saved.removeBackground })
  const { reset: resetSettings, setSetting } = tuning
  const { traced, busy, error, open, paste, retrace } = useLiveTrace(tuning.settings)
  // Names the image on screen. It changes only when a newly opened image is traced, never on a retrace.
  const imageId = traced?.imageId ?? null
  const originalUrl = useOriginalImage(imageId)
  // View mode and canvas background: the viewport state that outlives an image.
  const [viewPrefs, setViewPrefs] = useState<ViewPrefs>(saved.view)
  const { choice: themeChoice } = useTheme()
  useRememberPreferences({
    presetId: tuning.presetId,
    view: viewPrefs,
    theme: themeChoice,
    removeBackground: tuning.settings.removeBackground,
  })
  // `traced.result.svg` is the trace as the backend returned it; `palette.editedSvg` is that SVG
  // with the user's palette edits applied, and is what the preview shows. The edits belong to one
  // image: they are replayed on each retrace and forgotten when another image is traced.
  const palette = usePaletteEdits(traced?.result.svg ?? null, imageId, traced?.traceId ?? null)
  const { clearEdits } = palette
  // The current SVG, palette edits included, and its stats, worked out once for everything that
  // shows, checks or exports it. `null` while no image is traced.
  const tracedSvg = traced?.result.svg ?? null
  const output = useMemo(() => {
    const svg = palette.editedSvg ?? tracedSvg
    return svg === null ? null : { svg, stats: svgStats(svg) }
  }, [palette.editedSvg, tracedSvg])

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

  // A newly loaded image starts with the 2x upscale off, whatever the previous image used: it is
  // loaded and traced once, without the upscale, and the switch follows when the image is there.
  // Background removal stays on or off from one image to the next, but a tolerance chosen for
  // one image is not kept for another: the new image gets the tolerance measured from it.
  // An image that could not be loaded is reported by `error` and leaves the settings alone.
  const withPerImageDefaults = useCallback(
    async (load: (overrides: Partial<TraceSettings>) => Promise<boolean>) => {
      if (await load({ upscale: false, backgroundTolerance: null })) {
        setSetting('upscale', false)
        setSetting('backgroundTolerance', null)
      }
    },
    [setSetting],
  )
  const openPath = useCallback(
    (path: string) => void withPerImageDefaults((overrides) => open(path, overrides)),
    [open, withPerImageDefaults],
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
  // Cmd/Ctrl+V loads the clipboard image; a clipboard without one is reported like any failed open.
  usePasteImage(() => void withPerImageDefaults(paste))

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
            {traced === null || output === null ? (
              <DropZone hovering={hovering} busy={busy} error={error} onChoose={() => void chooseImage()} />
            ) : (
              <div className="flex h-full">
                <div className="min-w-0 flex-1">
                  <Viewport
                    key={traced.imageId}
                    svg={output.svg}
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
                  <CanvaStatus stats={output.stats} onOptimize={optimizeForCanva} />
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
            <BackgroundControls
              settings={tuning.settings}
              outcome={traced?.result.background ?? null}
              onChange={setSetting}
            />
            {traced !== null && (
              <UpscaleToggle
                checked={tuning.settings.upscale}
                available={traced.result.image.canUpscale}
                onCheckedChange={(next) => setSetting('upscale', next)}
              />
            )}
          </ControlPanel>
        </div>

        {traced !== null && output !== null && (
          <ExportBar
            name={traced.name}
            svg={output.svg}
            stats={output.stats}
            traceMs={traced.result.stats.traceMs}
          />
        )}
        {traced !== null && <StatusBar name={traced.name} result={traced.result} />}
      </div>
      {/* Bottom left of the viewport, above the export and status bars when they are shown: the one
          corner of the window with no control in it. The bars are 3rem and 2.25rem high. */}
      <Toaster position="bottom-left" offset={{ left: '1rem', bottom: traced === null ? '1rem' : '6.25rem' }} />
    </TooltipProvider>
  )
}
