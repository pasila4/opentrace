import type { ReplayNote as ReplayOutcome } from '@/lib/paletteEdits'
import { replayNoteText } from '@/lib/replay'
import { cn } from '@/lib/utils'

/** After a retrace: how many palette edits were applied again and how many no longer matched. */
export function ReplayNote({ note }: { note: ReplayOutcome | null }) {
  if (note === null) return null
  return (
    <p role="status" className={cn('shrink-0 border-b px-3 py-2 text-xs', note.dropped > 0 ? 'text-warning-text' : 'text-muted-foreground')}>
      {replayNoteText(note)}
    </p>
  )
}
