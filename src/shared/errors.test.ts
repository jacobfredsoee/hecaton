import { describe, expect, it } from 'vitest'
import { errorMessage } from './errors'

describe('errorMessage', () => {
  it('is the message of an Error', () => {
    expect(errorMessage(new Error('boom'))).toBe('boom')
  })

  it('is the message of an Error subclass', () => {
    expect(errorMessage(new TypeError('bad type'))).toBe('bad type')
  })

  it('is the text of a thrown string', () => {
    expect(errorMessage('plain')).toBe('plain')
  })

  it('is the text of a thrown value that is not an Error', () => {
    expect(errorMessage(42)).toBe('42')
    expect(errorMessage(undefined)).toBe('undefined')
    expect(errorMessage(null)).toBe('null')
  })
})
