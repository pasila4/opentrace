import { ChevronsLeftRight } from 'lucide-react'
import type { KeyboardEvent, PointerEvent } from 'react'

interface SplitDividerProps {
  /** Where the divider sits across the viewport, from 0 (left edge) to 1 (right edge). */
  position: number
  onPositionChange: (position: number) => void
}

const KEY_STEP = 0.02

function clamp(position: number): number {
  return Math.min(1, Math.max(0, position))
}

/** The draggable vertical line of the split view: original to its left, vector to its right. */
export function SplitDivider({ position, onPositionChange }: SplitDividerProps) {
  const drag = (event: PointerEvent<HTMLDivElement>) => {
    if (!event.currentTarget.hasPointerCapture(event.pointerId)) return
    const bounds = event.currentTarget.parentElement?.getBoundingClientRect()
    if (bounds === undefined || bounds.width === 0) return
    onPositionChange(clamp((event.clientX - bounds.left) / bounds.width))
  }

  const nudge = (event: KeyboardEvent<HTMLDivElement>) => {
    const target =
      event.key === 'ArrowLeft'
        ? position - KEY_STEP
        : event.key === 'ArrowRight'
          ? position + KEY_STEP
          : event.key === 'Home'
            ? 0
            : event.key === 'End'
              ? 1
              : null
    if (target === null) return
    event.preventDefault()
    onPositionChange(clamp(target))
  }

  return (
    <div
      role="slider"
      tabIndex={0}
      aria-label="Split position between original and vector"
      aria-orientation="horizontal"
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={Math.round(position * 100)}
      className="group absolute inset-y-0 z-10 flex w-6 -translate-x-1/2 cursor-ew-resize touch-none justify-center focus-visible:outline-none"
      style={{ left: `${position * 100}%` }}
      onPointerDown={(event) => {
        if (event.button !== 0) return
        // The viewport pans on drag; a drag that starts on the divider moves the divider instead.
        event.stopPropagation()
        event.currentTarget.setPointerCapture(event.pointerId)
      }}
      onPointerMove={drag}
      onKeyDown={nudge}
    >
      <div className="h-full w-px bg-brand" />
      <div className="absolute top-1/2 flex h-7 w-7 -translate-y-1/2 items-center justify-center rounded-full border border-brand bg-card text-brand shadow-sm group-focus-visible:ring-2 group-focus-visible:ring-ring group-focus-visible:ring-offset-2 group-focus-visible:ring-offset-background">
        <ChevronsLeftRight className="h-4 w-4" aria-hidden />
      </div>
    </div>
  )
}
