import { mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { tempFolder } from '../../../test/helpers/git'
import { PairStore, type PairRecord } from './record'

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
    startAnyway: issue === 3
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
    writeFileSync(path, JSON.stringify({ version: 1, next: 2, pairs: [old] }))
    const store = new PairStore(path)
    await store.load()
    expect(store.all()).toMatchObject([{ status: 'done', queuedAt: null, startAnyway: false }])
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
