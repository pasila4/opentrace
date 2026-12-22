import { describe, expect, it } from 'vitest'

import { downscaleNotice, formatDimensions, formatFileSize, transparencyLabel } from '@/lib/imageInfo'

describe('formatFileSize', () => {
  it('shows small files in bytes', () => {
    expect(formatFileSize(0)).toBe('0 B')
    expect(formatFileSize(1023)).toBe('1023 B')
  })

  it('shows kilobytes with one decimal', () => {
    expect(formatFileSize(1024)).toBe('1.0 KB')
    expect(formatFileSize(1536)).toBe('1.5 KB')
    expect(formatFileSize(250_000)).toBe('244.1 KB')
  })

  it('shows megabytes with one decimal', () => {
    expect(formatFileSize(1024 * 1024)).toBe('1.0 MB')
    expect(formatFileSize(5_767_168)).toBe('5.5 MB')
  })

  it('never rounds kilobytes up to 1024', () => {
    expect(formatFileSize(1024 * 1024 - 1)).toBe('1.0 MB')
  })
})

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
