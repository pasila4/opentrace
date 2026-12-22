import { getCurrentWebview } from '@tauri-apps/api/webview'
import { useEffect, useRef, useState } from 'react'

/**
 * Listens for files dragged onto the window. Calls `onDrop` with the first dropped file's
 * absolute path and reports whether a drag is currently hovering.
 */
export function useFileDrop(onDrop: (path: string) => void): boolean {
  const [hovering, setHovering] = useState(false)
  const handler = useRef(onDrop)
  handler.current = onDrop

  useEffect(() => {
    const unlisten = getCurrentWebview().onDragDropEvent((event) => {
      if (event.payload.type === 'enter') {
        setHovering(true)
      } else if (event.payload.type === 'leave') {
        setHovering(false)
      } else if (event.payload.type === 'drop') {
        setHovering(false)
        const [path] = event.payload.paths
        if (path !== undefined) handler.current(path)
      }
    })
    return () => {
      void unlisten.then((stop) => stop())
    }
  }, [])

  return hovering
}
