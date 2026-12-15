import { describe, expect, it } from 'vitest'
import type { TeamEvent } from '../events/log'
import { decideClarify, hasPlanned, type ClarifyState } from './clarify'

function report(type: string, rejected: 'not-allowed' | null = null): TeamEvent {
  return {
    kind: 'agent',
    line: {
      time: '2026-12-15T10:00:00Z',
      agent: 'planner-1',
      role: 'planner',
      type: type as 'planned'
    },
    rejected
  }
}

const started: TeamEvent = {
  kind: 'app',
  line: { time: '2026-12-15T09:59:00Z', by: 'app', type: 'started' }
}

function state(change: Partial<ClarifyState>): ClarifyState {
  return {
    events: [started, report('planning'), report('planned')],
    sessions: [{ sessionId: 'p1', state: 'running' }],
    ...change
  }
}

describe('hasPlanned (#206)', () => {
  it('is true once the planner reported planned', () => {
    expect(hasPlanned([started, report('planned')])).toBe(true)
  })

  it('is false before that, and for a rejected report', () => {
    expect(hasPlanned([started, report('planning'), report('needs-you')])).toBe(false)
    expect(hasPlanned([started, report('planned', 'not-allowed')])).toBe(false)
  })
})

describe('decideClarify (#206)', () => {
  it('stops the session and marks the team done once the planner reported planned', () => {
    expect(decideClarify(state({}))).toEqual([
      { type: 'stop-sessions', sessionIds: ['p1'] },
      { type: 'mark-done' }
    ])
  })

  it('does nothing while the planner is still asking', () => {
    expect(decideClarify(state({ events: [started, report('needs-you')] }))).toEqual([])
  })

  it('does nothing for a rejected planned report', () => {
    expect(decideClarify(state({ events: [started, report('planned', 'not-allowed')] }))).toEqual(
      []
    )
  })

  it('waits for the session list before it acts', () => {
    expect(decideClarify(state({ sessions: [{ sessionId: 'p1', state: 'unknown' }] }))).toEqual([])
  })

  it.each([
    ['stopped', 'stopped'],
    ['gone', 'gone']
  ] as const)('only marks it done when the session is already %s', (_, session) => {
    expect(decideClarify(state({ sessions: [{ sessionId: 'p1', state: session }] }))).toEqual([
      { type: 'mark-done' }
    ])
  })
})
