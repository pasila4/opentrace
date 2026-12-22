import { describe, expect, it } from 'vitest'

import { svgFileName, withSvgExtension } from '@/lib/export'

describe('svgFileName', () => {
  it('suggests the original name with an svg extension', () => {
    expect(svgFileName('logo.png')).toBe('logo.svg')
    expect(svgFileName('Brand Mark.JPEG')).toBe('Brand Mark.svg')
  })

  it('replaces only the last extension', () => {
    expect(svgFileName('logo.final.v2.webp')).toBe('logo.final.v2.svg')
  })

  it('adds the extension to a name that has none', () => {
    expect(svgFileName('pasted-image')).toBe('pasted-image.svg')
  })

  it('keeps a leading dot as part of the name', () => {
    expect(svgFileName('.logo')).toBe('.logo.svg')
  })

  it('falls back to a generic name when there is no usable name', () => {
    expect(svgFileName('')).toBe('untitled.svg')
    expect(svgFileName('.png')).toBe('.png.svg')
  })
})

describe('withSvgExtension', () => {
  it('leaves a path that already ends in .svg alone, whatever its letter case', () => {
    expect(withSvgExtension('/Users/ada/Desktop/logo.svg')).toBe('/Users/ada/Desktop/logo.svg')
    expect(withSvgExtension('C:\\Users\\ada\\LOGO.SVG')).toBe('C:\\Users\\ada\\LOGO.SVG')
  })

  it('appends .svg when the save dialog returned a name without it', () => {
    expect(withSvgExtension('/home/ada/logo')).toBe('/home/ada/logo.svg')
    expect(withSvgExtension('/home/ada/logo.png')).toBe('/home/ada/logo.png.svg')
    expect(withSvgExtension('/home/ada.svg/logo')).toBe('/home/ada.svg/logo.svg')
  })
})
