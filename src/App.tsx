import { FolderOpen } from 'lucide-react'
import { useCallback, useRef, useState } from 'react'
import { toast } from 'sonner'

import { DropZone } from '@/components/DropZone'
import { StatusBar } from '@/components/StatusBar'
import { Button } from '@/components/ui/button'
import { Toaster } from '@/components/ui/sonner'
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from '@/components/ui/tooltip'
import { Viewport } from '@/components/Viewport'
import { useFileDrop } from '@/hooks/useFileDrop'
import { useOriginalImage } from '@/hooks/useOriginalImage'
import { errorMessage, loadImage, pickImage, traceImage, type TraceResult } from '@/lib/api'
import { fileName } from '@/lib/files'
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
  // Only the most recent request may change what is on screen.
  const latestRequest = useRef(0)
  // Names the image on screen. It changes only when a different image is loaded, never on a retrace.
  const [imageId, setImageId] = useState<number | null>(null)
  const originalUrl = useOriginalImage(imageId)
  // View mode and canvas background: the viewport state that outlives an image.
  const [viewPrefs, setViewPrefs] = useState<ViewPrefs>(DEFAULT_VIEW_PREFS)

  const openPath = useCallback(async (path: string) => {
    const request = ++latestRequest.current
    setBusy(true)
    setError(null)
    try {
      await loadImage(path)
      const result = await traceImage(CANVA_LOGO_SETTINGS)
      if (request !== latestRequest.current) return
      setTraced({ name: fileName(path), result })
      setImageId(request)
    } catch (reason) {
      if (request !== latestRequest.current) return
      const message = errorMessage(reason)
      setError(message)
      toast.error(message)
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
          <Tooltip>
            <TooltipTrigger asChild>
              <Button
                variant="outline"
                size="sm"
                className="ml-auto"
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
            <Viewport
              key={imageId}
              svg={traced.result.svg}
              originalUrl={originalUrl}
              imageSize={traced.result.image}
              name={traced.name}
              prefs={viewPrefs}
              onPrefsChange={setViewPrefs}
              busy={busy}
              hovering={hovering}
            />
          )}
        </main>

        {traced !== null && <StatusBar name={traced.name} result={traced.result} />}
      </div>
      <Toaster position="bottom-right" />
    </TooltipProvider>
  )
}
