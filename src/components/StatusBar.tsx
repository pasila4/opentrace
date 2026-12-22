import type { TraceResult } from '@/lib/api'

interface StatusBarProps {
  name: string
  result: TraceResult
}

/** One line about the open image. Output stats live in the export bar, which follows palette edits. */
export function StatusBar({ name, result }: StatusBarProps) {
  const { image } = result
  return (
    <footer className="flex h-9 shrink-0 items-center gap-3 border-t bg-card px-4 text-xs text-muted-foreground">
      <span className="truncate text-foreground">{name}</span>
      <span className="font-mono">
        {image.width} × {image.height} px
      </span>
    </footer>
  )
}
