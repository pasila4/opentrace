import { ImageUp, TriangleAlert } from 'lucide-react'

import { Button } from '@/components/ui/button'
import { cn } from '@/lib/utils'

interface DropZoneProps {
  /** A file is being dragged over the window. */
  hovering: boolean
  busy: boolean
  /** Why the last file could not be opened, if it could not. */
  error: string | null
  onChoose: () => void
}

/** The empty workspace: invites the user to drop an image or pick one. */
export function DropZone({ hovering, busy, error, onChoose }: DropZoneProps) {
  return (
    <div className="flex h-full items-center justify-center bg-canvas p-8">
      <div
        className={cn(
          'flex w-full max-w-xl flex-col items-center gap-5 rounded-lg border border-dashed bg-card px-10 py-14 text-center transition-colors',
          hovering ? 'border-brand bg-selected' : 'border-input',
        )}
      >
        <ImageUp className={cn('h-10 w-10', hovering ? 'text-brand' : 'text-muted-foreground')} aria-hidden />
        <div className="space-y-1.5">
          <h2 className="text-lg font-medium">Drop a logo here</h2>
          <p className={cn('text-sm', hovering ? 'text-selected-foreground' : 'text-muted-foreground')}>
            PNG, JPG or WebP, or paste an image from the clipboard. It is traced on this computer and never
            uploaded.
          </p>
        </div>
        <Button onClick={onChoose} disabled={busy}>
          {busy ? 'Tracing…' : 'Choose image'}
        </Button>
        {error !== null && (
          <p role="alert" className="flex items-start gap-2 text-left text-sm text-destructive-text">
            <TriangleAlert className="mt-0.5 h-4 w-4 shrink-0" aria-hidden />
            <span>{error}</span>
          </p>
        )}
      </div>
    </div>
  )
}
