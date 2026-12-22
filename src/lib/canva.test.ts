import { describe, expect, it } from 'vitest'

import { canvaCheck } from '@/lib/canva'

const MB = 1024 * 1024

describe('Canva check', () => {
  it('reads "Canva-friendly: X/5 colours" at five colours or fewer', () => {
    expect(canvaCheck({ colors: 3, bytes: 2048 })).toMatchObject({
      friendly: true,
      label: 'Canva-friendly: 3/5 colours',
    })
    expect(canvaCheck({ colors: 5, bytes: 2048 })).toMatchObject({
      friendly: true,
      label: 'Canva-friendly: 5/5 colours',
    })
  })

  it('warns above five colours', () => {
    expect(canvaCheck({ colors: 6, bytes: 2048 })).toMatchObject({
      friendly: false,
      label: "6 colours, over Canva's 5",
    })
  })

  it('warns about size only when the SVG exceeds 3 MB', () => {
    expect(canvaCheck({ colors: 3, bytes: 3 * MB }).sizeWarning).toBeNull()
    expect(canvaCheck({ colors: 3, bytes: 3 * MB + 1 }).sizeWarning).not.toBeNull()
    expect(canvaCheck({ colors: 3, bytes: 3.5 * MB }).sizeWarning).toBe(
      'This SVG is 3.5 MB. Canva may refuse uploads over 3 MB.',
    )
  })

  it('keeps the colour and size checks apart', () => {
    expect(canvaCheck({ colors: 9, bytes: 4 * MB })).toMatchObject({ friendly: false })
    expect(canvaCheck({ colors: 2, bytes: 4 * MB })).toMatchObject({ friendly: true })
    expect(canvaCheck({ colors: 9, bytes: 10 }).sizeWarning).toBeNull()
  })

  it('never uses the word "guarantee"', () => {
    const texts = [
      canvaCheck({ colors: 2, bytes: 10 }),
      canvaCheck({ colors: 9, bytes: 4 * MB }),
    ].flatMap((check) => [check.label, check.detail, check.sizeWarning ?? ''])

    for (const text of texts) expect(text.toLowerCase()).not.toContain('guarantee')
  })
})
