import { describe, expect, it } from 'vitest'
import {
  decide,
  nextFromQueue,
  queueOrder,
  queuePlaces,
  removable,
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
        reason: 'A pair is already working on o/app#1.'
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
      { type: 'refuse-stop', requestId: 's', pairId: 'pair-1', reason: 'This pair is not running.' }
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
        reason: 'This pair is not queued.'
      },
      {
        type: 'refuse-remove',
        requestId: 's',
        pairId: 'pair-2',
        reason: 'This pair is not queued.'
      },
      {
        type: 'refuse-remove',
        requestId: 't',
        pairId: 'pair-9',
        reason: 'This pair is not queued.'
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
