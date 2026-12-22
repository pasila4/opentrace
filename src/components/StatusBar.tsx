import { ImageInfo } from '@/components/ImageInfo'
import type { TraceResult } from '@/lib/api'

interface StatusBarProps {
  name: string
  result: TraceResult
}

/** One line about the open image: its name and the original's details. Output stats live in the export bar, which follows palette edits. */
export function StatusBar({ name, result }: StatusBarProps) {
  return (
    <footer className="flex h-9 shrink-0 items-center gap-3 border-t bg-background px-4 text-xs text-muted-foreground">
      <span className="truncate text-foreground">{name}</span>
      <ImageInfo image={result.image} downscaled={result.downscaled} />
    </footer>
  )
}
