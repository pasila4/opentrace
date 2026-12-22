import { describe, expect, it } from 'vitest'

import { fileName } from '@/lib/files'

describe('fileName', () => {
  it('returns the last segment of a macOS path', () => {
    expect(fileName('/Users/sam/Logos/acme logo.png')).toBe('acme logo.png')
  })

  it('returns the last segment of a Windows path', () => {
    expect(fileName('C:\\Users\\sam\\Logos\\acme.webp')).toBe('acme.webp')
  })

  it('returns a bare file name unchanged', () => {
    expect(fileName('acme.jpg')).toBe('acme.jpg')
  })
})
