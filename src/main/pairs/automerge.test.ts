import { describe, expect, it } from 'vitest'
import { pairDescription, teamQuestion } from '../../../test/helpers/agents'
import { agentEvent, ledApproval } from '../../../test/helpers/events'
import type { Gate, PairDescription } from '../../shared/pairs'
import { decideAutoMerge, type AutoMergeState } from './automerge'
import { describePair, type DescribeAgent } from './describe'

const open = (name: Gate['name'], label: string): Gate => ({
  name,
  label,
  open: true,
  reason: 'ok'
})
const gates: Gate[] = [
  open('approved', 'Approved'),
  open('checks', 'Checks'),
  open('blockers', 'Blockers'),
  open('main-healthy', 'Main healthy')
]

const description = (phase: PairDescription['phase']): PairDescription =>
  pairDescription({ phase, label: phase })

function state(change: Partial<AutoMergeState>): AutoMergeState {
  return {
    autoMerge: true,
    approver: 'team',
    status: 'running',
    attention: null,
    description: description('approved'),
    gates,
    hold: null,
    ...change
  }
}

describe('decideAutoMerge', () => {
  it('never merges during a planning round at the round limit, which is not the limit (#207)', () => {
    expect(decideAutoMerge(state({ description: description('planning') }))).toEqual({
      merge: false,
      reason: 'A planning round runs.'
    })
    expect(decideAutoMerge(state({ description: description('round limit') }))).toEqual({
      merge: false,
      reason: 'The round limit is reached.'
    })
  })

  it('merges a running pair with auto-merge on when every gate is open', () => {
    expect(decideAutoMerge(state({}))).toEqual({ merge: true })
  })

  it('does not merge while a question is open, also one with the lead, and merges once it is closed (#213)', () => {
    const asked = (open: boolean): PairDescription => ({
      ...description('approved'),
      questions: [
        teamQuestion({
          agent: 'reviewer-1',
          role: 'reviewer',
          time: '2026-12-15T10:00:00.000Z',
          text: 'Squash or not?',
          open,
          holds: open,
          state: open ? 'with-lead' : 'closed',
          label: open ? 'with the taskmaster' : 'closed'
        })
      ]
    })
    expect(decideAutoMerge(state({ description: asked(true) }))).toEqual({
      merge: false,
      reason: 'An agent has an open question.'
    })
    expect(decideAutoMerge(state({ description: asked(false) }))).toEqual({ merge: true })
  })

  it("merges a led team past its before step whose only open question is its lead's own, but not one it passed on (#507)", () => {
    const idle = { status: 'idle', waitingFor: null }
    const team: DescribeAgent[] = [
      { id: 'taskmaster-1', role: 'taskmaster', step: 'lead', startedAt: 0, session: idle },
      { id: 'worker-1', role: 'worker', step: 'build', startedAt: 0, session: idle },
      { id: 'reviewer-1', role: 'reviewer', step: 'review', startedAt: 0, session: idle }
    ]
    const ask = (agent: string, question: string) =>
      agentEvent('2026-12-21T13:30:04.000Z', agent, 'needs-you', { question })
    // As the reconciler describes it: with auto-merge on and every gate open.
    const described = (...asked: ReturnType<typeof ask>[]): PairDescription =>
      describePair({
        now: Date.UTC(2026, 11, 21, 13, 37),
        agents: team,
        events: [...ledApproval('2026-12-21T13:26:29.000Z'), ...asked],
        maxRounds: 3,
        merge: { gates, autoMerge: true, held: false, merging: false, merged: false }
      })

    const own = described(ask('taskmaster-1', 'Please type into reviewer-1.'))
    expect(own.label).toBe('merging')
    expect(decideAutoMerge(state({ description: own }))).toEqual({ merge: true })

    const passedOn = described(
      ask('worker-1', 'Squash or not?'),
      ask('taskmaster-1', 'Only the owner knows.')
    )
    expect(decideAutoMerge(state({ description: passedOn }))).toEqual({
      merge: false,
      reason: 'An agent needs you.'
    })
  })

  it('does not merge while the merge waits for the after step (#217)', () => {
    const hold = { role: 'librarian', reason: 'Waiting for the librarian.' }
    expect(decideAutoMerge(state({ hold }))).toEqual({
      merge: false,
      reason: 'Not ready to merge. Waiting for the librarian.'
    })
  })

  it('does not merge with a closed gate, and says which', () => {
    const blocked = gates.map((gate) =>
      gate.name === 'blockers'
        ? { ...gate, open: false, reason: 'Blocked by o/app#5 (open).' }
        : gate
    )
    expect(decideAutoMerge(state({ gates: blocked }))).toEqual({
      merge: false,
      reason: 'Not ready to merge. Blockers: Blocked by o/app#5 (open).'
    })
    expect(decideAutoMerge(state({ gates: null }))).toEqual({
      merge: false,
      reason: 'No pull request yet.'
    })
  })

  it('never merges a pair whose approval is your click on Merge (#197)', () => {
    expect(decideAutoMerge(state({ approver: 'you' }))).toEqual({
      merge: false,
      reason: 'No auto-merge: your click on Merge is the approval.'
    })
  })

  it('merges with the Approved gate off once the gates it has are open (#197)', () => {
    const withoutApproved = gates.filter((gate) => gate.name !== 'approved')
    expect(
      decideAutoMerge(
        state({ approver: 'nobody', gates: withoutApproved, description: description('in review') })
      )
    ).toEqual({ merge: true })
  })

  it('does not merge with the switch off', () => {
    expect(decideAutoMerge(state({ autoMerge: false }))).toEqual({
      merge: false,
      reason: 'Auto-merge is off.'
    })
  })

  it.each([
    ['needs you', { description: description('needs you') }, 'An agent needs you.'],
    [
      'on a permission prompt',
      { description: description('permission prompt') },
      'An agent is waiting on a permission prompt.'
    ],
    [
      'needs you, as the reconciler found',
      { attention: { kind: 'review-token-missing', message: 'The token file is missing.' } },
      'The token file is missing.'
    ],
    [
      'at the round limit',
      { description: description('round limit') },
      'The round limit is reached.'
    ],
    ['failed', { description: description('failed') }, 'An agent failed.'],
    ['failed to start', { status: 'failed' }, 'The team is failed.'],
    ['stopped', { status: 'stopped' }, 'The team is stopped.'],
    ['merged already', { status: 'merged' }, 'The team is merged.']
  ] as [string, Partial<AutoMergeState>, string][])(
    'does not merge a pair that %s',
    (_, change, reason) => {
      expect(decideAutoMerge(state(change))).toEqual({ merge: false, reason })
    }
  )
})
