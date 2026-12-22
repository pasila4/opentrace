/**
 * Keeps the preview in step with the settings: opens images, retraces after a short pause when
 * a setting changes, and makes sure only the result for the latest request is ever shown.
 */
import { errorMessage, type TraceOptions, type TraceResult } from '@/lib/api'
import { fileName } from '@/lib/files'
import { sameSettings, type TraceSettings } from '@/lib/settings'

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
  /** Numbers the trace that gave `result`; every trace, a retrace to the same SVG included, has its own. */
  traceId: number
  /** File name of the traced image, or `PASTED_IMAGE_NAME` when it never had one. */
  name: string
  result: TraceResult
}

export interface LiveTraceState {
  /**
   * The latest good trace; kept on screen while a newer one runs or after one fails. `null` again
   * when a newly loaded image could not be traced at all.
   */
  traced: Traced | null
  /** An image is loading, a trace is running, or one was dropped for a newer one about to start. */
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
  /** The image the backend holds; `null` until a first image has been loaded. */
  private image: Pick<Traced, 'imageId' | 'name'> | null = null
  private opened = 0
  /** The newest image still being loaded, with a promise that settles once its load is over. */
  private loading: { imageId: number; over: Promise<boolean> } | null = null
  /** The settings reported while `loading` was under way, to trace once the image is there. */
  private changedWhileLoading: TraceSettings | null = null
  /** The settings of the newest trace asked for, whether it is waiting, running or finished. */
  private requested: TraceSettings | null = null
  /** A trace is running or waiting to start. */
  private tracing = false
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

  /**
   * Loads the image at `path` and traces it straight away with `settings`. Resolves to whether
   * the image was loaded; when it was not, the open image and its traces stay as they were.
   */
  open(path: string, settings: TraceSettings): Promise<boolean> {
    return this.load(settings, fileName(path), (imageId) => this.backend.loadImage(path, imageId))
  }

  /**
   * Loads the image on the clipboard and traces it straight away with `settings`. Resolves to
   * whether there was an image to load; when there was not, the open image and its traces stay
   * as they were.
   */
  paste(settings: TraceSettings): Promise<boolean> {
    return this.load(settings, PASTED_IMAGE_NAME, (imageId) => this.backend.pasteImage(imageId))
  }

  private load(
    settings: TraceSettings,
    name: string,
    start: (imageId: number) => Promise<unknown>,
  ): Promise<boolean> {
    const imageId = ++this.opened
    const finish = async (): Promise<boolean> => {
      try {
        await start(imageId)
      } catch (reason) {
        // The backend still holds the image it had, so whatever trace is waiting or running for
        // that image carries on. Only the failure is reported.
        if (this.loading?.imageId === imageId) this.loading = null
        this.publish({ error: errorMessage(reason) })
        return false
      }
      // A newer load has started since: that image is the one to show.
      if (this.loading?.imageId !== imageId) return false
      this.loading = null
      this.image = { imageId, name }
      const changed = this.changedWhileLoading
      void this.run(settings, false)
      if (changed !== null) this.update(changed)
      return true
    }
    // Registered before the backend is called, so a load that fails at once still finds itself.
    const loading = { imageId, over: Promise.resolve(false) }
    this.loading = loading
    this.changedWhileLoading = null
    loading.over = finish()
    this.publish({ error: null })
    return loading.over
  }

  /**
   * Traces `settings` once they have stayed unchanged for the debounce delay. Settings equal to
   * those of the newest trace asked for change nothing: no trace is dropped and none is started.
   */
  update(settings: TraceSettings): void {
    if (this.loading !== null) this.changedWhileLoading = settings
    if (this.image === null) return
    if (this.requested !== null && sameSettings(settings, this.requested)) return
    // Whatever is running is for older settings now, so its result must not appear.
    this.supersede()
    this.requested = settings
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
    this.loading = null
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
    this.requested = settings
    this.tracing = true
    this.publish({ error: null })
    try {
      const result = await this.backend.traceImage(settings, { fresh })
      if (request !== this.latest) return
      this.tracing = false
      this.publish({ traced: { ...image, traceId: request, result }, error: null })
    } catch (reason) {
      // The backend cancels the running trace when it takes a new image. Whether that is what
      // happened is only known once the load is over, so the failure waits for it.
      while (this.loading !== null) await this.loading.over
      // A superseded trace is cancelled by the backend; that is not an error worth showing.
      if (request !== this.latest) return
      this.tracing = false
      // The vector of another image must not stay on screen: the controls act on this one now.
      const shown = this.state.traced
      this.publish({ traced: shown?.imageId === image.imageId ? shown : null, error: errorMessage(reason) })
    }
  }

  /** Publishes `change` on top of the current state; `busy` follows from the work under way. */
  private publish(change: Partial<Omit<LiveTraceState, 'busy'>>): void {
    const next = { ...this.state, ...change, busy: this.tracing || this.loading !== null }
    const { traced, busy, error } = this.state
    if (next.traced === traced && next.busy === busy && next.error === error) return
    this.state = next
    for (const listener of this.listeners) listener()
  }
}
