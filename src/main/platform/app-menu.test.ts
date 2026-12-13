import { describe, expect, it } from 'vitest'
import { hasAppMenu } from './app-menu'

describe('hasAppMenu (#157)', () => {
  it('is true on macOS only', () => {
    expect(hasAppMenu('darwin')).toBe(true)
    expect(hasAppMenu('linux')).toBe(false)
    expect(hasAppMenu('win32')).toBe(false)
  })
})
