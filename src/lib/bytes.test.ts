import { describe, expect, it } from 'vitest'

import { formatBytes } from '@/lib/bytes'
import { canvaCheck } from '@/lib/canva'

describe('formatBytes', () => {
  it('shows small files in bytes', () => {
    expect(formatBytes(0)).toBe('0 B')
    expect(formatBytes(1023)).toBe('1023 B')
  })

  it('shows kilobytes with one decimal', () => {
    expect(formatBytes(1024)).toBe('1.0 KB')
    expect(formatBytes(1536)).toBe('1.5 KB')
    expect(formatBytes(250_000)).toBe('244.1 KB')
  })

  it('shows megabytes with one decimal', () => {
    expect(formatBytes(1024 * 1024)).toBe('1.0 MB')
    expect(formatBytes(5_767_168)).toBe('5.5 MB')
  })

  it('never rounds kilobytes up to 1024', () => {
    expect(formatBytes(1024 * 1024 - 1)).toBe('1.0 MB')
  })
})

describe('sizes across the app', () => {
  it('reads the same in the export bar and in the Canva size warning', () => {
    const bytes = 3_276_800

    expect(formatBytes(bytes)).toBe('3.1 MB')
    expect(canvaCheck({ colors: 3, bytes }).sizeWarning).toBe(
      'This SVG is 3.1 MB. Canva may refuse uploads over 3 MB.',
    )
  })

  it('never shows a tiny SVG as zero', () => {
    expect(formatBytes(101)).toBe('101 B')
  })
})
