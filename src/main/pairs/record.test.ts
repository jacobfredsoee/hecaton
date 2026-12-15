import { mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { tempFolder } from '../../../test/helpers/git'
import type { Repo } from '../../shared/projects'
import { newTeamRecord, PairStore, toPairView, type PairRecord } from './record'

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
    waitsFor: null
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
