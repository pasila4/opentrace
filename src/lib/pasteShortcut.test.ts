import { describe, expect, it } from 'vitest'

import { isPasteShortcut, PasteGate, takesTextPaste } from '@/lib/pasteShortcut'

const key = (overrides: Partial<Parameters<typeof isPasteShortcut>[0]>) => ({
  key: 'v',
  metaKey: false,
  ctrlKey: false,
  altKey: false,
  shiftKey: false,
  repeat: false,
  ...overrides,
})

describe('isPasteShortcut', () => {
  it('accepts Cmd+V and Ctrl+V', () => {
    expect(isPasteShortcut(key({ metaKey: true }))).toBe(true)
    expect(isPasteShortcut(key({ ctrlKey: true }))).toBe(true)
  })

  it('accepts the key whatever Caps Lock makes of it', () => {
    expect(isPasteShortcut(key({ key: 'V', metaKey: true }))).toBe(true)
  })

  it('ignores V on its own and other shortcuts', () => {
    expect(isPasteShortcut(key({}))).toBe(false)
    expect(isPasteShortcut(key({ key: 'c', metaKey: true }))).toBe(false)
    expect(isPasteShortcut(key({ metaKey: true, shiftKey: true }))).toBe(false)
    expect(isPasteShortcut(key({ ctrlKey: true, altKey: true }))).toBe(false)
  })

  it('ignores the repeats of a held key', () => {
    expect(isPasteShortcut(key({ metaKey: true, repeat: true }))).toBe(false)
  })
})

describe('takesTextPaste', () => {
  it('is true for places the user types text into', () => {
    expect(takesTextPaste({ tagName: 'TEXTAREA' })).toBe(true)
    expect(takesTextPaste({ tagName: 'INPUT', type: 'text' })).toBe(true)
    expect(takesTextPaste({ tagName: 'INPUT', type: 'search' })).toBe(true)
    expect(takesTextPaste({ tagName: 'DIV', isContentEditable: true })).toBe(true)
  })

  it('is false for controls that hold no text, and for no target at all', () => {
    expect(takesTextPaste({ tagName: 'INPUT', type: 'color' })).toBe(false)
    expect(takesTextPaste({ tagName: 'INPUT', type: 'range' })).toBe(false)
    expect(takesTextPaste({ tagName: 'BUTTON' })).toBe(false)
    expect(takesTextPaste({ tagName: 'BODY', isContentEditable: false })).toBe(false)
    expect(takesTextPaste(null)).toBe(false)
  })
})

describe('PasteGate', () => {
  it('lets one paste through when the key press and the paste event both report it', () => {
    const gate = new PasteGate()

    expect(gate.admit(1000)).toBe(true)
    expect(gate.admit(1004)).toBe(false)
  })

  it('lets the next deliberate paste through', () => {
    const gate = new PasteGate()
    gate.admit(1000)

    expect(gate.admit(1600)).toBe(true)
  })
})
