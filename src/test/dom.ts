/**
 * What jsdom lacks and the components need. Import this first in a component test, which must
 * also start with `// @vitest-environment jsdom`.
 */
import { cleanup } from '@testing-library/react'
import { afterEach } from 'vitest'

class NoResizeObserver implements ResizeObserver {
  observe() {}
  unobserve() {}
  disconnect() {}
}
globalThis.ResizeObserver ??= NoResizeObserver

window.matchMedia ??= (query: string): MediaQueryList => ({
  matches: false,
  media: query,
  onchange: null,
  addEventListener() {},
  removeEventListener() {},
  addListener() {},
  removeListener() {},
  dispatchEvent: () => false,
})

// Radix asks these of the elements it positions and captures pointers on.
Element.prototype.scrollIntoView ??= () => {}
Element.prototype.hasPointerCapture ??= () => false
Element.prototype.setPointerCapture ??= () => {}
Element.prototype.releasePointerCapture ??= () => {}

// Node's own `localStorage` shadows jsdom's and does nothing without a file behind it.
class MemoryStorage implements Storage {
  private readonly items = new Map<string, string>()
  get length() {
    return this.items.size
  }
  clear() {
    this.items.clear()
  }
  getItem(key: string) {
    return this.items.get(key) ?? null
  }
  key(index: number) {
    return [...this.items.keys()][index] ?? null
  }
  removeItem(key: string) {
    this.items.delete(key)
  }
  setItem(key: string, value: string) {
    this.items.set(key, value)
  }
}
Object.defineProperty(window, 'localStorage', { value: new MemoryStorage(), configurable: true })

afterEach(() => {
  cleanup()
  window.localStorage.clear()
})
