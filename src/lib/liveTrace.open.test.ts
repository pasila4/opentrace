/**
 * Opening, dropping and pasting an image while the app keeps reporting its settings, as the
 * window does: a dropped file is opened by path exactly like a chosen one, so `open` covers both.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import type { TraceResult } from '@/lib/api'
import { LiveTrace, type LiveTraceState, type TraceBackend } from '@/lib/liveTrace'
import { initialTuning, tuningReducer, type Tuning } from '@/lib/presets'
import { CANVA_LOGO_SETTINGS, type TraceSettings } from '@/lib/settings'

const NOT_AN_IMAGE = 'The image could not be decoded. It may be damaged.'
const NO_CLIPBOARD_IMAGE = 'There is no image on the clipboard.'
const NOTHING_TO_TRACE = 'The image is fully transparent, so there is nothing to trace.'

interface TraceCall {
  settings: TraceSettings
  resolve: (result: TraceResult) => void
  reject: (reason: unknown) => void
}

interface LoadCall {
  resolve: () => void
  reject: (reason: unknown) => void
}

/** A backend whose loads and traces finish only when the test says so. */
function fakeBackend() {
  const traces: TraceCall[] = []
  const loads: LoadCall[] = []
  const load = () =>
    new Promise<void>((resolve, reject) => {
      loads.push({ resolve, reject })
    })
  const backend: TraceBackend = {
    loadImage: load,
    pasteImage: load,
    traceImage: (settings) =>
      new Promise<TraceResult>((resolve, reject) => {
        traces.push({ settings, resolve, reject })
      }),
  }
  return { backend, traces, loads }
}

/** A trace result told apart from others by its `traceMs`. */
function resultWith(traceMs: number): TraceResult {
  return {
    svg: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 8 8" width="8" height="8">\n</svg>\n`,
    stats: { traceMs },
    image: { width: 8, height: 8, fileSize: 120, hasTransparency: false, canUpscale: true },
    downscaled: false,
    background: { status: 'notRequested' },
  }
}

const withSpeckle = (filterSpeckle: number): TraceSettings => ({ ...CANVA_LOGO_SETTINGS, filterSpeckle })

const settle = () => vi.advanceTimersByTimeAsync(0)
/** Long enough for any debounced trace to have started. */
const wait = () => vi.advanceTimersByTimeAsync(1000)

/** The two ways an image arrives: by path (file picker or drop) and from the clipboard. */
const WAYS = [
  { way: 'an opened or dropped file', load: (live: LiveTrace, settings: TraceSettings) => live.open('/logos/next.png', settings) },
  { way: 'a pasted image', load: (live: LiveTrace, settings: TraceSettings) => live.paste(settings) },
] as const

/** A fresh `LiveTrace` with every state it publishes recorded. */
function watched() {
  const fake = fakeBackend()
  const live = new LiveTrace(fake.backend)
  const states: LiveTraceState[] = []
  live.subscribe(() => states.push(live.getState()))
  return { ...fake, live, states }
}

/** Opens a first image and finishes its trace. */
async function opened() {
  const session = watched()
  void session.live.open('/logos/mark.png', CANVA_LOGO_SETTINGS)
  session.loads[0].resolve()
  await settle()
  session.traces[0].resolve(resultWith(3))
  await settle()
  return session
}

beforeEach(() => {
  vi.useFakeTimers()
})

afterEach(() => {
  vi.useRealTimers()
})

describe.each(WAYS)('LiveTrace with $way', ({ load }) => {
  it('traces once when the app reports the settings it was just opened with', async () => {
    const { live, loads, traces } = watched()

    void load(live, withSpeckle(7))
    // The window's settings effect runs again with an equal settings object.
    live.update(withSpeckle(7))
    loads[0].resolve()
    await settle()
    live.update(withSpeckle(7))
    await wait()

    expect(traces.map((call) => call.settings)).toEqual([withSpeckle(7)])
    traces[0].resolve(resultWith(3))
    await settle()
    expect(live.getState()).toMatchObject({ traced: { imageId: 1 }, busy: false, error: null })
  })

  it('reports a load that fails with no image open and is not left busy', async () => {
    const { live, loads, traces } = watched()

    const loaded = load(live, CANVA_LOGO_SETTINGS)
    live.update({ ...CANVA_LOGO_SETTINGS })
    expect(live.getState().busy).toBe(true)
    loads[0].reject(NOT_AN_IMAGE)
    await wait()

    await expect(loaded).resolves.toBe(false)
    expect(traces).toHaveLength(0)
    expect(live.getState()).toEqual({ traced: null, busy: false, error: NOT_AN_IMAGE })
  })

  it('reports a load that fails even when the settings really changed meanwhile', async () => {
    const { live, loads, traces } = watched()

    void load(live, CANVA_LOGO_SETTINGS)
    live.update(withSpeckle(9))
    loads[0].reject(NOT_AN_IMAGE)
    await wait()

    expect(traces).toHaveLength(0)
    expect(live.getState()).toEqual({ traced: null, busy: false, error: NOT_AN_IMAGE })
  })

  it('reports a load that fails over an open image, which stays and is not retraced', async () => {
    const { live, loads, traces } = await opened()

    void load(live, CANVA_LOGO_SETTINGS)
    live.update({ ...CANVA_LOGO_SETTINGS })
    loads[1].reject(NOT_AN_IMAGE)
    await wait()

    expect(traces).toHaveLength(1)
    expect(live.getState()).toMatchObject({
      traced: { imageId: 1, name: 'mark.png', result: resultWith(3) },
      busy: false,
      error: NOT_AN_IMAGE,
    })
  })

  it('leaves a pending settings change alone when the load fails', async () => {
    const { live, loads, traces } = await opened()
    live.update(withSpeckle(9))

    void load(live, withSpeckle(9))
    loads[1].reject(NO_CLIPBOARD_IMAGE)
    await settle()

    expect(live.getState().error).toBe(NO_CLIPBOARD_IMAGE)

    await wait()

    expect(traces.map((call) => call.settings.filterSpeckle)).toEqual([4, 9])
    traces[1].resolve(resultWith(2))
    await settle()
    expect(live.getState()).toMatchObject({ traced: { imageId: 1, result: resultWith(2) }, busy: false })
  })

  it('leaves a running trace alone when the load fails', async () => {
    const { live, loads, traces } = await opened()
    live.update(withSpeckle(9))
    await wait()

    void load(live, withSpeckle(9))
    loads[1].reject(NO_CLIPBOARD_IMAGE)
    await settle()
    traces[1].resolve(resultWith(2))
    await wait()

    expect(traces).toHaveLength(2)
    expect(live.getState()).toMatchObject({ traced: { imageId: 1, result: resultWith(2) }, busy: false })
  })

  it('shows no image when the first trace of a new image fails', async () => {
    const { live, loads, traces } = await opened()

    void load(live, CANVA_LOGO_SETTINGS)
    loads[1].resolve()
    await settle()
    traces[1].reject(NOTHING_TO_TRACE)
    await settle()

    // Not the first image's vector with the controls acting on the second image.
    expect(live.getState()).toEqual({ traced: null, busy: false, error: NOTHING_TO_TRACE })
  })

  it('keeps the vector of an image whose later trace fails', async () => {
    const { live, loads, traces } = await opened()
    void load(live, CANVA_LOGO_SETTINGS)
    loads[1].resolve()
    await settle()
    traces[1].resolve(resultWith(5))
    await settle()

    live.update(withSpeckle(9))
    await wait()
    traces[2].reject('Tracing failed.')
    await settle()

    expect(live.getState()).toMatchObject({ traced: { imageId: 2, result: resultWith(5) }, error: 'Tracing failed.' })
  })

  it('traces a new image with the settings chosen while it was loading', async () => {
    const { live, loads, traces } = watched()

    void load(live, CANVA_LOGO_SETTINGS)
    live.update(withSpeckle(9))
    loads[0].resolve()
    await wait()
    traces.at(-1)?.resolve(resultWith(2))
    await settle()

    expect(traces.at(-1)?.settings).toEqual(withSpeckle(9))
    expect(live.getState()).toMatchObject({ traced: { imageId: 1, result: resultWith(2) }, busy: false })
  })

  it('never reports the cancellation of the trace a new image interrupts', async () => {
    const { live, loads, traces, states } = await opened()
    live.update(withSpeckle(9))
    await wait()

    void load(live, CANVA_LOGO_SETTINGS)
    // The backend cancels the running trace as it takes the new image.
    traces[1].reject('The trace was cancelled.')
    await settle()
    loads[1].resolve()
    await settle()
    traces[2].resolve(resultWith(5))
    await settle()

    expect(states.map((state) => state.error).filter((error) => error !== null)).toEqual([])
    expect(live.getState()).toMatchObject({ traced: { imageId: 2 }, busy: false, error: null })
  })

  it('reports a trace that fails while a load that then fails was running', async () => {
    const { live, loads, traces } = await opened()
    live.update(withSpeckle(9))
    await wait()

    void load(live, CANVA_LOGO_SETTINGS)
    traces[1].reject('Tracing failed.')
    await settle()
    loads[1].reject(NO_CLIPBOARD_IMAGE)
    await settle()

    expect(live.getState()).toMatchObject({ traced: { imageId: 1 }, busy: false, error: 'Tracing failed.' })
  })
})

describe.each(WAYS)('the window loading $way with the 2x upscale switched off', ({ load }) => {
  /** The settings state of the window and the effect that reports each new settings object. */
  function windowOn(live: LiveTrace) {
    let tuning: Tuning = initialTuning()
    const dispatch = (action: Parameters<typeof tuningReducer>[1]) => {
      const next = tuningReducer(tuning, action)
      if (next.settings !== tuning.settings) live.update(next.settings)
      tuning = next
    }
    /** What `App` does for a new image: load it without the upscale, then switch the toggle off. */
    const loadImage = async () => {
      if (await load(live, { ...tuning.settings, upscale: false })) {
        dispatch({ type: 'set', key: 'upscale', value: false })
      }
    }
    return { dispatch, loadImage, settings: () => tuning.settings }
  }

  it.each([false, true])('loads and traces exactly once when the upscale was %s', async (upscale) => {
    const { live, loads, traces } = await opened()
    const app = windowOn(live)
    app.dispatch({ type: 'set', key: 'upscale', value: upscale })
    await wait()
    traces.at(-1)?.resolve(resultWith(3))
    await settle()
    const before = traces.length

    const loading = app.loadImage()
    loads[1].resolve()
    await loading
    await wait()

    expect(traces.slice(before).map((call) => call.settings.upscale)).toEqual([false])
    expect(app.settings().upscale).toBe(false)
  })

  it('keeps the upscale on, and the error visible, when the load fails', async () => {
    const { live, loads, traces } = await opened()
    const app = windowOn(live)
    app.dispatch({ type: 'set', key: 'upscale', value: true })
    await wait()
    traces[1].resolve(resultWith(3))
    await settle()

    const loading = app.loadImage()
    loads[1].reject(NOT_AN_IMAGE)
    await loading
    await wait()

    expect(traces).toHaveLength(2)
    expect(app.settings().upscale).toBe(true)
    expect(live.getState()).toMatchObject({ traced: { imageId: 1 }, busy: false, error: NOT_AN_IMAGE })
  })
})
