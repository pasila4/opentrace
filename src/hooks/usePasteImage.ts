import { useEffect, useRef } from 'react'

import { isPasteShortcut, PasteGate, takesTextPaste, type PasteTarget } from '@/lib/pasteShortcut'

function target(event: Event): PasteTarget | null {
  return event.target instanceof HTMLElement ? event.target : null
}

/**
 * Calls `onPaste` when the user presses Cmd/Ctrl+V anywhere in the window, except while typing
 * in a text field, where pasting keeps its usual meaning.
 */
export function usePasteImage(onPaste: () => void): void {
  const handler = useRef(onPaste)
  handler.current = onPaste

  useEffect(() => {
    const gate = new PasteGate()
    const paste = (event: Event) => {
      if (takesTextPaste(target(event))) return
      if (gate.admit(performance.now())) handler.current()
    }
    const onKeyDown = (event: KeyboardEvent) => {
      if (isPasteShortcut(event)) paste(event)
    }
    window.addEventListener('keydown', onKeyDown)
    window.addEventListener('paste', paste)
    return () => {
      window.removeEventListener('keydown', onKeyDown)
      window.removeEventListener('paste', paste)
    }
  }, [])
}
