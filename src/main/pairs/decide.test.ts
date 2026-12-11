import { describe, expect, it } from 'vitest'
import { decide, type IssueFacts, type ReconcileState } from './decide'

const ready: IssueFacts = { openBlockers: [], hasOpenPullRequest: false }

function state(change: Partial<ReconcileState> = {}): ReconcileState {
  return {
    cap: 1,
    pairs: [],
    issues: new Map([
      ['o/app#1', ready],
      ['o/app#2', ready],
      ['o/app#3', { openBlockers: ['o/app#9', 'other/lib#4'], hasOpenPullRequest: false }],
      ['o/app#4', { openBlockers: [], hasOpenPullRequest: true }]
    ]),
    starts: [],
    stops: [],
    ...change
  }
}

describe('decide: starting', () => {
  it('starts a pair on a ready issue', () => {
    expect(
      decide(state({ starts: [{ requestId: 'a', issueKey: 'o/app#1', force: false }] }))
    ).toEqual([{ type: 'start-pair', requestId: 'a', issueKey: 'o/app#1' }])
  })

  it('refuses at the cap, counting pairs that are starting or running', () => {
    const actions = decide(
      state({
        pairs: [{ id: 'pair-1', issueKey: 'o/app#2', status: 'running' }],
        starts: [{ requestId: 'a', issueKey: 'o/app#1', force: false }]
      })
    )
    expect(actions).toEqual([
      {
        type: 'refuse-start',
        requestId: 'a',
        issueKey: 'o/app#1',
        reason: 'All 1 pair is busy. Stop one, or raise "Pairs at once" in Settings.'
      }
    ])
  })

  it('does not count failed or stopped pairs toward the cap', () => {
    const actions = decide(
      state({
        pairs: [
          { id: 'pair-1', issueKey: 'o/app#2', status: 'failed' },
          { id: 'pair-2', issueKey: 'o/app#2', status: 'stopped' }
        ],
        starts: [{ requestId: 'a', issueKey: 'o/app#1', force: false }]
      })
    )
    expect(actions[0]?.type).toBe('start-pair')
  })

  it('counts starts accepted in the same run toward the cap', () => {
    const actions = decide(
      state({
        cap: 1,
        starts: [
          { requestId: 'a', issueKey: 'o/app#1', force: false },
          { requestId: 'b', issueKey: 'o/app#2', force: false }
        ]
      })
    )
    expect(actions.map((action) => action.type)).toEqual(['start-pair', 'refuse-start'])
  })

  it.each([
    [
      'an issue not in the list',
      'o/app#77',
      false,
      'o/app#77 is not in the issue list. Refresh it and try again.'
    ],
    [
      'an issue with an open pull request',
      'o/app#4',
      false,
      'An open pull request already closes o/app#4.'
    ],
    [
      'a blocked issue without Start anyway',
      'o/app#3',
      false,
      'o/app#3 is blocked by o/app#9, other/lib#4. Use Start anyway to start it.'
    ]
  ])('refuses %s', (_label, issueKey, force, reason) => {
    expect(decide(state({ starts: [{ requestId: 'a', issueKey, force }] }))).toEqual([
      { type: 'refuse-start', requestId: 'a', issueKey, reason }
    ])
  })

  it('starts a blocked issue with Start anyway', () => {
    expect(
      decide(state({ starts: [{ requestId: 'a', issueKey: 'o/app#3', force: true }] }))
    ).toEqual([{ type: 'start-pair', requestId: 'a', issueKey: 'o/app#3' }])
  })

  it('refuses a second pair on the same issue', () => {
    const actions = decide(
      state({
        cap: 3,
        pairs: [{ id: 'pair-1', issueKey: 'o/app#1', status: 'starting' }],
        starts: [{ requestId: 'a', issueKey: 'o/app#1', force: false }]
      })
    )
    expect(actions).toEqual([
      {
        type: 'refuse-start',
        requestId: 'a',
        issueKey: 'o/app#1',
        reason: 'A pair is already working on o/app#1.'
      }
    ])
  })
})

describe('decide: stopping', () => {
  it('stops a running pair, and frees its place for a start in the same run', () => {
    const actions = decide(
      state({
        pairs: [{ id: 'pair-1', issueKey: 'o/app#2', status: 'running' }],
        stops: [{ requestId: 's', pairId: 'pair-1' }],
        starts: [{ requestId: 'a', issueKey: 'o/app#1', force: false }]
      })
    )
    expect(actions).toEqual([
      { type: 'stop-pair', requestId: 's', pairId: 'pair-1' },
      { type: 'start-pair', requestId: 'a', issueKey: 'o/app#1' }
    ])
  })

  it('refuses to stop a pair that is not running', () => {
    expect(
      decide(
        state({
          pairs: [{ id: 'pair-1', issueKey: 'o/app#2', status: 'failed' }],
          stops: [{ requestId: 's', pairId: 'pair-1' }]
        })
      )
    ).toEqual([
      { type: 'refuse-stop', requestId: 's', pairId: 'pair-1', reason: 'This pair is not running.' }
    ])
  })
})
