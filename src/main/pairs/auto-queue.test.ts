import { describe, expect, it, vi } from 'vitest'
import { FakeForge } from '../../../test/helpers/fake-forge'
import { rowPair } from '../../../test/helpers/issues'
import type { IssueDetail, IssueRow } from '../../shared/issues'
import { DEFAULT_LEAVE_ALONE, type ProjectSettings } from '../../shared/projects'
import { ForgeError } from '../forge/forge'
import type { IssueGroups } from '../forge/issue-list'
import { AutoQueue, autoQueuePlan, type AutoQueueInput, type AutoQueueOptions } from './auto-queue'

/** Issue o/app#<number> as the list shows it: opened by jacob, no labels, no pull request, no team. */
function row(number: number, fields: Partial<IssueRow> = {}): IssueRow {
  return {
    key: `o/app#${number}`,
    repo: 'o/app',
    number,
    title: `Issue ${number}`,
    labels: [],
    url: `https://github.com/o/app/issues/${number}`,
    author: 'jacob',
    pullRequest: null,
    blockers: [],
    pair: null,
    startWhenUnblocked: null,
    clarify: null,
    ...fields
  }
}

function groups(fields: Partial<IssueGroups> = {}): IssueGroups {
  return { running: [], queued: [], ready: [], blocked: [], hasOpenPr: [], ...fields }
}

/** Only jacob can push. */
function plan(fields: Partial<AutoQueueInput>) {
  return autoQueuePlan({
    groups: groups(),
    leaveAlone: DEFAULT_LEAVE_ALONE,
    takenOut: new Set(),
    canPush: (_repo, author) => author === 'jacob',
    ...fields
  })
}

const BLOCKED_BY_2 = {
  blockers: [{ key: 'o/app#2', url: '', state: 'open' as const, unreadable: false }]
}

describe('autoQueuePlan (#430)', () => {
  it('queues Ready and Blocked issues lowest number first, a blocked one to wait for its blockers', () => {
    expect(
      plan({
        groups: groups({
          ready: [row(2), row(7)],
          blocked: [row(3, BLOCKED_BY_2), row(9, BLOCKED_BY_2)]
        })
      })
    ).toEqual({
      queue: [
        { issueKey: 'o/app#2', whenUnblocked: false },
        { issueKey: 'o/app#3', whenUnblocked: true },
        { issueKey: 'o/app#7', whenUnblocked: false },
        { issueKey: 'o/app#9', whenUnblocked: true }
      ],
      leave: []
    })
  })

  it('never queues an issue that runs, is queued, is clarified or has an open pull request', () => {
    const queued = rowPair({ status: 'queued', place: 1 })
    expect(
      plan({
        groups: groups({
          running: [row(1, { pair: rowPair() }), row(2, { pair: rowPair({ clarify: true }) })],
          queued: [row(3, { pair: queued })],
          hasOpenPr: [row(4, { pullRequest: { number: 40, url: '' } })],
          // A blocked issue with an open pull request is under Blocked.
          blocked: [row(5, { ...BLOCKED_BY_2, pullRequest: { number: 50, url: '' } })]
        })
      }).queue
    ).toEqual([])
  })

  it('leaves alone an issue with a label from the list, also one added to it', () => {
    const ready = [
      row(1, { labels: ['idea'] }),
      row(2, { labels: ['bug', 'needs:jacob'] }),
      row(3, { labels: ['later'] }),
      row(4, { labels: ['bug'] })
    ]
    expect(plan({ groups: groups({ ready }) }).queue.map((pick) => pick.issueKey)).toEqual([
      'o/app#3',
      'o/app#4'
    ])
    expect(
      plan({ groups: groups({ ready }), leaveAlone: [...DEFAULT_LEAVE_ALONE, 'later'] }).queue.map(
        (pick) => pick.issueKey
      )
    ).toEqual(['o/app#4'])
    // An empty list leaves no label alone.
    expect(plan({ groups: groups({ ready }), leaveAlone: [] }).queue).toHaveLength(4)
  })

  it('queues only issues whose author can push to their repo', () => {
    const canPush = vi.fn((repo: string, author: string) => repo === 'o/app' && author === 'jacob')
    const ready = [
      row(1, { author: 'stranger' }),
      row(2),
      row(3, { author: '' }),
      row(4, { key: 'o/lib#4', repo: 'o/lib' })
    ]
    expect(plan({ groups: groups({ ready }), canPush }).queue).toEqual([
      { issueKey: 'o/app#2', whenUnblocked: false }
    ])
    expect(canPush).toHaveBeenCalledWith('o/app', 'stranger')
    expect(canPush).toHaveBeenCalledWith('o/lib', 'jacob')
  })

  it('does not queue an issue you took out: removed from the queue, or its team stopped', () => {
    expect(
      plan({
        groups: groups({ ready: [row(1), row(2)], blocked: [row(3, BLOCKED_BY_2)] }),
        takenOut: new Set(['o/app#1', 'o/app#3'])
      }).queue
    ).toEqual([{ issueKey: 'o/app#2', whenUnblocked: false }])
  })

  it('queues an issue whose last team is a planner that clarified it, and none whose last team failed, stopped or merged', () => {
    const ready = [
      row(1, { pair: rowPair({ status: 'done', clarify: true }) }),
      row(2, { pair: rowPair({ status: 'failed', error: 'No slot.' }) }),
      row(3, { pair: rowPair({ status: 'stopped' }) }),
      row(4, { pair: rowPair({ status: 'merged' }) }),
      row(5, { pair: rowPair({ status: 'done' }) }),
      row(6, { pair: rowPair({ status: 'failed', clarify: true }) }),
      row(7, { pair: rowPair({ status: 'stopped', clarify: true }) })
    ]
    expect(plan({ groups: groups({ ready }) }).queue).toEqual([
      { issueKey: 'o/app#1', whenUnblocked: false }
    ])
  })

  it("takes out of the queue auto queue's teams that have not started once their issue gets a label it leaves alone", () => {
    const auto = (id: string, fields = {}) =>
      rowPair({ id, status: 'queued', place: 1, autoQueued: true, ...fields })
    const queued = [
      row(1, { labels: ['idea'], pair: auto('pair-1') }),
      // Waiting for its blockers: it has not started either.
      row(2, { labels: ['needs:jacob'], pair: auto('pair-2', { place: null, waitsFor: [] }) }),
      // You queued it, so it stays.
      row(3, { labels: ['idea'], pair: rowPair({ id: 'pair-3', status: 'queued', place: 2 }) }),
      // No label auto queue leaves alone.
      row(4, { labels: ['bug'], pair: auto('pair-4') })
    ]
    const running = [
      row(5, { labels: ['idea'], pair: rowPair({ id: 'pair-5', autoQueued: true }) })
    ]
    expect(plan({ groups: groups({ queued, running }) })).toEqual({
      queue: [],
      leave: ['pair-1', 'pair-2']
    })
  })
})

describe('AutoQueue (#430)', () => {
  const settings = (fields: Partial<ProjectSettings> = {}) =>
    ({
      autoQueue: true,
      autoQueueLeaveAlone: [...DEFAULT_LEAVE_ALONE],
      ...fields
    }) as ProjectSettings

  function setup(
    list: IssueGroups,
    fields: { settings?: ProjectSettings; settled?: boolean } = {}
  ) {
    const forge = new FakeForge()
    forge.pushers.add('o/app jacob')
    const taken = new Set<string>()
    const calls: string[] = []
    const closed = new Set<string>()
    let now = 0
    const options: AutoQueueOptions = {
      project: () => ({ settings: fields.settings ?? settings() }),
      issues: {
        groups: () => list,
        settled: () => fields.settled ?? true,
        detail: (projectId, key) =>
          closed.has(key)
            ? { state: 'closed', projectId, key }
            : ({ state: 'not-listed', projectId, key } as IssueDetail)
      },
      pairs: {
        records: async () => [],
        takenOut: async () => [...taken],
        forgetTakenOut: async (_projectId, keys) => {
          for (const key of keys) taken.delete(key)
          calls.push(`forget ${keys.join(' ')}`)
        },
        autoQueue: async (_projectId, issueKey, whenUnblocked) => {
          calls.push(`queue ${issueKey}${whenUnblocked ? ' when unblocked' : ''}`)
          return { started: false, reason: 'Refused.' }
        },
        leaveAlone: async (_projectId, pairId) => {
          calls.push(`leave ${pairId}`)
          return { removed: true }
        }
      },
      forge,
      now: () => now
    }
    return {
      queue: new AutoQueue(options),
      forge,
      calls,
      taken,
      closed,
      tick: (ms: number) => (now += ms)
    }
  }

  it('queues what the rule picks, in its order, and asks GitHub once per author', async () => {
    const { queue, forge, calls } = setup(
      groups({
        ready: [
          row(4),
          row(6, { author: 'stranger' }),
          row(8, { labels: ['idea'], author: 'other' })
        ],
        blocked: [row(5, BLOCKED_BY_2)]
      })
    )
    await queue.run('app')
    expect(calls).toEqual(['queue o/app#4', 'queue o/app#5 when unblocked'])
    // Not about the author of an issue it leaves alone anyway.
    expect(forge.calls).toEqual(['canPush o/app', 'canPush o/app'])
  })

  it('keeps what GitHub said for ten minutes, and asks again after an error', async () => {
    const { queue, forge, calls, tick } = setup(groups({ ready: [row(1)] }))
    forge.failures.set('o/app', new ForgeError('network', 'Could not reach GitHub.'))
    await queue.run('app')
    expect(calls).toEqual([])

    forge.failures.clear()
    await queue.run('app')
    tick(9 * 60_000)
    await queue.run('app')
    expect(calls).toEqual(['queue o/app#1', 'queue o/app#1'])
    expect(forge.calls).toHaveLength(2)
    tick(60_000)
    await queue.run('app')
    expect(forge.calls).toHaveLength(3)
  })

  it('does nothing while auto queue is off or the list is not settled', async () => {
    const off = setup(groups({ ready: [row(1)] }), { settings: settings({ autoQueue: false }) })
    await off.queue.run('app')
    const loading = setup(groups({ ready: [row(1)] }), { settled: false })
    await loading.queue.run('app')
    expect([...off.calls, ...loading.calls, ...off.forge.calls, ...loading.forge.calls]).toEqual([])
  })

  it('forgets an issue you took out once it is closed, and keeps one still open', async () => {
    const { queue, calls, taken, closed } = setup(groups({ ready: [row(2)] }))
    taken.add('o/app#1')
    taken.add('o/app#2')
    closed.add('o/app#1')
    await queue.run('app')
    expect(calls).toEqual(['forget o/app#1'])
    expect([...taken]).toEqual(['o/app#2'])
  })

  it('takes its own teams out of the queue when their issue gets a label it leaves alone', async () => {
    const { queue, calls } = setup(
      groups({
        queued: [
          row(1, {
            labels: ['needs:jacob'],
            pair: rowPair({ id: 'pair-1', status: 'queued', place: 1, autoQueued: true })
          })
        ]
      })
    )
    await queue.run('app')
    expect(calls).toEqual(['leave pair-1'])
  })

  it('looks once more after a look asked for while one runs, not once per ask', async () => {
    const { queue, forge, calls } = setup(groups({ ready: [row(1)] }))
    let open = (): void => {}
    forge.gate = new Promise((resolve) => (open = resolve))
    const first = queue.run('app')
    await Promise.resolve()
    void queue.run('app')
    void queue.run('app')
    forge.gate = null
    open()
    await first
    expect(calls).toEqual(['queue o/app#1', 'queue o/app#1'])
  })
})
