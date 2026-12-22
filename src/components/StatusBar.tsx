import { Badge } from '@/components/ui/badge'
import type { TraceResult } from '@/lib/api'

interface StatusBarProps {
  name: string
  result: TraceResult
}

/** One line of monospace readouts about the open image and its vector. */
export function StatusBar({ name, result }: StatusBarProps) {
  const { image, stats } = result
  return (
    <footer className="flex h-9 shrink-0 items-center gap-3 border-t bg-card px-4 text-xs text-muted-foreground">
      <span className="truncate text-foreground">{name}</span>
      <span className="font-mono">
        {image.width} × {image.height} px
      </span>
      <Badge variant="outline" className="ml-auto font-mono font-normal">
        {stats.paths} {stats.paths === 1 ? 'path' : 'paths'} · {stats.colors}{' '}
        {stats.colors === 1 ? 'colour' : 'colours'}
      </Badge>
    </footer>
  )
}
