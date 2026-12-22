/**
 * Keeps the preview in step with the settings: opens images, retraces after a short pause when
 * a setting changes, and makes sure only the result for the latest request is ever shown.
 */
import { errorMessage, type TraceOptions, type TraceResult } from '@/lib/api'
import { fileName } from '@/lib/files'
import type { TraceSettings } from '@/lib/settings'

/** The backend commands a live trace needs. `imageId` is this side's number for the image being loaded. */
export interface TraceBackend {
  loadImage(path: string, imageId: number): Promise<unknown>
  /** Loads the image on the clipboard; rejects when the clipboard holds no image. */
  pasteImage(imageId: number): Promise<unknown>
  traceImage(settings: TraceSettings, options?: TraceOptions): Promise<TraceResult>
}

export interface Traced {
  /** Counts the images opened so far; changes whenever a result is for a newly opened image. */
  imageId: number
  /** File name of the traced image, or `PASTED_IMAGE_NAME` when it never had one. */
  name: string
  result: TraceResult
}

export interface LiveTraceState {
  /** The latest good trace; kept on screen while a newer one runs or after one fails. */
  traced: Traced | null
  /** A trace is running, or one was dropped for a newer request that is about to start. */
  busy: boolean
  /** Why the latest open or trace failed, ready to show to the user. */
  error: string | null
}

/** What a pasted image is called; the suggested save name becomes `pasted-image.svg`. */
export const PASTED_IMAGE_NAME = 'pasted-image'

/** How long settings must stay unchanged before they are traced. */
export const RETRACE_DELAY_MS = 250

export class LiveTrace {
  private state: LiveTraceState = { traced: null, busy: false, error: null }
  private readonly listeners = new Set<() => void>()
  private readonly backend: TraceBackend
  private readonly delayMs: number
  /** Resolves to the image the backend holds once it has been loaded. */
  private image: Promise<Omit<Traced, 'result'>> | null = null
  private opened = 0
  /** Number of the newest request; anything older may no longer change the state. */
  private latest = 0
  private timer: ReturnType<typeof setTimeout> | null = null

  constructor(backend: TraceBackend, options: { delayMs?: number } = {}) {
    this.backend = backend
    this.delayMs = options.delayMs ?? RETRACE_DELAY_MS
  }

  getState = (): LiveTraceState => this.state

  subscribe = (listener: () => void): (() => void) => {
    this.listeners.add(listener)
    return () => {
      this.listeners.delete(listener)
    }
  }

  /** Loads the image at `path` and traces it straight away. */
  open(path: string, settings: TraceSettings): void {
    void this.load(settings, fileName(path), (imageId) => this.backend.loadImage(path, imageId))
  }

  /**
   * Loads the image on the clipboard and traces it straight away. Resolves to whether there was
   * an image to load; when there was not, the open image stays as it was.
   */
  paste(settings: TraceSettings): Promise<boolean> {
    return this.load(settings, PASTED_IMAGE_NAME, (imageId) => this.backend.pasteImage(imageId))
  }

  private load(
    settings: TraceSettings,
    name: string,
    start: (imageId: number) => Promise<unknown>,
  ): Promise<boolean> {
    const previous = this.image
    const imageId = ++this.opened
    const loading = start(imageId).then(() => ({ imageId, name }))
    this.image = loading
    const loaded = loading.then(
      () => true,
      () => {
        // An image that cannot be loaded leaves the backend holding the image it had before.
        if (this.image === loading) this.image = previous
        return false
      },
    )
    void this.run(settings, false)
    return loaded
  }

  /** Traces `settings` once they have stayed unchanged for the debounce delay. */
  update(settings: TraceSettings): void {
    if (this.image === null) return
    // Whatever is running is for older settings now, so its result must not appear.
    this.supersede()
    this.timer = setTimeout(() => void this.run(settings, false), this.delayMs)
  }

  /** Traces `settings` now, redoing the whole trace instead of reusing cached work. */
  retrace(settings: TraceSettings): void {
    if (this.image === null) return
    void this.run(settings, true)
  }

  /** Cancels the pending trace and stops reporting results. */
  dispose(): void {
    this.supersede()
  }

  private supersede(): number {
    if (this.timer !== null) clearTimeout(this.timer)
    this.timer = null
    return ++this.latest
  }

  private async run(settings: TraceSettings, fresh: boolean): Promise<void> {
    const request = this.supersede()
    const image = this.image
    if (image === null) return
    this.setState({ ...this.state, busy: true, error: null })
    try {
      const loaded = await image
      const result = await this.backend.traceImage(settings, { fresh })
      if (request !== this.latest) return
      this.setState({ traced: { ...loaded, result }, busy: false, error: null })
    } catch (reason) {
      // A superseded trace is cancelled by the backend; that is not an error worth showing.
      if (request !== this.latest) return
      this.setState({ ...this.state, busy: false, error: errorMessage(reason) })
    }
  }

  private setState(next: LiveTraceState): void {
    this.state = next
    for (const listener of this.listeners) listener()
  }
}
