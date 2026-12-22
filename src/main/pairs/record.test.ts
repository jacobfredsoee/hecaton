import { mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { tempFolder } from '../../../test/helpers/git'
import type { Repo } from '../../shared/projects'
import {
  agentStep,
  newTeamAgent,
  newTeamRecord,
  PairStore,
  toPairView,
  withOwnNames,
  type PairRecord
} from './record'

let dir: { path: string; cleanup(): void }
beforeEach(() => {
  dir = tempFolder('hecaton-records-')
  mkdirSync(join(dir.path, 'pairs'))
})
afterEach(() => dir.cleanup())

function queued(id: string, issue: number, queuedAt: number): PairRecord {
  return {
    id,
    issueKey: `o/app#${issue}`,
    issueNumber: issue,
    issueTitle: `Issue ${issue}`,
    issueUrl: `https://github.com/o/app/issues/${issue}`,
    repo: { owner: 'o', name: 'app', path: '/code/app', defaultBranch: 'main' },
    assignment: { roles: [], checkout: 'worktree' },
    slot: null,
    branch: null,
    agents: [],
    autoMerge: false,
    status: 'queued',
    error: null,
    attention: null,
    mergedHead: null,
    createdAt: queuedAt,
    endedAt: null,
    queuedAt,
    startAnyway: issue === 3,
    waitsFor: null,
    autoQueued: false
  }
}

describe('PairStore', () => {
  it('keeps queued pairs across a reload, in the same order (#100)', async () => {
    const path = join(dir.path, 'pairs', 'app.json')
    const store = new PairStore(path)
    await store.load()
    for (const [issue, at] of [
      [2, 100],
      [3, 200],
      [4, 300]
    ] as const) {
      await store.put(queued(store.nextId(), issue, at))
    }
    await store.remove('pair-1')

    const reloaded = new PairStore(path)
    await reloaded.load()
    expect(
      reloaded.all().map(({ id, status, queuedAt, startAnyway }) => ({
        id,
        status,
        queuedAt,
        startAnyway
      }))
    ).toEqual([
      { id: 'pair-2', status: 'queued', queuedAt: 200, startAnyway: true },
      { id: 'pair-3', status: 'queued', queuedAt: 300, startAnyway: false }
    ])
    expect(reloaded.nextId()).toBe('pair-4')
  })

  it('keeps a hand-off waiting on a busy session across a reload, with its agent (#517)', async () => {
    const path = join(dir.path, 'pairs', 'app.json')
    const store = new PairStore(path)
    await store.load()
    const attention = {
      kind: 'session-busy' as const,
      message: 'A hand-off to the reviewer has waited 10 minutes.',
      agent: 'reviewer-1'
    }
    await store.put({ ...queued(store.nextId(), 2, 100), status: 'running', attention })

    const reloaded = new PairStore(path)
    await reloaded.load()
    expect(reloaded.all()[0]?.attention).toEqual(attention)
  })

  it('reads records written before the queue as never queued', async () => {
    const path = join(dir.path, 'pairs', 'old.json')
    const old: Partial<PairRecord> = { ...queued('pair-1', 2, 1), status: 'done' }
    delete old.queuedAt
    delete old.startAnyway
    delete old.waitsFor
    writeFileSync(path, JSON.stringify({ version: 1, next: 2, pairs: [old] }))
    const store = new PairStore(path)
    await store.load()
    expect(store.all()).toMatchObject([
      { status: 'done', queuedAt: null, startAnyway: false, waitsFor: null }
    ])
  })

  it('reads a file written before auto queue with no team of its and no issue taken out (#430)', async () => {
    const path = join(dir.path, 'pairs', 'old.json')
    const old: Partial<PairRecord> = queued('pair-1', 2, 1)
    delete old.autoQueued
    writeFileSync(path, JSON.stringify({ version: 1, next: 2, pairs: [old] }))
    const store = new PairStore(path)
    await store.load()
    expect(store.all()).toMatchObject([{ autoQueued: false }])
    expect(store.takenOut()).toEqual([])
  })

  it('keeps the issues taken out of auto queue across a reload, each once, until brought back (#430)', async () => {
    const path = join(dir.path, 'pairs', 'app.json')
    const store = new PairStore(path)
    await store.load()
    await store.setTakenOut(['o/app#2', 'o/app#3'], true)
    await store.setTakenOut(['o/app#2'], true)
    await store.setTakenOut(['o/app#3', 'o/app#9'], false)

    const reloaded = new PairStore(path)
    await reloaded.load()
    expect(reloaded.takenOut()).toEqual(['o/app#2'])
  })

  it('keeps a pair waiting for its blockers across a reload, still waiting (#117)', async () => {
    const path = join(dir.path, 'pairs', 'app.json')
    const store = new PairStore(path)
    await store.load()
    await store.put({ ...queued(store.nextId(), 4, 100), waitsFor: ['o/app#2', 'x/lib#7'] })
    await store.put(queued(store.nextId(), 5, 200))

    const reloaded = new PairStore(path)
    await reloaded.load()
    expect(reloaded.all().map(({ id, status, waitsFor }) => ({ id, status, waitsFor }))).toEqual([
      { id: 'pair-1', status: 'queued', waitsFor: ['o/app#2', 'x/lib#7'] },
      { id: 'pair-2', status: 'queued', waitsFor: null }
    ])
    const [waiting] = reloaded.all()
    expect(waiting && toPairView(waiting)).toMatchObject({
      place: null,
      waitsFor: ['o/app#2', 'x/lib#7']
    })
  })

  it('sets an unreadable file aside and says so, rather than replacing it', async () => {
    const path = join(dir.path, 'pairs', 'app.json')
    writeFileSync(path, JSON.stringify({ version: 1, next: 'x', pairs: 'nope' }))
    const reports: string[] = []
    const store = new PairStore(path, (message) => reports.push(message))
    await store.load()
    expect(store.all()).toEqual([])
    expect(reports).toEqual([
      expect.stringMatching(/^app\.json could not be read\. It was moved to /)
    ])
    const [aside] = readdirSync(join(dir.path, 'pairs')).filter((name) => name.includes('.broken-'))
    expect(readFileSync(join(dir.path, 'pairs', aside ?? ''), 'utf8')).toContain('"nope"')
  })

  it('starts empty, with nothing to report, when there is no file yet', async () => {
    const reports: string[] = []
    const store = new PairStore(join(dir.path, 'pairs', 'new.json'), (message) =>
      reports.push(message)
    )
    await store.load()
    expect(store.all()).toEqual([])
    expect(reports).toEqual([])
  })
})

describe('newTeamRecord', () => {
  it('gives a new team its issue, its repo and the empty fields of a team that has not run (#251)', () => {
    const repo: Repo = {
      path: '/code/app',
      folder: 'app',
      owner: 'o',
      name: 'app',
      defaultBranch: 'trunk'
    }
    const issue = {
      key: 'o/app#7',
      number: 7,
      title: 'Add a thing',
      url: 'https://github.com/o/app/issues/7'
    }
    expect(newTeamRecord({ id: 'pair-3', issue, repo, createdAt: 500 })).toEqual({
      id: 'pair-3',
      issueKey: 'o/app#7',
      issueNumber: 7,
      issueTitle: 'Add a thing',
      issueUrl: 'https://github.com/o/app/issues/7',
      repo: { owner: 'o', name: 'app', path: '/code/app', defaultBranch: 'trunk' },
      slot: null,
      branch: null,
      error: null,
      attention: null,
      mergedHead: null,
      createdAt: 500,
      endedAt: null
    })
  })
})

describe('newTeamAgent (#254)', () => {
  const role = { role: 'reviewer', model: 'opus', effort: 'high' } as const

  it('is the first agent of its role, with the model and effort it is given', () => {
    const agent = newTeamAgent({
      projectId: 'memini',
      repoName: 'memini',
      repos: ['memini'],
      issueNumber: 12,
      role
    })
    expect(agent).toMatchObject({
      id: 'reviewer-1',
      role: 'reviewer',
      model: 'opus',
      effort: 'high'
    })
  })

  it('names the session without a repo part when the project has one repo', () => {
    const agent = newTeamAgent({
      projectId: 'memini',
      repoName: 'memini',
      repos: ['memini'],
      issueNumber: 12,
      role
    })
    expect(agent.sessionName).toBe('hecaton-memini-12-reviewer')
  })

  it('names the session with the repo part when the project has several', () => {
    const agent = newTeamAgent({
      projectId: 'finansberegner',
      repoName: 'finansberegner-app',
      repos: ['finansberegner-backend', 'finansberegner-app'],
      issueNumber: 7,
      role: { role: 'worker', model: null, effort: null }
    })
    expect(agent).toMatchObject({
      id: 'worker-1',
      model: null,
      effort: null,
      sessionName: 'hecaton-finansberegner-app-7-worker'
    })
  })

  it('has no session yet, and a fresh token of 32 hex characters', () => {
    const make = () =>
      newTeamAgent({
        projectId: 'memini',
        repoName: 'memini',
        repos: ['memini'],
        issueNumber: 12,
        role
      })
    const agent = make()
    expect(agent).toMatchObject({ sessionId: null, startedAt: null })
    expect(agent.token).toMatch(/^[0-9a-f]{32}$/)
    expect(make().token).not.toBe(agent.token)
  })

  it('has a fresh key for the file it names itself in, apart from its token, and no name yet (#532)', () => {
    const make = () =>
      newTeamAgent({
        projectId: 'memini',
        repoName: 'memini',
        repos: ['memini'],
        issueNumber: 12,
        role
      })
    const agent = make()
    expect(agent.nameKey).toMatch(/^[0-9a-f]{32}$/)
    expect(agent.nameKey).not.toBe(agent.token)
    expect(make().nameKey).not.toBe(agent.nameKey)
    expect(agent).not.toHaveProperty('ownName')
  })
})

describe('withOwnNames (#532)', () => {
  const KEY = '0123456789abcdef0123456789abcdef'
  const team = (agents: PairRecord['agents']): PairRecord => ({
    ...queued('pair-1', 1, 1),
    status: 'running',
    agents
  })
  const worker = {
    ...newTeamAgent({
      projectId: 'app',
      repoName: 'app',
      repos: ['app'],
      issueNumber: 1,
      role: { role: 'worker', model: null, effort: null }
    }),
    nameKey: KEY
  }

  it('keeps the name an agent gave itself by the rules for a chat: one line, trimmed, at most 60 characters', () => {
    const named = withOwnNames(
      team([worker]),
      new Map([[KEY, `  Retry\nbackoff ${'x'.repeat(60)}`]])
    )
    expect(named?.agents[0]?.ownName).toBe(`Retry backoff ${'x'.repeat(46)}`)
  })

  it('is null when no name changed: the same one, an empty one, another key, or an agent with no key', () => {
    const named = { ...worker, ownName: 'Retry backoff tests' }
    expect(withOwnNames(team([named]), new Map([[KEY, 'Retry backoff tests']]))).toBeNull()
    expect(withOwnNames(team([named]), new Map([[KEY, '   ']]))).toBeNull()
    expect(withOwnNames(team([worker]), new Map([['f'.repeat(32), 'Other']]))).toBeNull()
    // An agent of a team started before has no key.
    const before = { ...worker, nameKey: undefined }
    expect(withOwnNames(team([before]), new Map([[KEY, 'Other']]))).toBeNull()
  })

  it('shows the name in the view of the team, and leaves it out until there is one', () => {
    const named = withOwnNames(team([worker]), new Map([[KEY, 'Retry backoff tests']]))
    expect(toPairView(named ?? team([])).agents[0]?.ownName).toBe('Retry backoff tests')
    expect(toPairView(team([worker])).agents[0]).not.toHaveProperty('ownName')
  })
})

describe('agentStep (#330)', () => {
  const roleStep = (role: string) => (role === 'librarian' ? 'after' : null)

  it("is the agent's role's step, read the way the caller reads one", () => {
    expect(agentStep({ role: 'librarian' }, roleStep)).toBe('after')
    expect(agentStep({ role: 'gone' }, roleStep)).toBeNull()
  })

  it('is no step for an agent started for a question (#220), whatever its role', () => {
    expect(
      agentStep({ role: 'librarian', question: '001-taskmaster-1-to-librarian-q1.md' }, roleStep)
    ).toBeNull()
  })
})
