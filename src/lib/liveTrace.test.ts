import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import type { TraceResult } from '@/lib/api'
import { LiveTrace, type TraceBackend } from '@/lib/liveTrace'
import { CANVA_LOGO_SETTINGS, type TraceSettings } from '@/lib/settings'

interface TraceCall {
  settings: TraceSettings
  fresh: boolean
  resolve: (result: TraceResult) => void
  reject: (reason: unknown) => void
}

/** A backend whose traces finish only when the test says so. */
function fakeBackend() {
  const traces: TraceCall[] = []
  const loads: string[] = []
  let failLoad: string | null = null
  const backend: TraceBackend = {
    loadImage: async (path) => {
      loads.push(path)
      if (failLoad !== null) throw failLoad
    },
    pasteImage: async () => {},
    traceImage: (settings, options) =>
      new Promise<TraceResult>((resolve, reject) => {
        traces.push({ settings, fresh: options?.fresh === true, resolve, reject })
      }),
  }
  return {
    backend,
    traces,
    loads,
    failNextLoads: (message: string | null) => {
      failLoad = message
    },
  }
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

/** Lets every pending promise callback run without moving the clock. */
const settle = () => vi.advanceTimersByTimeAsync(0)

/** Opens an image and finishes its first trace. */
async function opened() {
  const fake = fakeBackend()
  const live = new LiveTrace(fake.backend)
  live.open('/logos/mark.png', CANVA_LOGO_SETTINGS)
  await settle()
  fake.traces[0].resolve(resultWith(3))
  await settle()
  return { ...fake, live }
}

beforeEach(() => {
  vi.useFakeTimers()
})

afterEach(() => {
  vi.useRealTimers()
})

describe('LiveTrace', () => {
  it('starts idle with nothing traced', () => {
    const live = new LiveTrace(fakeBackend().backend)

    expect(live.getState()).toEqual({ traced: null, busy: false, error: null })
  })

  it('loads an opened image, traces it at once and is busy until the result arrives', async () => {
    const { backend, traces, loads } = fakeBackend()
    const live = new LiveTrace(backend)

    live.open('/logos/mark.png', withSpeckle(7))
    await settle()

    expect(loads).toEqual(['/logos/mark.png'])
    expect(traces.map((call) => call.settings)).toEqual([withSpeckle(7)])
    expect(live.getState()).toEqual({ traced: null, busy: true, error: null })

    traces[0].resolve(resultWith(3))
    await settle()

    expect(live.getState()).toMatchObject({
      traced: { imageId: 1, name: 'mark.png', result: resultWith(3) },
      busy: false,
      error: null,
    })
  })

  it('does not trace a settings change until 250 ms have passed', async () => {
    const { live, traces } = await opened()

    live.update(withSpeckle(8))
    await vi.advanceTimersByTimeAsync(249)

    expect(traces).toHaveLength(1)
    expect(live.getState().busy).toBe(false)

    await vi.advanceTimersByTimeAsync(1)

    expect(traces).toHaveLength(2)
    expect(traces[1].settings).toEqual(withSpeckle(8))
    expect(traces[1].fresh).toBe(false)
    expect(live.getState().busy).toBe(true)
  })

  it('traces only the last of a burst of changes', async () => {
    const { live, traces } = await opened()

    for (const speckle of [5, 6, 7, 8]) {
      live.update(withSpeckle(speckle))
      await vi.advanceTimersByTimeAsync(100)
    }
    await vi.advanceTimersByTimeAsync(250)

    expect(traces.slice(1).map((call) => call.settings.filterSpeckle)).toEqual([8])
  })

  it('never shows the result of a trace that newer settings have superseded', async () => {
    const { live, traces } = await opened()
    live.update(withSpeckle(5))
    await vi.advanceTimersByTimeAsync(250)
    live.update(withSpeckle(9))
    await vi.advanceTimersByTimeAsync(250)

    // The newer trace finishes first, then the older one straggles in.
    traces[2].resolve(resultWith(4))
    await settle()
    traces[1].resolve(resultWith(2))
    await settle()

    expect(live.getState().traced?.result.stats.traceMs).toBe(4)
    expect(live.getState().busy).toBe(false)
  })

  it('drops a running trace as soon as the settings change, before the new trace starts', async () => {
    const { live, traces } = await opened()
    live.update(withSpeckle(5))
    await vi.advanceTimersByTimeAsync(250)

    live.update(withSpeckle(9))
    traces[1].resolve(resultWith(2))
    await settle()

    expect(live.getState().traced?.result.stats.traceMs).toBe(3)
    expect(live.getState().busy).toBe(true)

    await vi.advanceTimersByTimeAsync(250)
    traces[2].resolve(resultWith(4))
    await settle()

    expect(live.getState().traced?.result.stats.traceMs).toBe(4)
    expect(live.getState().busy).toBe(false)
  })

  it('ignores the cancellation error of a superseded trace', async () => {
    const { live, traces } = await opened()
    live.update(withSpeckle(5))
    await vi.advanceTimersByTimeAsync(250)
    live.update(withSpeckle(9))
    await vi.advanceTimersByTimeAsync(250)

    traces[1].reject('The trace was cancelled.')
    await settle()

    expect(live.getState()).toMatchObject({ busy: true, error: null })
  })

  it('reports a failed trace, keeps the last good result, and clears the error on the next trace', async () => {
    const { live, traces } = await opened()
    live.update(withSpeckle(5))
    await vi.advanceTimersByTimeAsync(250)

    traces[1].reject('Tracing failed: out of shapes')
    await settle()

    expect(live.getState()).toMatchObject({
      traced: { imageId: 1, name: 'mark.png', result: resultWith(3) },
      busy: false,
      error: 'Tracing failed: out of shapes',
    })

    live.update(withSpeckle(6))
    await vi.advanceTimersByTimeAsync(250)

    expect(live.getState()).toMatchObject({ busy: true, error: null })
  })

  it('retraces immediately and asks the backend for a fresh trace', async () => {
    const { live, traces } = await opened()
    live.update(withSpeckle(5))

    live.retrace(withSpeckle(6))
    await settle()

    expect(traces).toHaveLength(2)
    expect(traces[1]).toMatchObject({ settings: withSpeckle(6), fresh: true })
    expect(live.getState().busy).toBe(true)

    // The debounced change that Retrace overtook must not fire afterwards.
    await vi.advanceTimersByTimeAsync(500)

    expect(traces).toHaveLength(2)
  })

  it('does nothing on a settings change or Retrace while no image is open', async () => {
    const { backend, traces } = fakeBackend()
    const live = new LiveTrace(backend)

    live.update(withSpeckle(5))
    live.retrace(withSpeckle(5))
    await vi.advanceTimersByTimeAsync(500)

    expect(traces).toHaveLength(0)
    expect(live.getState()).toEqual({ traced: null, busy: false, error: null })
  })

  it('reports an image that cannot be opened and keeps tracing the previous one', async () => {
    const { live, traces, failNextLoads } = await opened()
    failNextLoads('"notes.gif" is not a supported image.')

    live.open('/logos/notes.gif', CANVA_LOGO_SETTINGS)
    await settle()

    expect(traces).toHaveLength(1)
    expect(live.getState()).toMatchObject({
      traced: { imageId: 1, name: 'mark.png', result: resultWith(3) },
      busy: false,
      error: '"notes.gif" is not a supported image.',
    })

    live.update(withSpeckle(5))
    await vi.advanceTimersByTimeAsync(250)
    traces[1].resolve(resultWith(2))
    await settle()

    expect(live.getState().traced).toMatchObject({ imageId: 1, name: 'mark.png', result: resultWith(2) })
  })

  it('does not let a first image that failed to open enable tracing', async () => {
    const { backend, traces, failNextLoads } = fakeBackend()
    const live = new LiveTrace(backend)
    failNextLoads('The file could not be read.')

    live.open('/logos/missing.png', CANVA_LOGO_SETTINGS)
    await settle()
    live.update(withSpeckle(5))
    await vi.advanceTimersByTimeAsync(500)

    expect(traces).toHaveLength(0)
    expect(live.getState()).toEqual({ traced: null, busy: false, error: 'The file could not be read.' })
  })

  it('names the result after the newly opened image', async () => {
    const { live, traces } = await opened()

    live.open('C:\\art\\badge.webp', CANVA_LOGO_SETTINGS)
    await settle()
    traces[1].resolve(resultWith(5))
    await settle()

    expect(live.getState().traced).toMatchObject({ imageId: 2, name: 'badge.webp', result: resultWith(5) })
  })

  it('keeps the image id across retraces and changes it when the same file is opened again', async () => {
    const { live, traces } = await opened()
    live.retrace(withSpeckle(5))
    await settle()
    traces[1].resolve(resultWith(2))
    await settle()

    expect(live.getState().traced?.imageId).toBe(1)

    live.open('/logos/mark.png', CANVA_LOGO_SETTINGS)
    await settle()

    expect(live.getState().traced?.imageId).toBe(1)

    traces[2].resolve(resultWith(3))
    await settle()

    expect(live.getState().traced?.imageId).toBe(2)
  })

  it('gives every trace its own number, even a retrace that returns the same SVG', async () => {
    const { live, traces } = await opened()
    const first = live.getState().traced?.traceId

    live.update(withSpeckle(5))
    await vi.advanceTimersByTimeAsync(250)
    traces[1].resolve(resultWith(3))
    await settle()

    const second = live.getState().traced?.traceId
    expect(first).toBeTypeOf('number')
    expect(second).toBeTypeOf('number')
    expect(second).not.toBe(first)
  })

  it('tells subscribers about every change until they unsubscribe', async () => {
    const { backend, traces } = fakeBackend()
    const live = new LiveTrace(backend)
    const seen: boolean[] = []
    const unsubscribe = live.subscribe(() => seen.push(live.getState().busy))

    live.open('/logos/mark.png', CANVA_LOGO_SETTINGS)
    await settle()
    traces[0].resolve(resultWith(3))
    await settle()
    unsubscribe()
    live.retrace(CANVA_LOGO_SETTINGS)
    await settle()

    expect(seen).toEqual([true, false])
  })

  it('stops a pending trace when disposed', async () => {
    const { live, traces } = await opened()
    live.update(withSpeckle(5))

    live.dispose()
    await vi.advanceTimersByTimeAsync(500)

    expect(traces).toHaveLength(1)
  })

  it('accepts a custom debounce delay', async () => {
    const { backend, traces } = fakeBackend()
    const live = new LiveTrace(backend, { delayMs: 40 })
    live.open('/logos/mark.png', CANVA_LOGO_SETTINGS)
    await settle()
    traces[0].resolve(resultWith(3))
    await settle()

    live.update(withSpeckle(5))
    await vi.advanceTimersByTimeAsync(40)

    expect(traces).toHaveLength(2)
  })
})
