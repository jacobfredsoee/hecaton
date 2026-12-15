import { describe, expect, it } from 'vitest'
import {
  decide,
  isWaiting,
  MERGED_ISSUE_CLOSES_WITHIN_MS,
  nextFromQueue,
  queueListing,
  queueOrder,
  queuePlaces,
  removable,
  waitingFate,
  whenUnblockedRefusal,
  workedOn,
  type IssueFacts,
  type PairFacts,
  type ReconcileState
} from './decide'

const ready: IssueFacts = { openBlockers: [], hasOpenPullRequest: false }

function state(change: Partial<ReconcileState> = {}): ReconcileState {
  return {
    cap: 1,
    pairs: [],
    issues: new Map([
      ['o/app#1', ready],
      ['o/app#2', ready],
      ['o/app#3', { openBlockers: ['o/app#9', 'other/lib#4'], hasOpenPullRequest: false }],
      ['o/app#4', { openBlockers: [], hasOpenPullRequest: true }],
      ['o/app#5', ready],
      ['o/app#6', ready]
    ]),
    issuesKnown: true,
    starts: [],
    stops: [],
    removes: [],
    ...change
  }
}

const running = (id: string, issueKey: string): PairFacts => ({ id, issueKey, status: 'running' })
const queued = (
  id: string,
  issueKey: string,
  queuedAt: number,
  startAnyway = false
): PairFacts => ({
  id,
  issueKey,
  status: 'queued',
  queuedAt,
  startAnyway
})
const start = (requestId: string, issueKey: string, force = false) => ({
  requestId,
  issueKey,
  force
})

describe('decide: starting', () => {
  it('starts a pair on a ready issue', () => {
    expect(decide(state({ starts: [start('a', 'o/app#1')] }))).toEqual([
      { type: 'start-pair', requestId: 'a', issueKey: 'o/app#1' }
    ])
  })

  it('does not count failed or stopped pairs toward the cap', () => {
    const actions = decide(
      state({
        pairs: [
          { id: 'pair-1', issueKey: 'o/app#2', status: 'failed' },
          { id: 'pair-2', issueKey: 'o/app#2', status: 'stopped' }
        ],
        starts: [start('a', 'o/app#1')]
      })
    )
    expect(actions[0]?.type).toBe('start-pair')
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
    expect(decide(state({ starts: [start('a', issueKey, force)] }))).toEqual([
      { type: 'refuse-start', requestId: 'a', issueKey, reason }
    ])
  })

  it('starts a blocked issue with Start anyway', () => {
    expect(decide(state({ starts: [start('a', 'o/app#3', true)] }))).toEqual([
      { type: 'start-pair', requestId: 'a', issueKey: 'o/app#3' }
    ])
  })

  it('refuses a second pair on the same issue', () => {
    const actions = decide(
      state({
        cap: 3,
        pairs: [{ id: 'pair-1', issueKey: 'o/app#1', status: 'starting' }],
        starts: [start('a', 'o/app#1')]
      })
    )
    expect(actions).toEqual([
      {
        type: 'refuse-start',
        requestId: 'a',
        issueKey: 'o/app#1',
        reason: 'A team is already working on o/app#1.'
      }
    ])
  })
})

describe('decide: queueing at the cap (#100)', () => {
  it('queues a start at the cap, counting pairs that are starting or running', () => {
    const actions = decide(
      state({
        pairs: [running('pair-1', 'o/app#2')],
        starts: [start('a', 'o/app#1')]
      })
    )
    expect(actions).toEqual([
      { type: 'queue-pair', requestId: 'a', issueKey: 'o/app#1', force: false, place: 1 }
    ])
  })

  it('queues behind the pairs already in line, each with its place', () => {
    const actions = decide(
      state({
        pairs: [running('pair-1', 'o/app#2'), queued('pair-2', 'o/app#5', 100)],
        starts: [start('a', 'o/app#1'), start('b', 'o/app#6')]
      })
    )
    expect(actions).toEqual([
      { type: 'queue-pair', requestId: 'a', issueKey: 'o/app#1', force: false, place: 2 },
      { type: 'queue-pair', requestId: 'b', issueKey: 'o/app#6', force: false, place: 3 }
    ])
  })

  it('counts starts accepted in the same run toward the cap', () => {
    const actions = decide(state({ starts: [start('a', 'o/app#1'), start('b', 'o/app#2')] }))
    expect(actions.map((action) => action.type)).toEqual(['start-pair', 'queue-pair'])
  })

  it('refuses an issue that is already queued', () => {
    const actions = decide(
      state({
        pairs: [running('pair-1', 'o/app#2'), queued('pair-2', 'o/app#1', 100)],
        starts: [start('a', 'o/app#1')]
      })
    )
    expect(actions).toEqual([
      { type: 'refuse-start', requestId: 'a', issueKey: 'o/app#1', reason: '#1 is already queued.' }
    ])
  })

  it('refuses an issue asked for twice in one run, once it is queued', () => {
    const actions = decide(
      state({
        pairs: [running('pair-1', 'o/app#2')],
        starts: [start('a', 'o/app#1'), start('b', 'o/app#1')]
      })
    )
    expect(actions[1]).toEqual({
      type: 'refuse-start',
      requestId: 'b',
      issueKey: 'o/app#1',
      reason: '#1 is already queued.'
    })
  })

  it('keeps the other refusals at the cap', () => {
    const actions = decide(
      state({
        pairs: [running('pair-1', 'o/app#2')],
        starts: [
          start('a', 'o/app#77'),
          start('b', 'o/app#2'),
          start('c', 'o/app#4'),
          start('d', 'o/app#3')
        ]
      })
    )
    expect(actions.map((action) => action.type)).toEqual([
      'refuse-start',
      'refuse-start',
      'refuse-start',
      'refuse-start'
    ])
  })

  it('queues a blocked issue with Start anyway, and remembers it', () => {
    const actions = decide(
      state({
        pairs: [running('pair-1', 'o/app#2')],
        starts: [start('a', 'o/app#3', true)]
      })
    )
    expect(actions).toEqual([
      { type: 'queue-pair', requestId: 'a', issueKey: 'o/app#3', force: true, place: 1 }
    ])
  })

  it('counts a merged pair until it is cleaned up, so its checkout is not taken while it is released', () => {
    const merged = decide(
      state({
        pairs: [{ id: 'pair-1', issueKey: 'o/app#2', status: 'merged' }],
        starts: [start('a', 'o/app#1')]
      })
    )
    expect(merged[0]?.type).toBe('queue-pair')
    const done = decide(
      state({
        pairs: [{ id: 'pair-1', issueKey: 'o/app#2', status: 'done' }],
        starts: [start('a', 'o/app#1')]
      })
    )
    expect(done[0]?.type).toBe('start-pair')
  })

  it('does not let a new start pass the pairs in line', () => {
    // A free place and someone in line, while the issue list is being fetched again.
    const actions = decide(
      state({
        cap: 2,
        issuesKnown: false,
        pairs: [running('pair-1', 'o/app#2'), queued('pair-2', 'o/app#5', 100)],
        starts: [start('a', 'o/app#1')]
      })
    )
    expect(actions).toEqual([
      { type: 'queue-pair', requestId: 'a', issueKey: 'o/app#1', force: false, place: 2 }
    ])
  })
})

describe('decide: the queue moves (#100)', () => {
  it('starts the oldest queued pair when a place frees', () => {
    const actions = decide(
      state({
        pairs: [
          { id: 'pair-1', issueKey: 'o/app#2', status: 'done' },
          queued('pair-3', 'o/app#5', 200),
          queued('pair-2', 'o/app#1', 100)
        ]
      })
    )
    expect(actions).toEqual([{ type: 'start-queued', pairId: 'pair-2', issueKey: 'o/app#1' }])
  })

  it('gives a place freed by a stop to the pair in line, before a new start', () => {
    const actions = decide(
      state({
        pairs: [running('pair-1', 'o/app#2'), queued('pair-2', 'o/app#1', 100)],
        stops: [{ requestId: 's', pairId: 'pair-1' }],
        starts: [start('a', 'o/app#5')]
      })
    )
    expect(actions).toEqual([
      { type: 'stop-pair', requestId: 's', pairId: 'pair-1' },
      { type: 'start-queued', pairId: 'pair-2', issueKey: 'o/app#1' },
      { type: 'queue-pair', requestId: 'a', issueKey: 'o/app#5', force: false, place: 1 }
    ])
  })

  it('starts as many as now fit when the cap is raised', () => {
    const actions = decide(
      state({
        cap: 3,
        pairs: [
          running('pair-1', 'o/app#2'),
          queued('pair-2', 'o/app#1', 100),
          queued('pair-3', 'o/app#5', 200),
          queued('pair-4', 'o/app#6', 300)
        ]
      })
    )
    expect(actions).toEqual([
      { type: 'start-queued', pairId: 'pair-2', issueKey: 'o/app#1' },
      { type: 'start-queued', pairId: 'pair-3', issueKey: 'o/app#5' }
    ])
  })

  it('stops nothing when the cap is lowered, and waits until fewer run than the new cap', () => {
    const pairs = [
      running('pair-1', 'o/app#2'),
      running('pair-2', 'o/app#6'),
      queued('pair-3', 'o/app#1', 100)
    ]
    expect(decide(state({ cap: 1, pairs }))).toEqual([])
    // One of the two finishes: still at the new cap.
    pairs[1] = { id: 'pair-2', issueKey: 'o/app#6', status: 'done' }
    expect(decide(state({ cap: 1, pairs }))).toEqual([])
    pairs[0] = { id: 'pair-1', issueKey: 'o/app#2', status: 'done' }
    expect(decide(state({ cap: 1, pairs }))).toEqual([
      { type: 'start-queued', pairId: 'pair-3', issueKey: 'o/app#1' }
    ])
  })

  it.each([
    ['gained an open pull request', 'o/app#4', 'An open pull request already closes o/app#4.'],
    [
      'gained an open blocker',
      'o/app#3',
      'o/app#3 is blocked by o/app#9, other/lib#4. Use Start anyway to start it.'
    ],
    ['is no longer in the list', 'o/app#77', 'o/app#77 is no longer in the issue list.']
  ])(
    'sends away a queued issue that %s, with the reason, and the next one starts',
    (_l, key, reason) => {
      const actions = decide(
        state({
          pairs: [queued('pair-2', key, 100), queued('pair-3', 'o/app#5', 200)]
        })
      )
      expect(actions).toEqual([
        { type: 'leave-queue', pairId: 'pair-2', issueKey: key, reason },
        { type: 'start-queued', pairId: 'pair-3', issueKey: 'o/app#5' }
      ])
    }
  )

  it('starts a blocked issue that was queued with Start anyway', () => {
    expect(decide(state({ pairs: [queued('pair-2', 'o/app#3', 100, true)] }))).toEqual([
      { type: 'start-queued', pairId: 'pair-2', issueKey: 'o/app#3' }
    ])
  })

  it('waits while the issue list is not loaded, rather than sending everyone away', () => {
    expect(
      decide(
        state({ issues: new Map(), issuesKnown: false, pairs: [queued('pair-2', 'o/app#1', 1)] })
      )
    ).toEqual([])
  })
})

describe('decide: stopping', () => {
  it('stops a running pair, and frees its place for a start in the same run', () => {
    const actions = decide(
      state({
        pairs: [running('pair-1', 'o/app#2')],
        stops: [{ requestId: 's', pairId: 'pair-1' }],
        starts: [start('a', 'o/app#1')]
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
      { type: 'refuse-stop', requestId: 's', pairId: 'pair-1', reason: 'This team is not running.' }
    ])
  })
})

describe('decide: removing a queued pair (#100)', () => {
  it('removes a queued pair, and the one behind it moves up', () => {
    const actions = decide(
      state({
        pairs: [
          running('pair-1', 'o/app#2'),
          queued('pair-2', 'o/app#1', 100),
          queued('pair-3', 'o/app#5', 200)
        ],
        removes: [{ requestId: 'r', pairId: 'pair-2' }],
        starts: [start('a', 'o/app#6')]
      })
    )
    expect(actions).toEqual([
      { type: 'remove-pair', requestId: 'r', pairId: 'pair-2' },
      { type: 'queue-pair', requestId: 'a', issueKey: 'o/app#6', force: false, place: 2 }
    ])
  })

  it('removes a pair that left the queue without starting', () => {
    const actions = decide(
      state({
        pairs: [{ id: 'pair-2', issueKey: 'o/app#4', status: 'failed', queuedAt: 100 }],
        removes: [{ requestId: 'r', pairId: 'pair-2' }]
      })
    )
    expect(actions).toEqual([{ type: 'remove-pair', requestId: 'r', pairId: 'pair-2' }])
  })

  it('refuses a pair that is running, or one that failed without being queued', () => {
    const actions = decide(
      state({
        pairs: [
          running('pair-1', 'o/app#2'),
          { id: 'pair-2', issueKey: 'o/app#4', status: 'failed' }
        ],
        removes: [
          { requestId: 'r', pairId: 'pair-1' },
          { requestId: 's', pairId: 'pair-2' },
          { requestId: 't', pairId: 'pair-9' }
        ]
      })
    )
    expect(actions).toEqual([
      {
        type: 'refuse-remove',
        requestId: 'r',
        pairId: 'pair-1',
        reason: 'This team is not queued.'
      },
      {
        type: 'refuse-remove',
        requestId: 's',
        pairId: 'pair-2',
        reason: 'This team is not queued.'
      },
      {
        type: 'refuse-remove',
        requestId: 't',
        pairId: 'pair-9',
        reason: 'This team is not queued.'
      }
    ])
  })
})

describe('the queue (#100)', () => {
  it('is in the order the pairs were queued, and by id within the same moment', () => {
    const pairs = [
      queued('pair-10', 'o/app#1', 100),
      running('pair-1', 'o/app#2'),
      queued('pair-9', 'o/app#5', 100),
      queued('pair-3', 'o/app#6', 50)
    ]
    expect(queueOrder(pairs).map((pair) => pair.id)).toEqual(['pair-3', 'pair-9', 'pair-10'])
    expect(queuePlaces(pairs)).toEqual(
      new Map([
        ['pair-3', 1],
        ['pair-9', 2],
        ['pair-10', 3]
      ])
    )
  })

  it('starts nothing with no free place', () => {
    expect(
      nextFromQueue({ free: 0, queue: [queued('pair-2', 'o/app#1', 1)], issues: state().issues })
    ).toEqual([])
    expect(
      nextFromQueue({ free: -1, queue: [queued('pair-2', 'o/app#1', 1)], issues: state().issues })
    ).toEqual([])
  })

  it('lets Remove take a queued pair or one that left the queue, and nothing else', () => {
    expect(removable({ status: 'queued', queuedAt: 1 })).toBe(true)
    expect(removable({ status: 'failed', queuedAt: 1 })).toBe(true)
    expect(removable({ status: 'failed', queuedAt: null })).toBe(false)
    expect(removable({ status: 'running', queuedAt: 1 })).toBe(false)
    expect(removable({ status: 'stopped', queuedAt: 1 })).toBe(false)
  })
})

// "Start when unblocked" (#117): a chain A <- B <- C, where B is blocked by A
// and C by B, and D blocked by A and by an issue in another repo.
const blockedBy = (...openBlockers: string[]): IssueFacts => ({
  openBlockers,
  hasOpenPullRequest: false
})
function chain(change: Partial<ReconcileState> = {}): ReconcileState {
  return state({
    issues: new Map([
      ['o/app#1', ready],
      ['o/app#2', blockedBy('o/app#1')],
      ['o/app#3', blockedBy('o/app#2')],
      ['o/app#4', blockedBy('o/app#1', 'other/lib#7')],
      ['o/app#5', ready],
      ['o/app#6', blockedBy('o/app#6')]
    ]),
    ...change
  })
}
const waiting = (
  id: string,
  issueKey: string,
  queuedAt: number,
  waitsFor: string[]
): PairFacts => ({ id, issueKey, status: 'queued', queuedAt, waitsFor })
const whenUnblocked = (requestId: string, issueKey: string) => ({
  requestId,
  issueKey,
  force: false,
  whenUnblocked: true
})

describe('decide: Start when unblocked (#117)', () => {
  it.each([
    ['running', running('pair-1', 'o/app#1')],
    ['starting', { id: 'pair-1', issueKey: 'o/app#1', status: 'starting' } as PairFacts],
    ['queued', queued('pair-1', 'o/app#1', 5)],
    ['itself waiting for its blockers', waiting('pair-1', 'o/app#1', 5, ['o/app#5'])]
  ])('queues a blocked issue to wait when its blocker is %s', (_label, blocker) => {
    // The one place is taken, and #1 itself waits for #5, which runs.
    const issues = new Map(chain().issues)
    issues.set('o/app#1', blockedBy('o/app#5'))
    const pairs = [running('pair-9', 'o/app#5'), blocker]
    expect(decide(chain({ issues, pairs, starts: [whenUnblocked('a', 'o/app#2')] }))).toEqual([
      { type: 'wait-pair', requestId: 'a', issueKey: 'o/app#2', waitsFor: ['o/app#1'] }
    ])
  })

  it('refuses while an open blocker has no pair working on it, naming it', () => {
    expect(
      decide(
        chain({ pairs: [running('pair-1', 'o/app#1')], starts: [whenUnblocked('a', 'o/app#4')] })
      )
    ).toEqual([
      {
        type: 'refuse-start',
        requestId: 'a',
        issueKey: 'o/app#4',
        reason: 'other/lib#7 is not running or queued.'
      }
    ])
  })

  it('names every open blocker with no pair, a blocker in its own repo by number', () => {
    expect(decide(chain({ starts: [whenUnblocked('a', 'o/app#4')] }))).toEqual([
      {
        type: 'refuse-start',
        requestId: 'a',
        issueKey: 'o/app#4',
        reason: '#1 and other/lib#7 are not running or queued.'
      }
    ])
  })

  it.each(['failed', 'stopped'] as const)('does not count a %s pair on the blocker', (status) => {
    const pairs: PairFacts[] = [{ id: 'pair-1', issueKey: 'o/app#1', status, endedAt: 5 }]
    expect(decide(chain({ pairs, starts: [whenUnblocked('a', 'o/app#2')] }))).toEqual([
      {
        type: 'refuse-start',
        requestId: 'a',
        issueKey: 'o/app#2',
        reason: '#1 is not running or queued.'
      }
    ])
  })

  it('refuses an issue that waits for itself', () => {
    expect(decide(chain({ starts: [whenUnblocked('a', 'o/app#6')] }))[0]).toMatchObject({
      type: 'refuse-start',
      reason: '#6 is not running or queued.'
    })
  })

  it('refuses an issue already queued or waiting, as for a queued pair', () => {
    for (const pair of [
      queued('pair-2', 'o/app#2', 5),
      waiting('pair-2', 'o/app#2', 5, ['o/app#1'])
    ]) {
      expect(
        decide(
          chain({
            pairs: [running('pair-1', 'o/app#1'), pair],
            starts: [whenUnblocked('a', 'o/app#2')]
          })
        )
      ).toEqual([
        {
          type: 'refuse-start',
          requestId: 'a',
          issueKey: 'o/app#2',
          reason: '#2 is already queued.'
        }
      ])
    }
  })

  it('lines up a whole chain in one go, link by link', () => {
    expect(
      decide(
        chain({
          starts: [
            start('a', 'o/app#1'),
            whenUnblocked('b', 'o/app#2'),
            whenUnblocked('c', 'o/app#3')
          ]
        })
      )
    ).toEqual([
      { type: 'start-pair', requestId: 'a', issueKey: 'o/app#1' },
      { type: 'wait-pair', requestId: 'b', issueKey: 'o/app#2', waitsFor: ['o/app#1'] },
      { type: 'wait-pair', requestId: 'c', issueKey: 'o/app#3', waitsFor: ['o/app#2'] }
    ])
  })

  it('starts an issue whose blockers closed meanwhile as a plain start', () => {
    expect(decide(chain({ starts: [whenUnblocked('a', 'o/app#5')] }))).toEqual([
      { type: 'start-pair', requestId: 'a', issueKey: 'o/app#5' }
    ])
  })

  it('lets Start anyway win over Start when unblocked', () => {
    expect(decide(chain({ starts: [{ ...whenUnblocked('a', 'o/app#4'), force: true }] }))).toEqual([
      { type: 'start-pair', requestId: 'a', issueKey: 'o/app#4' }
    ])
  })

  it('still refuses an issue with an open pull request', () => {
    expect(decide(state({ starts: [whenUnblocked('a', 'o/app#4')] }))).toEqual([
      {
        type: 'refuse-start',
        requestId: 'a',
        issueKey: 'o/app#4',
        reason: 'An open pull request already closes o/app#4.'
      }
    ])
  })
})

describe('decide: a waiting pair (#117)', () => {
  it('takes no place: a new start goes ahead of it when a place is free', () => {
    const actions = decide(
      chain({
        pairs: [queued('pair-1', 'o/app#1', 1), waiting('pair-2', 'o/app#2', 2, ['o/app#1'])],
        cap: 2,
        starts: [start('a', 'o/app#5')]
      })
    )
    // pair-1 takes the first free place, the start the second: the waiting pair holds no one up.
    expect(actions).toEqual([
      { type: 'start-queued', pairId: 'pair-1', issueKey: 'o/app#1' },
      { type: 'start-pair', requestId: 'a', issueKey: 'o/app#5' }
    ])
  })

  it('does not hold up the line behind it', () => {
    const actions = decide(
      chain({
        pairs: [
          running('pair-1', 'o/app#1'),
          waiting('pair-2', 'o/app#2', 2, ['o/app#1']),
          queued('pair-3', 'o/app#5', 3)
        ],
        cap: 2
      })
    )
    expect(actions).toEqual([{ type: 'start-queued', pairId: 'pair-3', issueKey: 'o/app#5' }])
    expect(
      queuePlaces([waiting('pair-2', 'o/app#2', 2, ['o/app#1']), queued('pair-3', 'o/app#5', 3)])
    ).toEqual(new Map([['pair-3', 1]]))
  })

  it('keeps waiting, with nothing to do, while its blockers are open and worked on', () => {
    expect(
      decide(
        chain({
          pairs: [running('pair-1', 'o/app#1'), waiting('pair-2', 'o/app#2', 2, ['o/app#1'])]
        })
      )
    ).toEqual([])
  })

  it('moves on once its blockers are closed, and starts when a place is free and no one is ahead', () => {
    const issues = new Map(chain().issues)
    issues.set('o/app#2', ready)
    expect(
      decide(chain({ issues, pairs: [waiting('pair-2', 'o/app#2', 2, ['o/app#1'])] }))
    ).toEqual([
      { type: 'move-on', pairId: 'pair-2', issueKey: 'o/app#2' },
      { type: 'start-queued', pairId: 'pair-2', issueKey: 'o/app#2' }
    ])
  })

  it('joins the line when no place is free', () => {
    const issues = new Map(chain().issues)
    issues.set('o/app#2', ready)
    expect(
      decide(
        chain({
          issues,
          pairs: [running('pair-9', 'o/app#5'), waiting('pair-2', 'o/app#2', 2, ['o/app#1'])]
        })
      )
    ).toEqual([{ type: 'move-on', pairId: 'pair-2', issueKey: 'o/app#2' }])
  })

  it('takes its place in line by when it was first queued, not by when its blockers closed', () => {
    // With one place: #2 was queued waiting before #5 was queued ready. Once
    // #1 closes and the running pair is stopped, #2 goes first.
    const issues = new Map(chain().issues)
    issues.set('o/app#2', ready)
    const actions = decide(
      chain({
        issues,
        pairs: [
          running('pair-1', 'o/app#6'),
          waiting('pair-2', 'o/app#2', 2, ['o/app#1']),
          queued('pair-3', 'o/app#5', 3)
        ],
        stops: [{ requestId: 's', pairId: 'pair-1' }]
      })
    )
    expect(actions).toEqual([
      { type: 'stop-pair', requestId: 's', pairId: 'pair-1' },
      { type: 'move-on', pairId: 'pair-2', issueKey: 'o/app#2' },
      { type: 'start-queued', pairId: 'pair-2', issueKey: 'o/app#2' }
    ])
    // Moved on but not started, it is ahead of the later one.
    expect(
      queueOrder([
        { ...waiting('pair-2', 'o/app#2', 2, []), waitsFor: null },
        queued('pair-3', 'o/app#5', 3)
      ]).map((pair) => pair.id)
    ).toEqual(['pair-2', 'pair-3'])
  })

  it('then runs the start checks as for any queued pair', () => {
    const issues = new Map(chain().issues)
    issues.set('o/app#2', { openBlockers: [], hasOpenPullRequest: true })
    expect(
      decide(chain({ issues, pairs: [waiting('pair-2', 'o/app#2', 2, ['o/app#1'])] }))
    ).toEqual([
      { type: 'move-on', pairId: 'pair-2', issueKey: 'o/app#2' },
      {
        type: 'leave-queue',
        pairId: 'pair-2',
        issueKey: 'o/app#2',
        reason: 'An open pull request already closes o/app#2.'
      }
    ])
  })

  it('keeps waiting for a new open blocker that is worked on, and says so', () => {
    const issues = new Map(chain().issues)
    issues.set('o/app#2', blockedBy('o/app#1', 'o/app#5'))
    expect(
      decide(
        chain({
          issues,
          pairs: [
            running('pair-1', 'o/app#1'),
            queued('pair-3', 'o/app#5', 1),
            waiting('pair-2', 'o/app#2', 2, ['o/app#1'])
          ]
        })
      )
    ).toEqual([
      {
        type: 'keep-waiting',
        pairId: 'pair-2',
        issueKey: 'o/app#2',
        waitsFor: ['o/app#1', 'o/app#5']
      }
    ])
  })

  it('leaves for a new open blocker that no pair works on, naming it', () => {
    const issues = new Map(chain().issues)
    issues.set('o/app#2', blockedBy('o/app#1', 'o/app#5'))
    expect(
      decide(
        chain({
          issues,
          pairs: [running('pair-1', 'o/app#1'), waiting('pair-2', 'o/app#2', 2, ['o/app#1'])]
        })
      )
    ).toEqual([
      {
        type: 'leave-queue',
        pairId: 'pair-2',
        issueKey: 'o/app#2',
        reason: '#5 is still open, but no team works on it.'
      }
    ])
  })

  it.each([
    ['is stopped', 'stopped'],
    ['failed to start', 'failed'],
    ['is done while its issue stays open', 'done']
  ] as const)('leaves when the pair on its blocker %s', (_label, status) => {
    expect(
      decide(
        chain({
          pairs: [
            { id: 'pair-1', issueKey: 'o/app#1', status, endedAt: 50 },
            waiting('pair-2', 'o/app#2', 2, ['o/app#1'])
          ],
          // Read in full long enough after the end for a merge to have closed it.
          listedAt: 50 + MERGED_ISSUE_CLOSES_WITHIN_MS
        })
      )
    ).toEqual([
      {
        type: 'leave-queue',
        pairId: 'pair-2',
        issueKey: 'o/app#2',
        reason: '#1 is still open, but no team works on it.'
      }
    ])
  })

  it('keeps waiting on a merged blocker until a list read the grace after the merge still has it open', () => {
    // GitHub closes the issue a little after the merge, so a list read just
    // after it can still show the blocker open.
    const grace = MERGED_ISSUE_CLOSES_WITHIN_MS
    for (const status of ['merged', 'done'] as const) {
      for (const listedAt of [null, 50, 100, 101, 100 + grace - 1]) {
        expect(
          decide(
            chain({
              pairs: [
                { id: 'pair-1', issueKey: 'o/app#1', status, endedAt: 100 },
                waiting('pair-2', 'o/app#2', 2, ['o/app#1'])
              ],
              listedAt
            })
          )
        ).toEqual([])
      }
      expect(
        decide(
          chain({
            pairs: [
              { id: 'pair-1', issueKey: 'o/app#1', status, endedAt: 100 },
              waiting('pair-2', 'o/app#2', 2, ['o/app#1'])
            ],
            listedAt: 100 + grace
          })
        )
      ).toEqual([
        {
          type: 'leave-queue',
          pairId: 'pair-2',
          issueKey: 'o/app#2',
          reason: '#1 is still open, but no team works on it.'
        }
      ])
    }
  })

  it('leaves when its own issue is no longer in the list', () => {
    expect(
      decide(
        chain({
          pairs: [running('pair-1', 'o/app#1'), waiting('pair-2', 'o/app#77', 2, ['o/app#1'])]
        })
      )
    ).toEqual([
      {
        type: 'leave-queue',
        pairId: 'pair-2',
        issueKey: 'o/app#77',
        reason: 'o/app#77 is no longer in the issue list.'
      }
    ])
  })

  it('sends a chain away link by link when a link is removed', () => {
    // Removing #2 sends #3 away in the same run. A pair waiting for #3 would go in the next.
    const pairs = [
      running('pair-1', 'o/app#1'),
      waiting('pair-2', 'o/app#2', 2, ['o/app#1']),
      waiting('pair-3', 'o/app#3', 3, ['o/app#2'])
    ]
    expect(decide(chain({ pairs, removes: [{ requestId: 'r', pairId: 'pair-2' }] }))).toEqual([
      { type: 'remove-pair', requestId: 'r', pairId: 'pair-2' },
      {
        type: 'leave-queue',
        pairId: 'pair-3',
        issueKey: 'o/app#3',
        reason: '#2 is still open, but no team works on it.'
      }
    ])
  })

  it('sends a chain away when the running pair at its head is stopped', () => {
    const pairs = [
      running('pair-1', 'o/app#1'),
      waiting('pair-2', 'o/app#2', 2, ['o/app#1']),
      waiting('pair-3', 'o/app#3', 3, ['o/app#2'])
    ]
    const first = decide(chain({ pairs, stops: [{ requestId: 's', pairId: 'pair-1' }] }))
    expect(first).toEqual([
      { type: 'stop-pair', requestId: 's', pairId: 'pair-1' },
      {
        type: 'leave-queue',
        pairId: 'pair-2',
        issueKey: 'o/app#2',
        reason: '#1 is still open, but no team works on it.'
      }
    ])
    // The next run, with #2 gone from the queue, sends #3 after it.
    const next: PairFacts[] = [
      { id: 'pair-1', issueKey: 'o/app#1', status: 'stopped' },
      { id: 'pair-2', issueKey: 'o/app#2', status: 'failed', queuedAt: 2 },
      waiting('pair-3', 'o/app#3', 3, ['o/app#2'])
    ]
    expect(decide(chain({ pairs: next }))).toEqual([
      {
        type: 'leave-queue',
        pairId: 'pair-3',
        issueKey: 'o/app#3',
        reason: '#2 is still open, but no team works on it.'
      }
    ])
  })

  it('refuses a new wait on a blocker that leaves the queue in the same run', () => {
    const pairs = [waiting('pair-2', 'o/app#2', 2, ['o/app#1'])]
    expect(decide(chain({ pairs, starts: [whenUnblocked('c', 'o/app#3')] }))).toEqual([
      {
        type: 'leave-queue',
        pairId: 'pair-2',
        issueKey: 'o/app#2',
        reason: '#1 is still open, but no team works on it.'
      },
      {
        type: 'refuse-start',
        requestId: 'c',
        issueKey: 'o/app#3',
        reason: '#2 is not running or queued.'
      }
    ])
  })

  it('waits while the issue list is not loaded', () => {
    expect(
      decide(chain({ issuesKnown: false, pairs: [waiting('pair-2', 'o/app#2', 2, ['o/app#1'])] }))
    ).toEqual([])
  })

  it('can be removed like a queued pair', () => {
    const pair = waiting('pair-2', 'o/app#2', 2, ['o/app#1'])
    expect(removable(pair)).toBe(true)
    expect(
      decide(
        chain({
          pairs: [running('pair-1', 'o/app#1'), pair],
          removes: [{ requestId: 'r', pairId: 'pair-2' }]
        })
      )
    ).toEqual([{ type: 'remove-pair', requestId: 'r', pairId: 'pair-2' }])
  })
})

describe('waiting for blockers (#117)', () => {
  it('counts the pairs that work on an issue', () => {
    const pairs: PairFacts[] = [
      { id: 'pair-1', issueKey: 'o/app#1', status: 'starting' },
      { id: 'pair-2', issueKey: 'o/app#2', status: 'running' },
      { id: 'pair-3', issueKey: 'o/app#3', status: 'queued', queuedAt: 1 },
      waiting('pair-4', 'o/app#4', 1, ['o/app#3']),
      { id: 'pair-5', issueKey: 'o/app#5', status: 'merged', endedAt: 200 },
      { id: 'pair-6', issueKey: 'o/app#6', status: 'done', endedAt: 50 },
      { id: 'pair-7', issueKey: 'o/app#7', status: 'failed', endedAt: 300 },
      { id: 'pair-8', issueKey: 'o/app#8', status: 'stopped', endedAt: 300 }
    ]
    // Read in full the grace after #6 merged, but not after #5 did.
    expect([...workedOn(pairs, 50 + MERGED_ISSUE_CLOSES_WITHIN_MS)].sort()).toEqual([
      'o/app#1',
      'o/app#2',
      'o/app#3',
      'o/app#4',
      'o/app#5'
    ])
    // Read just after #6 merged, or not read in full yet: its issue may still close.
    expect(workedOn(pairs, 100).has('o/app#6')).toBe(true)
    expect(workedOn(pairs, null).has('o/app#6')).toBe(true)
  })

  it('says why Start when unblocked cannot be used, or nothing when it can', () => {
    const worked = new Set(['o/app#1', 'o/app#2'])
    expect(whenUnblockedRefusal('o/app#9', ['o/app#1', 'o/app#2'], worked)).toBeNull()
    expect(whenUnblockedRefusal('o/app#9', ['o/app#1', 'o/app#3'], worked)).toBe(
      '#3 is not running or queued.'
    )
    expect(whenUnblockedRefusal('o/app#9', ['o/app#3', 'o/app#4', 'x/lib#5'], worked)).toBe(
      '#3, #4 and x/lib#5 are not running or queued.'
    )
  })

  it('decides whether a waiting pair keeps waiting, moves on, or leaves', () => {
    const worked = new Set(['o/app#1'])
    const pair = { issueKey: 'o/app#2' }
    expect(waitingFate(pair, blockedBy('o/app#1'), worked)).toEqual({
      fate: 'wait',
      waitsFor: ['o/app#1']
    })
    expect(waitingFate(pair, ready, worked)).toEqual({ fate: 'move-on' })
    expect(waitingFate(pair, blockedBy('o/app#3', 'o/app#4'), worked)).toEqual({
      fate: 'leave',
      reason: '#3 and #4 are still open, but no team works on them.'
    })
    expect(waitingFate(pair, undefined, worked)).toEqual({
      fate: 'leave',
      reason: 'o/app#2 is no longer in the issue list.'
    })
  })

  it('lists Queued as: in line, then waiting by when each was queued, then those that left', () => {
    const pairs: PairFacts[] = [
      { id: 'pair-1', issueKey: 'o/app#1', status: 'failed', queuedAt: 1, endedAt: 90 },
      waiting('pair-2', 'o/app#2', 30, ['o/app#9']),
      queued('pair-3', 'o/app#3', 40),
      waiting('pair-4', 'o/app#4', 10, ['o/app#9']),
      { id: 'pair-5', issueKey: 'o/app#5', status: 'failed', queuedAt: 2, endedAt: 80 },
      queued('pair-6', 'o/app#6', 20),
      running('pair-7', 'o/app#7'),
      { id: 'pair-8', issueKey: 'o/app#8', status: 'failed', queuedAt: null, endedAt: 1 }
    ]
    expect(queueListing(pairs).map((pair) => pair.id)).toEqual([
      'pair-6',
      'pair-3',
      'pair-4',
      'pair-2',
      'pair-5',
      'pair-1'
    ])
    expect(pairs.filter(isWaiting).map((pair) => pair.id)).toEqual(['pair-2', 'pair-4'])
  })
})

describe('decide: Clarify (#206)', () => {
  const clarify = (requestId: string, issueKey: string) => ({
    requestId,
    issueKey,
    force: false,
    clarify: true
  })
  const planning = (id: string, issueKey: string): PairFacts => ({
    id,
    issueKey,
    status: 'running',
    clarify: true
  })

  it('starts a team of one planner on an issue in the list', () => {
    expect(decide(state({ starts: [clarify('a', 'o/app#1')] }))).toEqual([
      { type: 'start-clarify', requestId: 'a', issueKey: 'o/app#1' }
    ])
  })

  it('starts on a blocked issue without Start anyway, and on one with an open pull request', () => {
    expect(
      decide(state({ cap: 3, starts: [clarify('a', 'o/app#3'), clarify('b', 'o/app#4')] }))
    ).toEqual([
      { type: 'start-clarify', requestId: 'a', issueKey: 'o/app#3' },
      { type: 'start-clarify', requestId: 'b', issueKey: 'o/app#4' }
    ])
  })

  it('takes no place: it starts with every place taken, and is never queued', () => {
    expect(
      decide(state({ pairs: [running('pair-1', 'o/app#2')], starts: [clarify('a', 'o/app#1')] }))
    ).toEqual([{ type: 'start-clarify', requestId: 'a', issueKey: 'o/app#1' }])
  })

  it('does not count against the cap: a pair still starts beside a running planner', () => {
    expect(
      decide(state({ pairs: [planning('pair-1', 'o/app#2')], starts: [start('a', 'o/app#1')] }))
    ).toEqual([{ type: 'start-pair', requestId: 'a', issueKey: 'o/app#1' }])
  })

  it('refuses an issue that is not in the list', () => {
    expect(decide(state({ starts: [clarify('a', 'o/app#77')] }))).toEqual([
      {
        type: 'refuse-start',
        requestId: 'a',
        issueKey: 'o/app#77',
        reason: 'o/app#77 is not in the issue list. Refresh it and try again.'
      }
    ])
  })

  it.each([
    ['a pair', running('pair-1', 'o/app#1')],
    ['a planner', planning('pair-1', 'o/app#1')]
  ])('refuses an issue that %s works on', (_, pair) => {
    expect(decide(state({ cap: 3, pairs: [pair], starts: [clarify('a', 'o/app#1')] }))).toEqual([
      {
        type: 'refuse-start',
        requestId: 'a',
        issueKey: 'o/app#1',
        reason: 'A team is already working on o/app#1.'
      }
    ])
  })

  it('refuses Start on an issue a planner works on', () => {
    expect(
      decide(
        state({ cap: 3, pairs: [planning('pair-1', 'o/app#1')], starts: [start('a', 'o/app#1')] })
      )
    ).toEqual([
      {
        type: 'refuse-start',
        requestId: 'a',
        issueKey: 'o/app#1',
        reason: 'A team is already working on o/app#1.'
      }
    ])
  })

  it('refuses a queued issue, saying to remove it from the queue first', () => {
    expect(
      decide(
        state({
          pairs: [running('pair-1', 'o/app#2'), queued('pair-2', 'o/app#1', 10)],
          starts: [clarify('a', 'o/app#1')]
        })
      )
    ).toEqual([
      {
        type: 'refuse-start',
        requestId: 'a',
        issueKey: 'o/app#1',
        reason: '#1 is queued. Remove it from the queue first.'
      }
    ])
  })

  it('starts one of two clicks in the same run', () => {
    expect(
      decide(state({ cap: 3, starts: [clarify('a', 'o/app#1'), clarify('b', 'o/app#1')] }))
    ).toEqual([
      { type: 'start-clarify', requestId: 'a', issueKey: 'o/app#1' },
      {
        type: 'refuse-start',
        requestId: 'b',
        issueKey: 'o/app#1',
        reason: 'A team is already working on o/app#1.'
      }
    ])
  })

  it('is not a pair working on its issue, so nothing waits for it (#117)', () => {
    const pairs: PairFacts[] = [
      planning('pair-1', 'o/app#1'),
      { id: 'pair-2', issueKey: 'o/app#2', status: 'done', endedAt: 50, clarify: true }
    ]
    expect([...workedOn(pairs, null)]).toEqual([])
    expect(whenUnblockedRefusal('o/app#3', ['o/app#1'], workedOn(pairs, null))).toBe(
      '#1 is not running or queued.'
    )
  })
})
