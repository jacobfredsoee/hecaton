import { describe, expect, it, vi } from 'vitest'
import { FakeForge } from '../../../test/helpers/fake-forge'
import { rowPair } from '../../../test/helpers/issues'
import type { Repo } from '../../shared/projects'
import { ForgeError, type ForgeIssue } from './forge'
import {
  clarifyAction,
  externalBlockers,
  groupIssues,
  IssueListService,
  type IssueListProject,
  type PairOfIssue,
  type RepoIssues
} from './issue-list'

function issue(number: number, updatedAt: string, labels: string[] = []): ForgeIssue {
  return {
    number,
    title: `Issue ${number}`,
    body: '',
    labels,
    url: `https://github.com/o/app/issues/${number}`,
    updatedAt,
    author: 'jacob'
  }
}

/** A running pair on issue o/app#<number>, with only the fields a test is about overridden. */
function pairOf(number: number, fields: Partial<PairOfIssue> = {}): PairOfIssue {
  return {
    id: `pair-${number}`,
    issueKey: `o/app#${number}`,
    status: 'running',
    error: null,
    mergedAt: null,
    place: null,
    queuedAt: null,
    waitsFor: null,
    clarify: false,
    autoQueued: false,
    ...fields
  }
}

const app = { owner: 'o', name: 'app' }
const lib = { owner: 'o', name: 'lib' }

describe('groupIssues', () => {
  it('puts issues an open pull request closes under "Has open PR", the rest under "Ready"', () => {
    const { ready, hasOpenPr } = groupIssues(
      [
        {
          repo: app,
          issues: [issue(1, '2026-12-01T00:00:00Z'), issue(2, '2026-12-02T00:00:00Z')],
          pullRequests: [
            {
              number: 9,
              headBranch: 'b',
              url: 'https://github.com/o/app/pull/9',
              closes: ['o/app#2']
            }
          ]
        }
      ],
      []
    )
    expect(ready.map((row) => row.key)).toEqual(['o/app#1'])
    expect(hasOpenPr).toMatchObject([
      { key: 'o/app#2', pullRequest: { number: 9, url: 'https://github.com/o/app/pull/9' } }
    ])
  })

  it('flags an issue still open five minutes after its pull request was merged', () => {
    const merged = (mergedAt: number) => pairOf(1, { status: 'done', mergedAt })
    const repos = [{ repo: app, issues: [issue(1, '2026-12-01T00:00:00Z')], pullRequests: [] }]
    const now = Date.UTC(2026, 11, 11, 18, 10)
    const at = (mergedAt: number) =>
      groupIssues(repos, [], new Map(), [merged(mergedAt)], now).ready[0]?.pair
    expect(at(now - 4 * 60_000)).toMatchObject({ status: 'done', stillOpenAfterMerge: false })
    expect(at(now - 5 * 60_000)).toMatchObject({ status: 'done', stillOpenAfterMerge: true })
  })

  it('lists an issue a planner clarifies under Running, and its own again once it is done (#206)', () => {
    const repos = [{ repo: app, issues: [issue(1, '2026-12-01T00:00:00Z')], pullRequests: [] }]
    const now = Date.UTC(2026, 11, 15, 10, 0)
    const running = groupIssues(repos, [], new Map(), [pairOf(1, { clarify: true })], now)
    expect(running.running).toMatchObject([
      { key: 'o/app#1', pair: { status: 'running', clarify: true } }
    ])
    // It merged nothing, so the issue is not flagged as still open after a merge.
    const done = groupIssues(
      repos,
      [],
      new Map(),
      [pairOf(1, { status: 'done', mergedAt: now - 60 * 60_000, clarify: true })],
      now
    )
    expect(done.running).toEqual([])
    expect(done.ready).toMatchObject([
      { key: 'o/app#1', pair: { status: 'done', stillOpenAfterMerge: false } }
    ])
  })

  it('puts the issue of a queued pair under Queued, in line, and not under Ready (#100)', () => {
    const { queued, ready } = groupIssues(
      [
        {
          repo: app,
          issues: [
            issue(1, '2026-12-01T00:00:00Z'),
            issue(2, '2026-12-02T00:00:00Z'),
            issue(3, '2026-12-03T00:00:00Z')
          ],
          pullRequests: []
        }
      ],
      [],
      new Map(),
      [
        pairOf(1, { status: 'queued', place: 2 }),
        pairOf(2, { status: 'queued', place: 1 }),
        pairOf(3, { status: 'failed', error: 'An open pull request already closes it.', place: 5 })
      ]
    )
    // In line, the next one first, whatever their dates.
    expect(queued.map((row) => [row.key, row.pair?.place])).toEqual([
      ['o/app#2', 1],
      ['o/app#1', 2]
    ])
    // One that left the queue is back in its group, with no place.
    expect(ready.map((row) => [row.key, row.pair?.status, row.pair?.place])).toEqual([
      ['o/app#3', 'failed', null]
    ])
  })

  it('gives each row its author, and says on a queued row whether auto queue queued it (#430)', () => {
    const { queued, ready } = groupIssues(
      [
        {
          repo: app,
          issues: [
            issue(1, '2026-12-01T00:00:00Z'),
            { ...issue(2, '2026-12-02T00:00:00Z'), author: 'stranger' },
            issue(3, '2026-12-03T00:00:00Z')
          ],
          pullRequests: []
        }
      ],
      [],
      new Map(),
      [
        pairOf(1, { status: 'queued', place: 1, autoQueued: true }),
        pairOf(3, { status: 'queued', place: 2 })
      ]
    )
    expect(queued.map((row) => [row.key, row.author, row.pair?.autoQueued])).toEqual([
      ['o/app#1', 'jacob', true],
      ['o/app#3', 'jacob', false]
    ])
    expect(ready.map((row) => [row.key, row.author, row.pair])).toEqual([
      ['o/app#2', 'stranger', null]
    ])
  })

  it('lists a pair waiting for its blockers under Queued, after those in line (#117)', () => {
    const { queued, blocked } = groupIssues(
      [
        {
          repo: app,
          issues: [1, 2, 3, 4].map((n) => issue(n, `2026-12-0${n}T00:00:00Z`)),
          pullRequests: []
        }
      ],
      [],
      new Map(),
      [
        pairOf(1, { status: 'queued', queuedAt: 30, waitsFor: ['o/app#9'] }),
        pairOf(2, { status: 'queued', place: 1, queuedAt: 40 }),
        pairOf(3, { status: 'queued', queuedAt: 10, waitsFor: ['o/app#8', 'o/app#9'] }),
        pairOf(4, { status: 'queued', place: 2, queuedAt: 50 })
      ]
    )
    expect(queued.map((row) => [row.key, row.pair?.place, row.pair?.waitsFor])).toEqual([
      ['o/app#2', 1, null],
      ['o/app#4', 2, null],
      ['o/app#3', null, ['o/app#8', 'o/app#9']],
      ['o/app#1', null, ['o/app#9']]
    ])
    expect(blocked).toEqual([])
  })

  it('lists each group but Queued by number, lowest first, however recently each was updated (#241)', () => {
    // As gh lists them, newest first. In each group but Queued, the higher number was updated last.
    const issues = [
      issue(10, '2026-12-01T00:00:00Z'),
      issue(9, '2026-12-10T00:00:00Z'),
      { ...issue(8, '2026-12-08T00:00:00Z'), body: 'Blocked by other/x#1' },
      { ...issue(7, '2026-12-03T00:00:00Z'), body: 'Blocked by other/x#1' },
      issue(6, '2026-12-06T00:00:00Z'),
      issue(5, '2026-12-05T00:00:00Z'),
      issue(4, '2026-12-01T00:00:00Z'),
      issue(3, '2026-12-02T00:00:00Z'),
      issue(2, '2026-12-09T00:00:00Z'),
      issue(1, '2026-12-04T00:00:00Z')
    ]
    const groups = groupIssues(
      [
        {
          repo: app,
          issues,
          pullRequests: [{ number: 11, headBranch: 'b', url: 'u', closes: ['o/app#1', 'o/app#2'] }]
        }
      ],
      [],
      new Map(),
      [
        pairOf(5),
        pairOf(3),
        pairOf(9, { status: 'queued', place: 2 }),
        pairOf(10, { status: 'queued', place: 1 })
      ]
    )
    const numbers = (rows: { number: number }[]) => rows.map((row) => row.number)
    expect(numbers(groups.running)).toEqual([3, 5])
    expect(numbers(groups.ready)).toEqual([4, 6])
    expect(numbers(groups.blocked)).toEqual([7, 8])
    expect(numbers(groups.hasOpenPr)).toEqual([1, 2])
    // Queued keeps its line, whatever the numbers.
    expect(numbers(groups.queued)).toEqual([10, 9])
  })

  it("lists the same number in two repos in the order of the project's repos (#241)", () => {
    const appIssues = {
      repo: app,
      issues: [issue(3, '2026-12-01T00:00:00Z'), issue(1, '2026-12-05T00:00:00Z')],
      pullRequests: []
    }
    const libIssues = {
      repo: lib,
      issues: [issue(2, '2026-12-03T00:00:00Z'), issue(1, '2026-12-02T00:00:00Z')],
      pullRequests: []
    }
    const keys = (repos: RepoIssues[]) => groupIssues(repos, []).ready.map((row) => row.key)
    expect(keys([libIssues, appIssues])).toEqual(['o/lib#1', 'o/app#1', 'o/lib#2', 'o/app#3'])
    expect(keys([appIssues, libIssues])).toEqual(['o/app#1', 'o/lib#1', 'o/lib#2', 'o/app#3'])
    expect(groupIssues([appIssues, libIssues], []).ready[1]).toMatchObject({
      repo: 'o/lib',
      number: 1,
      title: 'Issue 1'
    })
  })

  it('leaves out issues with a hidden label', () => {
    const { ready } = groupIssues(
      [
        {
          repo: app,
          issues: [
            issue(1, '2026-12-01T00:00:00Z', ['needs:human']),
            issue(2, '2026-12-01T00:00:00Z', ['bug'])
          ],
          pullRequests: []
        }
      ],
      ['needs:human']
    )
    expect(ready.map((row) => row.number)).toEqual([2])
  })

  it('reads no meaning into a label that is not hidden, needs:human included', () => {
    const waiting = ['needs:human']
    const { ready, blocked, hasOpenPr } = groupIssues(
      [
        {
          repo: app,
          issues: [
            issue(1, '2026-12-01T00:00:00Z', waiting),
            { ...issue(2, '2026-12-02T00:00:00Z', waiting), body: 'Blocked by #1' },
            issue(3, '2026-12-03T00:00:00Z', waiting)
          ],
          pullRequests: [
            {
              number: 9,
              headBranch: 'b',
              url: 'https://github.com/o/app/pull/9',
              closes: ['o/app#3']
            }
          ]
        }
      ],
      []
    )
    expect(ready).toMatchObject([{ number: 1, labels: waiting }])
    expect(blocked).toMatchObject([{ number: 2, labels: waiting }])
    expect(hasOpenPr).toMatchObject([{ number: 3, labels: waiting }])
  })

  it('does not match a pull request in one repo to the same number in another', () => {
    const { hasOpenPr } = groupIssues(
      [
        { repo: app, issues: [issue(5, '2026-12-01T00:00:00Z')], pullRequests: [] },
        {
          repo: lib,
          issues: [],
          pullRequests: [{ number: 1, headBranch: 'b', url: 'u', closes: ['o/lib#5'] }]
        }
      ],
      []
    )
    expect(hasOpenPr).toEqual([])
  })
})

function repo(name: string): Repo {
  return { path: `/code/${name}`, folder: name, owner: 'o', name, defaultBranch: 'main' }
}

function setup(repos: Repo[] = [repo('app'), repo('lib')]) {
  const forge = new FakeForge()
  const onChange = vi.fn()
  const service = new IssueListService({
    forge,
    project: (id) => (id === 'p' ? { repos, hiddenLabels: ['needs:human'] } : null),
    onChange,
    now: () => 1000
  })
  return { forge, onChange, service }
}

describe('IssueListService', () => {
  it('fetches every repo and reports the grouped list', async () => {
    const { forge, onChange, service } = setup()
    forge.issues.set('o/app', [issue(1, '2026-12-01T00:00:00Z')])
    forge.issues.set('o/lib', [
      issue(2, '2026-12-02T00:00:00Z'),
      issue(3, '2026-12-03T00:00:00Z', ['needs:human'])
    ])

    expect(service.view('p').refreshedAt).toBeNull()
    await service.refresh('p')

    const view = service.view('p')
    expect(view).toMatchObject({
      projectId: 'p',
      showRepo: true,
      refreshedAt: 1000,
      repos: [
        { repo: 'o/app', loading: false, error: null },
        { repo: 'o/lib', loading: false, error: null }
      ]
    })
    expect(view.ready.map((row) => row.key)).toEqual(['o/app#1', 'o/lib#2'])
    expect(onChange).toHaveBeenLastCalledWith(view)
  })

  it('narrows the view by the label filter, but gives pairs every issue (#76)', async () => {
    const forge = new FakeForge()
    const service = new IssueListService({
      forge,
      project: () => ({
        repos: [repo('app')],
        hiddenLabels: ['needs:human'],
        labelFilter: { only: [], hide: ['blocked'] }
      }),
      pairs: () => [pairOf(1)],
      onChange: vi.fn(),
      now: () => 1000
    })
    forge.issues.set('o/app', [
      issue(1, '2026-12-01T00:00:00Z', ['blocked']),
      issue(2, '2026-12-02T00:00:00Z', ['blocked']),
      issue(3, '2026-12-03T00:00:00Z'),
      issue(4, '2026-12-04T00:00:00Z', ['blocked', 'needs:human'])
    ])
    await service.refresh('p')

    const view = service.view('p')
    // The running pair's issue stays, whatever the filter says.
    expect(view.running.map((row) => row.key)).toEqual(['o/app#1'])
    expect(view.ready.map((row) => row.key)).toEqual(['o/app#3'])
    expect(view.filteredOut).toBe(1)
    // An issue with a hidden label never reaches the list, so its labels are not counted.
    expect(view.labels).toEqual([{ name: 'blocked', count: 2, state: 'hide' }])

    const groups = service.groups('p')
    expect(groups.ready.map((row) => row.key)).toEqual(['o/app#2', 'o/app#3'])
  })

  it("says whether the project's auto queue is on, for the switch on the list (#430)", async () => {
    const project: IssueListProject = { repos: [repo('app')], hiddenLabels: [] }
    const service = new IssueListService({
      forge: new FakeForge(),
      project: () => project,
      onChange: vi.fn()
    })
    expect(service.view('p').autoQueue).toBe(false)
    project.autoQueue = true
    expect(service.view('p').autoQueue).toBe(true)
  })

  it('tells auto queue once per refresh that it ended, after the window has the list (#430)', async () => {
    const forge = new FakeForge()
    const seen: string[] = []
    const service = new IssueListService({
      forge,
      project: () => ({ repos: [repo('app'), repo('lib')], hiddenLabels: [] }),
      onChange: (view) => seen.push(`list ${view.ready.length}`),
      onRefreshed: (projectId) => seen.push(`refreshed ${projectId} ${service.settled(projectId)}`)
    })
    forge.issues.set('o/app', [issue(1, '2026-12-01T00:00:00Z')])
    await service.refresh('p')
    expect(seen.filter((line) => line.startsWith('refreshed'))).toEqual(['refreshed p true'])
    expect(seen.at(-2)).toBe('list 1')

    // A failed fetch ends a refresh too: auto queue then finds the list as it was.
    forge.failures.set('o/lib', new ForgeError('network', 'Could not reach GitHub.'))
    await service.refresh('p')
    expect(seen.filter((line) => line.startsWith('refreshed'))).toHaveLength(2)
  })

  it('shows one failing repo with its reason and still lists the others', async () => {
    const { forge, service } = setup()
    forge.issues.set('o/app', [issue(1, '2026-12-01T00:00:00Z')])
    forge.failures.set('o/lib', new ForgeError('no-access', 'No access to this repository: o/lib'))
    await service.refresh('p')
    const view = service.view('p')
    expect(view.ready.map((row) => row.key)).toEqual(['o/app#1'])
    expect(view.repos[1]).toEqual({
      repo: 'o/lib',
      loading: false,
      error: { kind: 'no-access', message: 'No access to this repository: o/lib' },
      mainFailed: false
    })
  })

  it('never runs two fetches of the same repo at once', async () => {
    const { forge, service } = setup([repo('app')])
    let open: () => void = () => {}
    forge.gate = new Promise((done) => (open = done))
    const first = service.refresh('p')
    const second = service.refresh('p')
    expect(service.view('p').repos[0]?.loading).toBe(true)
    open()
    await Promise.all([first, second])
    expect(forge.calls).toEqual(['listOpenIssues o/app', 'listOpenPullRequests o/app'])
  })

  it('is settled once every repo was fetched and the blockers looked up, and not while it refreshes (#100)', async () => {
    const { forge, service } = setup([repo('app')])
    expect(service.settled('p')).toBe(false)
    forge.failures.set('o/app', new ForgeError('network', 'offline'))
    await service.refresh('p')
    expect(service.settled('p')).toBe(false)

    forge.failures.delete('o/app')
    await service.refresh('p')
    expect(service.settled('p')).toBe(true)

    let open: () => void = () => {}
    forge.gate = new Promise((done) => (open = done))
    const again = service.refresh('p')
    expect(service.settled('p')).toBe(false)
    open()
    await again
    expect(service.settled('p')).toBe(true)
    // A later failure keeps the last list, which stays good enough to check a queued pair against.
    forge.failures.set('o/app', new ForgeError('network', 'offline'))
    await service.refresh('p')
    expect(service.settled('p')).toBe(true)
  })

  it('says on each blocked issue whether Start when unblocked can queue it (#117)', async () => {
    const forge = new FakeForge()
    const asked: [string, string, string[]][] = []
    const service = new IssueListService({
      forge,
      project: () => ({ repos: [repo('app')], hiddenLabels: [] }),
      whenUnblocked: (projectId, issueKey, openBlockers) => {
        asked.push([projectId, issueKey, openBlockers])
        return issueKey === 'o/app#3' ? '#2 is not running or queued.' : null
      },
      onChange: () => {}
    })
    const withBody = (number: number, body: string): ForgeIssue => ({
      ...issue(number, `2026-12-0${number}T00:00:00Z`),
      body
    })
    forge.issues.set('o/app', [
      withBody(1, ''),
      withBody(2, 'Blocked by #1'),
      withBody(3, 'Blocked by #2, #9')
    ])
    // #9 is closed: it is not in the list.
    await service.refresh('p')
    const { ready, blocked } = service.groups('p')
    expect(ready.map((row) => [row.key, row.startWhenUnblocked])).toEqual([['o/app#1', null]])
    expect(blocked.map((row) => [row.key, row.startWhenUnblocked])).toEqual([
      ['o/app#2', { allowed: true }],
      ['o/app#3', { allowed: false, reason: '#2 is not running or queued.' }]
    ])
    // Only open blockers are asked about.
    expect(asked).toContainEqual(['p', 'o/app#3', ['o/app#2']])
    expect(service.detail('p', 'o/app#3')).toMatchObject({
      group: 'blocked',
      row: { startWhenUnblocked: { allowed: false } }
    })
  })

  it('puts Clarify on every row of a project with a role at the before step on (#206)', async () => {
    const forge = new FakeForge()
    let clarifies = true
    const service = new IssueListService({
      forge,
      project: () => ({ repos: [repo('app')], hiddenLabels: [] }),
      pairs: () => [pairOf(3)],
      clarifies: (projectId) => projectId === 'p' && clarifies,
      onChange: () => {}
    })
    forge.issues.set('o/app', [
      issue(1, '2026-12-01T00:00:00Z'),
      { ...issue(2, '2026-12-02T00:00:00Z'), body: 'Blocked by #1' },
      issue(3, '2026-12-03T00:00:00Z')
    ])
    await service.refresh('p')
    const groups = service.groups('p')
    expect(groups.ready.map((row) => [row.key, row.clarify])).toEqual([
      ['o/app#1', { allowed: true }]
    ])
    expect(groups.blocked.map((row) => [row.key, row.clarify])).toEqual([
      ['o/app#2', { allowed: true }]
    ])
    expect(groups.running.map((row) => [row.key, row.clarify])).toEqual([
      ['o/app#3', { allowed: false, reason: 'A team is working on this issue.' }]
    ])
    expect(service.detail('p', 'o/app#1')).toMatchObject({ row: { clarify: { allowed: true } } })

    // With the role off, the issue view has Talk about it instead.
    clarifies = false
    expect(service.detail('p', 'o/app#1')).toMatchObject({ row: { clarify: null } })
  })

  it('knows when the list was last read in full: the oldest fetch behind it (#117)', async () => {
    let clock = 1000
    const forge = new FakeForge()
    const service = new IssueListService({
      forge,
      project: () => ({ repos: [repo('app'), repo('lib')], hiddenLabels: [] }),
      onChange: () => {},
      now: () => clock++
    })
    expect(service.listedAt('p')).toBeNull()
    await service.refresh('p')
    // Both fetches began before either ended.
    expect(service.listedAt('p')).toBe(1000)

    clock = 5000
    await service.refresh('p')
    expect(service.listedAt('p')).toBe(5000)

    // A repo whose latest fetch failed is not known to be current.
    forge.failures.set('o/lib', new ForgeError('network', 'offline'))
    clock = 9000
    await service.refresh('p')
    expect(service.listedAt('p')).toBeNull()
    forge.failures.delete('o/lib')
    clock = 12000
    await service.refresh('p')
    expect(service.listedAt('p')).toBe(12000)
  })

  it('shows the repo only when the project has more than one', async () => {
    const { service } = setup([repo('app')])
    expect(service.view('p').showRepo).toBe(false)
  })

  it('ignores a project that is gone', async () => {
    const { onChange, service } = setup()
    await service.refresh('gone')
    expect(onChange).not.toHaveBeenCalled()
  })
})

function blocked(number: number, body: string): ForgeIssue {
  return { ...issue(number, '2026-12-01T00:00:00Z'), body }
}

describe('blockers', () => {
  it('reads a blocker in the project as open while it is an open issue, and closed otherwise', () => {
    const { ready, blocked: blockedRows } = groupIssues(
      [
        {
          repo: app,
          issues: [
            blocked(1, 'Blocked by #2'),
            issue(2, '2026-12-01T00:00:00Z'),
            blocked(3, 'Blocked by #99')
          ],
          pullRequests: []
        }
      ],
      []
    )
    expect(blockedRows.map((row) => row.key)).toEqual(['o/app#1'])
    expect(blockedRows[0]?.blockers).toEqual([
      { key: 'o/app#2', url: 'https://github.com/o/app/issues/2', state: 'open', unreadable: false }
    ])
    expect(ready.map((row) => row.key).sort()).toEqual(['o/app#2', 'o/app#3'])
    expect(ready.find((row) => row.number === 3)?.blockers[0]?.state).toBe('closed')
  })

  it('reads a blocker in another project repo from that repo', () => {
    const { blocked: blockedRows } = groupIssues(
      [
        { repo: app, issues: [blocked(1, 'Blocked by o/lib#5')], pullRequests: [] },
        { repo: lib, issues: [issue(5, '2026-12-01T00:00:00Z')], pullRequests: [] }
      ],
      []
    )
    expect(blockedRows.map((row) => row.key)).toEqual(['o/app#1'])
  })

  it('takes blockers outside the project from what was looked up, and counts unknown ones as open', () => {
    const external = new Map([
      ['other/x#1', { state: 'closed' as const, unreadable: false }],
      ['other/x#2', { state: 'open' as const, unreadable: true }]
    ])
    const { ready, blocked: blockedRows } = groupIssues(
      [
        {
          repo: app,
          issues: [
            blocked(1, 'Blocked by other/x#1'),
            blocked(2, 'Blocked by other/x#2'),
            blocked(3, 'Blocked by other/x#3')
          ],
          pullRequests: []
        }
      ],
      [],
      external
    )
    expect(ready.map((row) => row.key)).toEqual(['o/app#1'])
    expect(blockedRows.map((row) => [row.key, row.blockers[0]?.unreadable])).toEqual([
      ['o/app#2', true],
      ['o/app#3', false]
    ])
  })

  it('puts a blocked issue under Blocked even when a pull request closes it', () => {
    const { blocked: blockedRows, hasOpenPr } = groupIssues(
      [
        {
          repo: app,
          issues: [blocked(1, 'Blocked by #2'), issue(2, '2026-12-01T00:00:00Z')],
          pullRequests: [{ number: 9, headBranch: 'b', url: 'u', closes: ['o/app#1'] }]
        }
      ],
      []
    )
    expect(blockedRows.map((row) => row.key)).toEqual(['o/app#1'])
    expect(blockedRows[0]?.pullRequest?.number).toBe(9)
    expect(hasOpenPr).toEqual([])
  })

  it('does not read the blocked label', () => {
    const { ready } = groupIssues(
      [{ repo: app, issues: [issue(1, '2026-12-01T00:00:00Z', ['blocked'])], pullRequests: [] }],
      []
    )
    expect(ready.map((row) => row.key)).toEqual(['o/app#1'])
  })

  it('lists only blockers outside the project, from issues that are shown', () => {
    expect(
      externalBlockers(
        [
          {
            repo: app,
            issues: [
              blocked(1, 'Blocked by #2, o/lib#3, other/x#4'),
              { ...blocked(5, 'Blocked by other/x#6'), labels: ['needs:human'] }
            ],
            pullRequests: []
          },
          { repo: lib, issues: [], pullRequests: [] }
        ],
        ['needs:human']
      )
    ).toEqual(['other/x#4'])
  })
})

describe('IssueListService and blockers', () => {
  it('looks up blockers in other repos on every refresh, and moves the issue when one closes', async () => {
    const { forge, service } = setup([repo('app')])
    forge.issues.set('o/app', [blocked(1, 'Blocked by other/x#7')])
    await service.refresh('p')
    expect(service.view('p').blocked.map((row) => row.key)).toEqual(['o/app#1'])
    expect(forge.calls).toContain('getIssueState other/x')

    forge.closed.add('other/x#7')
    await service.refresh('p')
    expect(service.view('p').blocked).toEqual([])
    expect(service.view('p').ready[0]?.blockers[0]).toMatchObject({
      key: 'other/x#7',
      state: 'closed'
    })
  })

  it('counts a blocker it cannot read as open, and marks it', async () => {
    const { forge, service } = setup([repo('app')])
    forge.issues.set('o/app', [blocked(1, 'Blocked by secret/repo#1')])
    forge.failures.set('secret/repo', new ForgeError('no-access', 'No access'))
    await service.refresh('p')
    expect(service.view('p').blocked[0]?.blockers).toEqual([
      {
        key: 'secret/repo#1',
        url: 'https://github.com/secret/repo/issues/1',
        state: 'open',
        unreadable: true
      }
    ])
  })

  it('does not call the forge for blockers in the project', async () => {
    const { forge, service } = setup([repo('app')])
    forge.issues.set('o/app', [blocked(1, 'Blocked by #2')])
    await service.refresh('p')
    expect(forge.calls.filter((call) => call.startsWith('getIssueState'))).toEqual([])
  })
})

describe('blockers in project repos whose list is not complete', () => {
  it('counts a blocker open while its repo has not loaded yet', () => {
    const { blocked: blockedRows } = groupIssues(
      [
        { repo: app, issues: [blocked(1, 'Blocked by o/lib#3')], pullRequests: [], complete: true },
        { repo: lib, issues: [], pullRequests: [], complete: false }
      ],
      []
    )
    expect(blockedRows.map((row) => row.key)).toEqual(['o/app#1'])
    expect(blockedRows[0]?.blockers[0]).toMatchObject({ key: 'o/lib#3', state: 'open' })
  })

  it('looks the blocker up when its repo is incomplete, and only then', () => {
    expect(
      externalBlockers(
        [
          {
            repo: app,
            issues: [blocked(1, 'Blocked by o/lib#3, #2')],
            pullRequests: [],
            complete: true
          },
          { repo: lib, issues: [], pullRequests: [], complete: false }
        ],
        []
      )
    ).toEqual(['o/lib#3'])
  })

  it('keeps an issue blocked when the blocker repo fails, with the blocker unreadable', async () => {
    const { forge, service } = setup()
    forge.issues.set('o/app', [blocked(1, 'Blocked by o/lib#3')])
    forge.failures.set('o/lib', new ForgeError('rate-limited', 'GitHub rate limit reached'))
    await service.refresh('p')
    const view = service.view('p')
    expect(view.ready).toEqual([])
    expect(view.blocked.map((row) => row.key)).toEqual(['o/app#1'])
    expect(view.blocked[0]?.blockers[0]).toEqual({
      key: 'o/lib#3',
      url: 'https://github.com/o/lib/issues/3',
      state: 'open',
      unreadable: true
    })
  })

  it('stops trusting a list once a later fetch of it fails', async () => {
    const { forge, service } = setup()
    forge.issues.set('o/app', [blocked(1, 'Blocked by o/lib#3')])
    forge.issues.set('o/lib', [issue(3, '2026-12-01T00:00:00Z')])
    await service.refresh('p')
    expect(service.view('p').blocked).toHaveLength(1)

    // lib#3 closes, but the next fetch of lib fails, so the old list is stale.
    forge.issues.set('o/lib', [])
    forge.failures.set('o/lib', new ForgeError('network', 'offline'))
    await service.refresh('p')
    expect(service.view('p').blocked).toHaveLength(1)
    expect(service.view('p').blocked[0]?.blockers[0]?.unreadable).toBe(true)
  })

  it('looks up a blocker missing from a list that may be cut off', async () => {
    const { forge, service } = setup()
    forge.issues.set('o/app', [blocked(1, 'Blocked by o/lib#999')])
    forge.issues.set(
      'o/lib',
      Array.from({ length: 500 }, (_, i) => issue(i + 1, '2026-12-01T00:00:00Z'))
    )
    await service.refresh('p')
    expect(forge.calls).toContain('getIssueState o/lib')
    expect(service.view('p').blocked.map((row) => row.key)).toEqual(['o/app#1'])
  })
})

describe('IssueListService.detail, for the issue view (#85)', () => {
  const withBody = (number: number, body: string, labels: string[] = []): ForgeIssue => ({
    ...issue(number, '2026-12-01T00:00:00Z', labels),
    body
  })

  it('sends the issue with its description and group, and follows a refresh', async () => {
    const { forge, service } = setup()
    forge.issues.set('o/app', [withBody(1, 'First text')])
    await service.refresh('p')
    expect(service.detail('p', 'o/app#1')).toEqual({
      state: 'open',
      projectId: 'p',
      key: 'o/app#1',
      showRepo: true,
      row: service.view('p').ready[0],
      group: 'ready',
      body: 'First text'
    })

    forge.issues.set('o/app', [withBody(1, 'Second text')])
    await service.refresh('p')
    expect(service.detail('p', 'o/app#1')).toMatchObject({ state: 'open', body: 'Second text' })

    // Gone from a complete list: closed.
    forge.issues.set('o/app', [])
    await service.refresh('p')
    expect(service.detail('p', 'o/app#1')).toEqual({
      state: 'closed',
      projectId: 'p',
      key: 'o/app#1'
    })
  })

  it('gives the group before the label filter, so a selected issue stays shown', async () => {
    const forge = new FakeForge()
    const service = new IssueListService({
      forge,
      project: () => ({
        repos: [repo('app')],
        hiddenLabels: [],
        labelFilter: { only: [], hide: ['later'] }
      }),
      onChange: () => {}
    })
    forge.issues.set('o/app', [withBody(1, 'Text', ['later'])])
    await service.refresh('p')
    expect(service.view('p').ready).toEqual([])
    expect(service.detail('p', 'o/app#1')).toMatchObject({
      state: 'open',
      group: 'ready',
      showRepo: false,
      body: 'Text'
    })
  })

  it('sends a queued issue with the Queued group (#100)', async () => {
    const forge = new FakeForge()
    const service = new IssueListService({
      forge,
      project: () => ({ repos: [repo('app')], hiddenLabels: [] }),
      pairs: () => [pairOf(1, { status: 'queued', place: 1, queuedAt: 1 })],
      onChange: () => {}
    })
    forge.issues.set('o/app', [withBody(1, 'Text')])
    await service.refresh('p')
    expect(service.detail('p', 'o/app#1')).toMatchObject({
      state: 'open',
      group: 'queued',
      row: { key: 'o/app#1', pair: { status: 'queued', place: 1 } },
      body: 'Text'
    })
  })

  it('does not call an issue closed when it is hidden, unknown, or its list may be cut off', async () => {
    const { forge, service } = setup()
    expect(service.detail('p', 'o/app#1').state).toBe('not-listed')

    forge.issues.set('o/lib', [withBody(3, 'Hidden', ['needs:human'])])
    await service.refresh('p')
    expect(service.detail('p', 'o/lib#3').state).toBe('not-listed')
    expect(service.detail('p', 'other/repo#1').state).toBe('not-listed')

    forge.issues.set(
      'o/app',
      Array.from({ length: 500 }, (_, i) => issue(i + 1, '2026-12-01T00:00:00Z'))
    )
    await service.refresh('p')
    expect(service.detail('p', 'o/app#999').state).toBe('not-listed')
  })
})

describe('clarifyAction (#206)', () => {
  it('is none without a role at the before step on: the view has Talk about it', () => {
    expect(clarifyAction(false, null)).toBeNull()
    expect(clarifyAction(false, rowPair())).toBeNull()
  })

  it('can be used on an issue no team works on or is queued for', () => {
    expect(clarifyAction(true, null)).toEqual({ allowed: true })
    for (const status of ['done', 'failed', 'stopped'] as const) {
      expect(clarifyAction(true, rowPair({ status }))).toEqual({ allowed: true })
    }
  })

  it('cannot while a team works on the issue', () => {
    for (const status of ['starting', 'running'] as const) {
      expect(clarifyAction(true, rowPair({ status }))).toEqual({
        allowed: false,
        reason: 'A team is working on this issue.'
      })
    }
  })

  it('cannot while the issue is queued', () => {
    expect(clarifyAction(true, rowPair({ status: 'queued' }))).toEqual({
      allowed: false,
      reason: 'This issue is queued. Remove it from the queue first.'
    })
  })
})
