import { describe, expect, it } from 'vitest'

import { downscaleNotice, formatDimensions, transparencyLabel, upscaleUnavailableNotice } from '@/lib/imageInfo'

describe('formatDimensions', () => {
  it('joins width and height in pixels', () => {
    expect(formatDimensions({ width: 128, height: 96 })).toBe('128 × 96 px')
  })
})

describe('transparencyLabel', () => {
  it('names both states', () => {
    expect(transparencyLabel(true)).toBe('Transparent')
    expect(transparencyLabel(false)).toBe('Opaque')
  })
})

describe('downscaleNotice', () => {
  it('says what size was traced and that the SVG keeps the original size', () => {
    expect(downscaleNotice({ width: 8192, height: 64 })).toBe(
      'This image is larger than 4096 px, so it was traced at a reduced size. The SVG still measures 8192 × 64 px.',
    )
  })
})

describe('upscaleUnavailableNotice', () => {
  it('names the size above which the 2x upscale is unavailable', () => {
    expect(upscaleUnavailableNotice()).toBe(
      'Not available: this image is over 2048 px on its longest side, which is already large enough to trace well.',
    )
  })
})
