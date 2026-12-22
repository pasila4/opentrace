import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from 'react'

import { loadImage, pasteImage, traceImage } from '@/lib/api'
import { LiveTrace, type LiveTraceState } from '@/lib/liveTrace'
import type { TraceSettings } from '@/lib/settings'

export interface LiveTraceControls extends LiveTraceState {
  /** Loads the image at `path` and traces it with the current settings. */
  open: (path: string) => void
  /** Loads the image on the clipboard and traces it with the current settings. */
  paste: () => void
  /** Forces a fresh trace of the open image with the current settings. */
  retrace: () => void
}

/**
 * Traces the open image whenever `settings` change, after a short pause, and exposes the latest
 * result. Results for anything but the newest request are dropped.
 */
export function useLiveTrace(settings: TraceSettings): LiveTraceControls {
  const [live] = useState(() => new LiveTrace({ loadImage, pasteImage, traceImage }))
  const state = useSyncExternalStore(live.subscribe, live.getState)
  const current = useRef(settings)
  current.current = settings

  useEffect(() => {
    live.update(settings)
  }, [live, settings])
  useEffect(() => () => live.dispose(), [live])

  const open = useCallback((path: string) => live.open(path, current.current), [live])
  const paste = useCallback(() => live.paste(current.current), [live])
  const retrace = useCallback(() => live.retrace(current.current), [live])

  return { ...state, open, paste, retrace }
}
