import { describe, expect, it } from 'vitest'
import type { Gate, PairDescription } from '../../shared/pairs'
import { decideAutoMerge, type AutoMergeState } from './automerge'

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

const description = (phase: PairDescription['phase']): PairDescription => ({
  phase,
  label: phase,
  agents: [],
  questions: [],
  pullRequest: 12,
  round: { current: 1, max: 3 },
  timeline: [],
  rejected: 0
})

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
        {
          agent: 'reviewer-1',
          role: 'reviewer',
          time: '2026-12-15T10:00:00.000Z',
          text: 'Squash or not?',
          open,
          state: open ? 'with-lead' : 'closed',
          label: open ? 'with the taskmaster' : 'closed',
          lead: 'taskmaster',
          note: null
        }
      ]
    })
    expect(decideAutoMerge(state({ description: asked(true) }))).toEqual({
      merge: false,
      reason: 'An agent has an open question.'
    })
    expect(decideAutoMerge(state({ description: asked(false) }))).toEqual({ merge: true })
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
