import { describe, expect, it } from 'vitest'
import { keepAwakeTooltip } from './keep-awake'

describe('keepAwakeTooltip', () => {
  it('says whether it is on, and that closing the lid still sleeps', () => {
    expect(keepAwakeTooltip({ supported: true, on: true, problem: null })).toBe(
      'Keep this Mac awake: on\nClosing the lid still puts it to sleep.'
    )
    expect(keepAwakeTooltip({ supported: true, on: false, problem: null })).toBe(
      'Keep this Mac awake: off\nClosing the lid still puts it to sleep.'
    )
  })

  it('adds what went wrong', () => {
    expect(
      keepAwakeTooltip({ supported: true, on: false, problem: 'Turned off: caffeinate ended.' })
    ).toBe(
      'Keep this Mac awake: off\nClosing the lid still puts it to sleep.\nTurned off: caffeinate ended.'
    )
  })
})
