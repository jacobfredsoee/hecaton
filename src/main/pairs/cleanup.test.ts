import { describe, expect, it } from 'vitest'
import { decideCleanup, type CleanupState } from './cleanup'

function state(change: Partial<CleanupState>): CleanupState {
  return {
    sessions: [
      { sessionId: 'w1', state: 'running' },
      { sessionId: 'r1', state: 'running' }
    ],
    slotHeld: true,
    cleaned: false,
    ...change
  }
}

describe('decideCleanup', () => {
  it('stops the sessions, releases the slot, writes cleaned and marks the pair done, in that order', () => {
    expect(decideCleanup(state({}))).toEqual([
      { type: 'stop-sessions', sessionIds: ['w1', 'r1'] },
      { type: 'release-slot' },
      { type: 'write-cleaned' },
      { type: 'mark-done' }
    ])
  })

  it.each([
    [
      'the sessions already stopped or gone',
      {
        sessions: [
          { sessionId: 'w1', state: 'stopped' },
          { sessionId: 'r1', state: 'gone' }
        ]
      },
      ['release-slot', 'write-cleaned', 'mark-done']
    ],
    [
      'one session still running',
      {
        sessions: [
          { sessionId: 'w1', state: 'stopped' },
          { sessionId: 'r1', state: 'running' }
        ]
      },
      ['stop-sessions', 'release-slot', 'write-cleaned', 'mark-done']
    ],
    [
      'the slot already released',
      { sessions: [{ sessionId: 'w1', state: 'stopped' }], slotHeld: false },
      ['write-cleaned', 'mark-done']
    ],
    [
      'everything done but marking it done',
      { sessions: [{ sessionId: 'w1', state: 'stopped' }], slotHeld: false, cleaned: true },
      ['mark-done']
    ]
  ] as [string, Partial<CleanupState>, string[]][])('resumes halfway: %s', (_, change, steps) => {
    expect(decideCleanup(state(change)).map((step) => step.type)).toEqual(steps)
  })

  it('stops only the sessions still running', () => {
    expect(
      decideCleanup(
        state({
          sessions: [
            { sessionId: 'w1', state: 'stopped' },
            { sessionId: 'r1', state: 'running' }
          ]
        })
      )[0]
    ).toEqual({ type: 'stop-sessions', sessionIds: ['r1'] })
  })

  it('waits while the session list has not loaded', () => {
    expect(decideCleanup(state({ sessions: [{ sessionId: 'w1', state: 'unknown' }] }))).toEqual([])
  })

  it('works for a team of any size, and for one whose agents never started', () => {
    expect(decideCleanup(state({ sessions: [] })).map((step) => step.type)).toEqual([
      'release-slot',
      'write-cleaned',
      'mark-done'
    ])
  })
})
