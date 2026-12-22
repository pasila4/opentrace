import { describe, expect, it } from 'vitest'

import { ACTUAL_SIZE, contentRect, fitView, panBy, wheelZoom, zoomAt, zoomLabel } from '@/lib/viewport'

const PANE = { width: 800, height: 600 }

describe('zoomAt', () => {
  it('keeps the image point under the cursor where it is', () => {
    // At 100% and centred, the cursor 100 px right of the pane centre is over the image point
    // 100 px right of the image centre. At 200% that point sits 200 px from the image centre,
    // so the centre has to move 100 px left.
    expect(zoomAt(ACTUAL_SIZE, 2, { x: 100, y: -50 })).toEqual({ zoom: 2, x: -100, y: 50 })
  })

  it('zooms about the pane centre without moving a centred image', () => {
    expect(zoomAt(ACTUAL_SIZE, 4, { x: 0, y: 0 })).toEqual({ zoom: 4, x: 0, y: 0 })
  })

  it('never goes below 25% or above 1600%', () => {
    expect(zoomAt(ACTUAL_SIZE, 0.01, { x: 0, y: 0 }).zoom).toBe(0.25)
    expect(zoomAt(ACTUAL_SIZE, 100, { x: 0, y: 0 }).zoom).toBe(16)
  })

  it('does not drift when the zoom is already at its limit', () => {
    const atLimit = { zoom: 16, x: 30, y: -20 }

    expect(zoomAt(atLimit, 32, { x: 200, y: 200 })).toEqual(atLimit)
  })
})

describe('wheelZoom', () => {
  it('zooms in when the wheel moves up and out when it moves down', () => {
    expect(wheelZoom(ACTUAL_SIZE, -100, { x: 0, y: 0 }).zoom).toBeGreaterThan(1)
    expect(wheelZoom(ACTUAL_SIZE, 100, { x: 0, y: 0 }).zoom).toBeLessThan(1)
  })

  it('undoes a step up with an equal step down', () => {
    const anchor = { x: 120, y: 40 }
    const there = wheelZoom(ACTUAL_SIZE, -240, anchor)
    const back = wheelZoom(there, 240, anchor)

    expect(back.zoom).toBeCloseTo(1, 10)
    expect(back.x).toBeCloseTo(0, 10)
    expect(back.y).toBeCloseTo(0, 10)
  })

  it('stays within 25% to 1600% however far the wheel turns', () => {
    expect(wheelZoom(ACTUAL_SIZE, -1e6, { x: 0, y: 0 }).zoom).toBe(16)
    expect(wheelZoom(ACTUAL_SIZE, 1e6, { x: 0, y: 0 }).zoom).toBe(0.25)
  })
})

describe('zooming an image that only fits below 25%', () => {
  const FIT = 0.152
  const fitted = { zoom: FIT, x: 0, y: 0 }
  const centre = { x: 0, y: 0 }

  it('zooms in smoothly from the fitted view instead of jumping to 25%', () => {
    const next = wheelZoom(fitted, -100, centre, FIT)

    expect(next.zoom).toBeGreaterThan(FIT)
    expect(next.zoom).toBeLessThan(0.2)
  })

  it('zooms out no further than the fitted view', () => {
    expect(wheelZoom({ zoom: 1, x: 0, y: 0 }, 1e6, centre, FIT).zoom).toBe(FIT)
    expect(wheelZoom(fitted, 100, centre, FIT)).toEqual(fitted)
  })

  it('still stops at 25% when the image fits at a larger zoom', () => {
    expect(wheelZoom(ACTUAL_SIZE, 1e6, centre, 0.8).zoom).toBe(0.25)
  })

  it('never jumps when the view is already below the smallest zoom, as after the pane grew', () => {
    const small = { zoom: 0.072, x: 10, y: 5 }

    expect(wheelZoom(small, 100, centre, FIT)).toEqual(small)
    const closer = wheelZoom(small, -100, centre, FIT)
    expect(closer.zoom).toBeGreaterThan(0.072)
    expect(closer.zoom).toBeLessThan(0.1)
  })
})

describe('panBy', () => {
  it('moves the image by the dragged distance and keeps the zoom', () => {
    expect(panBy({ zoom: 2, x: 10, y: 20 }, 15, -5)).toEqual({ zoom: 2, x: 25, y: 15 })
  })
})

describe('fitView', () => {
  it('shrinks a large image to fit inside the padded pane, centred', () => {
    // 800 x 600 pane with 20 px padding leaves 760 x 560; a 1520 x 560 image is width-bound.
    expect(fitView({ width: 1520, height: 560 }, PANE, 20)).toEqual({ zoom: 0.5, x: 0, y: 0 })
  })

  it('enlarges a small image to fill the pane', () => {
    // A 56 x 56 icon is height-bound: 560 / 56.
    expect(fitView({ width: 56, height: 56 }, PANE, 20)).toEqual({ zoom: 10, x: 0, y: 0 })
  })

  it('shows the whole of an image too large to fit at 25%', () => {
    // A 5000 x 120 banner in an 800 x 600 pane: (800 - 40) / 5000.
    const view = fitView({ width: 5000, height: 120 }, PANE, 20)

    expect(view.zoom).toBeCloseTo(0.152, 10)
    const rect = contentRect(view, { width: 5000, height: 120 }, PANE)
    expect(rect.left).toBeCloseTo(20, 10)
    expect(rect.left + rect.width).toBeCloseTo(780, 10)
  })

  it('fits the image in a half-width pane, as side by side shows it', () => {
    const half = { width: 400, height: 600 }
    const view = fitView({ width: 5000, height: 120 }, half, 20)

    expect(view.zoom).toBeCloseTo(0.072, 10)
    expect(contentRect(view, { width: 5000, height: 120 }, half).width).toBeCloseTo(360, 10)
  })

  it('does not enlarge a tiny image beyond 1600%', () => {
    expect(fitView({ width: 4, height: 4 }, PANE, 20).zoom).toBe(16)
  })

  it('falls back to 100% before the pane has been measured', () => {
    expect(fitView({ width: 100, height: 100 }, { width: 0, height: 0 }, 20)).toEqual(ACTUAL_SIZE)
  })
})

describe('contentRect', () => {
  it('centres the image in the pane at 100%', () => {
    expect(contentRect(ACTUAL_SIZE, { width: 200, height: 100 }, PANE)).toEqual({
      left: 300,
      top: 250,
      width: 200,
      height: 100,
    })
  })

  it('scales about the image centre and applies the pan offset', () => {
    expect(contentRect({ zoom: 2, x: 50, y: -10 }, { width: 200, height: 100 }, PANE)).toEqual({
      left: 250,
      top: 190,
      width: 400,
      height: 200,
    })
  })
})

describe('zoomLabel', () => {
  it('shows the zoom as a whole percentage', () => {
    expect(zoomLabel({ zoom: 1, x: 0, y: 0 })).toBe('100%')
    expect(zoomLabel({ zoom: 0.25, x: 0, y: 0 })).toBe('25%')
    expect(zoomLabel({ zoom: 2.3456, x: 0, y: 0 })).toBe('235%')
    expect(zoomLabel({ zoom: 16, x: 0, y: 0 })).toBe('1600%')
  })

  it('shows a zoom below 10% to one decimal, so a fitted large image never reads 0%', () => {
    expect(zoomLabel({ zoom: 0.152, x: 0, y: 0 })).toBe('15%')
    expect(zoomLabel({ zoom: 0.072, x: 0, y: 0 })).toBe('7.2%')
    expect(zoomLabel({ zoom: 0.004, x: 0, y: 0 })).toBe('0.4%')
  })
})
