import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import type { TraceResult } from '@/lib/api'
import { svgFileName } from '@/lib/export'
import { LiveTrace, type TraceBackend } from '@/lib/liveTrace'
import { allEdits, NO_EDITS, reducePaletteEdits, type PaletteEditState } from '@/lib/paletteEdits'
import { CANVA_LOGO_SETTINGS } from '@/lib/settings'

vi.mock('@tauri-apps/api/core', () => ({ invoke: vi.fn() }))
vi.mock('@tauri-apps/plugin-clipboard-manager', () => ({ writeText: vi.fn() }))
vi.mock('@tauri-apps/plugin-dialog', () => ({ save: vi.fn(), open: vi.fn() }))

const NO_IMAGE = 'There is no image on the clipboard. Copy an image or take a screenshot, then paste again.'

/** A backend with a clipboard the test controls; traces finish only when the test says so. */
function fakeBackend() {
  const calls: string[] = []
  const traces: ((result: TraceResult) => void)[] = []
  let clipboardHasImage = true
  const backend: TraceBackend = {
    loadImage: async (path, imageId) => {
      calls.push(`load ${path} as ${imageId}`)
    },
    pasteImage: async (imageId) => {
      calls.push(`paste as ${imageId}`)
      if (!clipboardHasImage) throw NO_IMAGE
    },
    traceImage: () =>
      new Promise<TraceResult>((resolve) => {
        calls.push('trace')
        traces.push(resolve)
      }),
  }
  return {
    backend,
    calls,
    traces,
    copyText: () => {
      clipboardHasImage = false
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

const settle = () => vi.advanceTimersByTimeAsync(0)

beforeEach(() => {
  vi.useFakeTimers()
})

afterEach(() => {
  vi.useRealTimers()
})

describe('LiveTrace paste', () => {
  it('loads the clipboard image and traces it at once', async () => {
    const { backend, calls, traces } = fakeBackend()
    const live = new LiveTrace(backend)

    live.paste(CANVA_LOGO_SETTINGS)
    await settle()

    expect(calls).toEqual(['paste as 1', 'trace'])
    expect(live.getState()).toMatchObject({ traced: null, busy: true, error: null })

    traces[0](resultWith(3))
    await settle()

    expect(live.getState()).toMatchObject({ traced: { imageId: 1, result: resultWith(3) }, busy: false })
  })

  it('gives a pasted image a name that saves as pasted-image.svg', async () => {
    const { backend, traces } = fakeBackend()
    const live = new LiveTrace(backend)

    live.paste(CANVA_LOGO_SETTINGS)
    await settle()
    traces[0](resultWith(3))
    await settle()

    expect(svgFileName(live.getState().traced?.name ?? '')).toBe('pasted-image.svg')
  })

  it('replaces the open image with the pasted one under a new image id', async () => {
    const { backend, calls, traces } = fakeBackend()
    const live = new LiveTrace(backend)
    live.open('/logos/mark.png', CANVA_LOGO_SETTINGS)
    await settle()
    traces[0](resultWith(3))
    await settle()

    live.paste(CANVA_LOGO_SETTINGS)
    await settle()
    traces[1](resultWith(5))
    await settle()

    expect(calls).toEqual(['load /logos/mark.png as 1', 'trace', 'paste as 2', 'trace'])
    expect(live.getState().traced).toMatchObject({ imageId: 2, result: resultWith(5) })
    expect(live.getState().traced?.name).not.toBe('mark.png')
  })

  it('explains a clipboard without an image and keeps the open image as it was', async () => {
    const { backend, calls, traces, copyText } = fakeBackend()
    const live = new LiveTrace(backend)
    live.open('/logos/mark.png', CANVA_LOGO_SETTINGS)
    await settle()
    traces[0](resultWith(3))
    await settle()
    copyText()

    live.paste(CANVA_LOGO_SETTINGS)
    await settle()

    expect(live.getState()).toMatchObject({
      traced: { imageId: 1, name: 'mark.png', result: resultWith(3) },
      busy: false,
      error: NO_IMAGE,
    })

    // The open image is still the one being tuned.
    live.update({ ...CANVA_LOGO_SETTINGS, filterSpeckle: 9 })
    await vi.advanceTimersByTimeAsync(250)
    traces[1](resultWith(2))
    await settle()

    expect(calls.slice(-2)).toEqual(['paste as 2', 'trace'])
    expect(live.getState()).toMatchObject({
      traced: { imageId: 1, name: 'mark.png', result: resultWith(2) },
      busy: false,
      error: null,
    })
  })

  it('does nothing harmful when text is pasted before any image is open', async () => {
    const { backend, calls, copyText } = fakeBackend()
    const live = new LiveTrace(backend)
    copyText()

    live.paste(CANVA_LOGO_SETTINGS)
    await settle()

    expect(calls).toEqual(['paste as 1'])
    expect(live.getState()).toEqual({ traced: null, busy: false, error: NO_IMAGE })
  })

  it('tells the caller whether an image was taken from the clipboard', async () => {
    const { backend, copyText } = fakeBackend()
    const live = new LiveTrace(backend)

    const withImage = live.paste(CANVA_LOGO_SETTINGS)
    await settle()
    copyText()
    const withText = live.paste(CANVA_LOGO_SETTINGS)
    await settle()

    await expect(withImage).resolves.toBe(true)
    await expect(withText).resolves.toBe(false)
  })

  describe('palette edits', () => {
    const LOGO = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 8 8" width="8" height="8">
<path d="M0,0Z" fill="#DC2828"/>
<path d="M1,0Z" fill="#FFFFFF"/>
</svg>
`
    const logoTrace: TraceResult = { ...resultWith(2), svg: LOGO }

    /** Reports the trace on screen to the edit list, as `usePaletteEdits` does for the app. */
    function reportTrace(edits: PaletteEditState, live: LiveTrace): PaletteEditState {
      const traced = live.getState().traced
      if (traced === null) return edits
      return reducePaletteEdits(edits, {
        type: 'traced',
        imageId: traced.imageId,
        traceId: traced.traceId,
        svg: traced.result.svg,
      })
    }

    async function openAndRecolor(live: LiveTrace, traces: ((result: TraceResult) => void)[]) {
      live.open('/logos/mark.png', CANVA_LOGO_SETTINGS)
      await settle()
      traces[0](logoTrace)
      await settle()
      return reducePaletteEdits(reportTrace(NO_EDITS, live), {
        type: 'apply',
        edit: { kind: 'recolor', from: '#DC2828', to: '#00AA55' },
      })
    }

    it('are forgotten when an image is pasted, even one that traces to the same SVG', async () => {
      const { backend, traces } = fakeBackend()
      const live = new LiveTrace(backend)
      let edits = await openAndRecolor(live, traces)
      expect(allEdits(edits)).toHaveLength(1)

      live.paste(CANVA_LOGO_SETTINGS)
      await settle()
      traces[1](logoTrace)
      await settle()
      edits = reportTrace(edits, live)

      expect(allEdits(edits)).toEqual([])
      expect(edits.lastReplay).toBeNull()
    })

    it('are kept when the clipboard holds no image', async () => {
      const { backend, traces, copyText } = fakeBackend()
      const live = new LiveTrace(backend)
      let edits = await openAndRecolor(live, traces)
      copyText()

      live.paste(CANVA_LOGO_SETTINGS)
      await settle()
      edits = reportTrace(edits, live)

      expect(allEdits(edits)).toEqual([{ kind: 'recolor', from: '#DC2828', to: '#00AA55' }])
    })
  })
})
