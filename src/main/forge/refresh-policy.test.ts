import { describe, expect, it } from 'vitest'
import { issueRefreshDue, type IssueRefreshFacts } from './refresh-policy'

const NOW = Date.UTC(2026, 11, 12, 9, 0)

function due(change: Partial<IssueRefreshFacts>): boolean {
  return issueRefreshDue({
    trigger: 'tick',
    focused: true,
    selected: true,
    runningPair: false,
    lastFetchAt: NOW - 60_000,
    now: NOW,
    ...change
  })
}

describe('issueRefreshDue', () => {
  it('fetches the selected project every 60 seconds while the window is focused', () => {
    expect(due({})).toBe(true)
    expect(due({ lastFetchAt: NOW - 59_000 })).toBe(false)
    expect(due({ lastFetchAt: null })).toBe(true)
  })

  it('never fetches the selected project while the window is not focused and it has no running pair', () => {
    expect(due({ focused: false })).toBe(false)
    expect(due({ focused: false, lastFetchAt: NOW - 60 * 60_000 })).toBe(false)
  })

  it('fetches the selected project once a minute while not focused if it has a running pair', () => {
    expect(due({ focused: false, runningPair: true })).toBe(true)
    expect(due({ focused: false, runningPair: true, lastFetchAt: NOW - 30_000 })).toBe(false)
  })

  it('treats a project in the background the same, focused or not', () => {
    for (const focused of [true, false]) {
      expect(due({ focused, selected: false })).toBe(false)
      expect(due({ focused, selected: false, runningPair: true })).toBe(true)
    }
  })

  it('fetches the selected project when focus comes back, at least 15 seconds after the last fetch', () => {
    expect(due({ trigger: 'focus', lastFetchAt: NOW - 15_000 })).toBe(true)
    expect(due({ trigger: 'focus', lastFetchAt: NOW - 14_000 })).toBe(false)
    expect(due({ trigger: 'focus', selected: false, runningPair: true })).toBe(false)
  })
})
