import { FolderOpen } from 'lucide-react'
import { useCallback, useEffect } from 'react'
import { toast } from 'sonner'

import { ControlPanel } from '@/components/ControlPanel'
import { DropZone } from '@/components/DropZone'
import { PreviewCanvas } from '@/components/PreviewCanvas'
import { StatusBar } from '@/components/StatusBar'
import { Button } from '@/components/ui/button'
import { Toaster } from '@/components/ui/sonner'
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from '@/components/ui/tooltip'
import { useFileDrop } from '@/hooks/useFileDrop'
import { useLiveTrace } from '@/hooks/useLiveTrace'
import { useTraceSettings } from '@/hooks/useTraceSettings'
import { errorMessage, pickImage } from '@/lib/api'

export default function App() {
  const tuning = useTraceSettings()
  const { traced, busy, error, open: openPath, retrace } = useLiveTrace(tuning.settings)

  useEffect(() => {
    if (error !== null) toast.error(error)
  }, [error])

  const chooseImage = useCallback(async () => {
    try {
      const path = await pickImage()
      if (path !== null) openPath(path)
    } catch (reason) {
      toast.error(errorMessage(reason))
    }
  }, [openPath])

  const hovering = useFileDrop(openPath)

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
              >
                <FolderOpen aria-hidden />
                Open image
              </Button>
            </TooltipTrigger>
            <TooltipContent>Choose a PNG, JPG or WebP file to trace</TooltipContent>
          </Tooltip>
        </header>

        <div className="flex min-h-0 flex-1">
          <main className="min-h-0 min-w-0 flex-1">
            {traced === null ? (
              <DropZone hovering={hovering} busy={busy} error={error} onChoose={() => void chooseImage()} />
            ) : (
              <PreviewCanvas
                svg={traced.result.svg}
                label={`Vector trace of ${traced.name}`}
                busy={busy}
                hovering={hovering}
              />
            )}
          </main>
          <ControlPanel
            tuning={tuning}
            busy={busy}
            error={traced === null ? null : error}
            canRetrace={traced !== null}
            onRetrace={retrace}
            onReset={tuning.reset}
          />
        </div>

        {traced !== null && <StatusBar name={traced.name} result={traced.result} />}
      </div>
      <Toaster position="bottom-right" />
    </TooltipProvider>
  )
}
