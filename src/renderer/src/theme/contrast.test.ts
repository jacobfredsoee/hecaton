import { describe, expect, it } from 'vitest'
import { contrastRatio, parseHexColor, relativeLuminance } from './contrast'

describe('contrastRatio (#83)', () => {
  it('is 21:1 for black on white and 1:1 for a colour on itself', () => {
    expect(contrastRatio('#000000', '#ffffff')).toBeCloseTo(21, 5)
    expect(contrastRatio('#1c1f26', '#1c1f26')).toBe(1)
  })

  it('does not depend on the order of the two colours', () => {
    expect(contrastRatio('#8ab4f8', '#16181d')).toBe(contrastRatio('#16181d', '#8ab4f8'))
  })

  it('matches the WCAG figures for known pairs', () => {
    // #767676 is the lightest grey that reaches 4.5:1 on white; #777777 is not.
    expect(contrastRatio('#767676', '#ffffff')).toBeCloseTo(4.54, 2)
    expect(contrastRatio('#777777', '#ffffff')).toBeLessThan(4.5)
    expect(contrastRatio('#949494', '#ffffff')).toBeCloseTo(3.03, 2)
  })

  it('reads three-digit colours as their six-digit form', () => {
    expect(contrastRatio('#fff', '#000')).toBe(contrastRatio('#ffffff', '#000000'))
    expect(parseHexColor('#abc')).toEqual({ red: 0xaa, green: 0xbb, blue: 0xcc })
  })

  it('refuses anything that is not a hex colour', () => {
    for (const value of ['red', '#12', '#12345', 'rgb(0 0 0)', '#ggg']) {
      expect(() => parseHexColor(value)).toThrow(/Not a hex colour/)
    }
  })

  it('gives luminance from 0 for black to 1 for white', () => {
    expect(relativeLuminance(parseHexColor('#000'))).toBe(0)
    expect(relativeLuminance(parseHexColor('#fff'))).toBeCloseTo(1, 10)
  })
})
