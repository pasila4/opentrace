import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from 'react'

import { loadImage, traceImage } from '@/lib/api'
import { LiveTrace, type LiveTraceState } from '@/lib/liveTrace'
import type { TraceSettings } from '@/lib/settings'

export interface LiveTraceControls extends LiveTraceState {
  /** Loads the image at `path` and traces it with the current settings, changed by `overrides`. */
  open: (path: string, overrides?: Partial<TraceSettings>) => void
  /** Forces a fresh trace of the open image with the current settings. */
  retrace: () => void
}

/**
 * Traces the open image whenever `settings` change, after a short pause, and exposes the latest
 * result. Results for anything but the newest request are dropped.
 */
export function useLiveTrace(settings: TraceSettings): LiveTraceControls {
  const [live] = useState(() => new LiveTrace({ loadImage, traceImage }))
  const state = useSyncExternalStore(live.subscribe, live.getState)
  const current = useRef(settings)
  current.current = settings

  useEffect(() => {
    live.update(settings)
  }, [live, settings])
  useEffect(() => () => live.dispose(), [live])

  const open = useCallback(
    (path: string, overrides?: Partial<TraceSettings>) => live.open(path, { ...current.current, ...overrides }),
    [live],
  )
  const retrace = useCallback(() => live.retrace(current.current), [live])

  return { ...state, open, retrace }
}
