/**
 * Recognising "paste an image": the Cmd/Ctrl+V key press and the webview's `paste` event. Which
 * of the two a webview delivers when nothing editable has focus differs between platforms, so
 * the app listens for both and `PasteGate` makes sure one paste is handled once.
 */

export interface KeyPress {
  key: string
  metaKey: boolean
  ctrlKey: boolean
  altKey: boolean
  shiftKey: boolean
  repeat: boolean
}

/** Cmd+V or Ctrl+V, pressed once, with no other modifier. */
export function isPasteShortcut(event: KeyPress): boolean {
  return (
    event.key.toLowerCase() === 'v' &&
    (event.metaKey || event.ctrlKey) &&
    !event.altKey &&
    !event.shiftKey &&
    !event.repeat
  )
}

export interface PasteTarget {
  tagName: string
  type?: string
  isContentEditable?: boolean
}

const NON_TEXT_INPUTS = new Set(['button', 'checkbox', 'color', 'file', 'image', 'radio', 'range', 'reset', 'submit'])

/** Whether a paste aimed at `target` belongs to a text field rather than to the app. */
export function takesTextPaste(target: PasteTarget | null): boolean {
  if (target === null) return false
  if (target.isContentEditable === true) return true
  const tag = target.tagName.toUpperCase()
  if (tag === 'TEXTAREA') return true
  return tag === 'INPUT' && !NON_TEXT_INPUTS.has((target.type ?? 'text').toLowerCase())
}

/** How close together two reports must be to count as the same paste. */
const SAME_PASTE_MS = 300

/** Admits the first report of a paste and turns away the echo that follows it. */
export class PasteGate {
  private lastAt = Number.NEGATIVE_INFINITY

  /** `now` is a millisecond clock reading, such as `performance.now()`. */
  admit(now: number): boolean {
    if (now - this.lastAt < SAME_PASTE_MS) return false
    this.lastAt = now
    return true
  }
}
