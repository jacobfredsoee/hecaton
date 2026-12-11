import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { FakeSessionRunner } from '../../../test/helpers/fake-runner'
import { createRepoWithOrigin, git, tempFolder } from '../../../test/helpers/git'
import type { ProjectSettings, Repo } from '../../shared/projects'
import { SlotManager } from '../checkouts/slots'
import { WorkspaceNotTrustedError } from '../sessions/runner'
import { appPaths } from '../platform/paths'
import { loadRoles, type LoadedRole } from '../roles/loader'
import { PairService, type PairIssue } from './service'

const ROLES = resolve(__dirname, '..', '..', '..', 'resources', 'roles')
const SCRIPT = '/code/hecaton/out/cli/report.cjs'

let base: { path: string; cleanup(): void }
let repo: Repo
let runner: FakeSessionRunner
let roles: LoadedRole[]
let settings: ProjectSettings
let service: PairService
let slots: SlotManager
let changes: string[]

function issue(number: number, facts: Partial<PairIssue['facts']> = {}): PairIssue {
  return {
    key: `o/app#${number}`,
    number,
    title: `Issue number ${number}`,
    url: `https://github.com/o/app/issues/${number}`,
    repo: 'o/app',
    facts: { openBlockers: [], hasOpenPullRequest: false, ...facts }
  }
}

const issues = new Map([1, 2, 3].map((n) => [`o/app#${n}`, issue(n)]))

beforeEach(async () => {
  base = tempFolder('hecaton-pairs-')
  const origin = createRepoWithOrigin(base.path)
  repo = { path: origin.work, folder: 'work', owner: 'o', name: 'app', defaultBranch: 'main' }
  runner = new FakeSessionRunner()
  roles = (await loadRoles(ROLES, '/nonexistent')).roles
  settings = {
    pairsAtOnce: 1,
    autoMerge: false,
    mergeMethod: 'squash',
    firstPairUsesMainCheckout: false,
    hiddenLabels: [],
    maxRounds: 3
  }
  const paths = appPaths(join(base.path, 'data'))
  slots = new SlotManager({ file: paths.slotsFile('p') })
  changes = []
  service = new PairService({
    paths,
    runner,
    slots: () => slots,
    roles: () => roles,
    project: () => ({ baseFolder: origin.work, repos: [repo], settings }),
    issues: () => issues,
    reportRuntime: { kind: 'node', script: SCRIPT },
    onChange: (projectId) => changes.push(projectId)
  })
})
afterEach(() => base.cleanup())

describe('PairService.start', () => {
  it('prepares a checkout, records the pair, writes the started event and starts the worker', async () => {
    const result = await service.start('p', 'o/app#3')
    expect(result).toEqual({ started: true, pairId: 'pair-1' })

    const [record] = await service.records('p')
    expect(record).toMatchObject({
      id: 'pair-1',
      issueKey: 'o/app#3',
      status: 'running',
      branch: 'hecaton/3-issue-number-3',
      slot: { id: 'hecaton-1', kind: 'worktree' },
      assignment: { roles: [{ role: 'worker' }, { role: 'reviewer' }], checkout: 'worktree' },
      autoMerge: false
    })
    expect(record?.agents.map(({ id, role, sessionName }) => ({ id, role, sessionName }))).toEqual([
      { id: 'worker-1', role: 'worker', sessionName: 'hecaton-p-app-3-worker' },
      { id: 'reviewer-1', role: 'reviewer', sessionName: 'hecaton-p-app-3-reviewer' }
    ])
    // Fresh tokens for every agent; the reviewer starts later, on a pull request.
    expect(record?.agents.every((agent) => /^[0-9a-f]{32}$/.test(agent.token))).toBe(true)
    expect(record?.agents[1]?.sessionId).toBeNull()
    expect(git(record?.slot?.path ?? '', 'rev-parse', '--abbrev-ref', 'HEAD')).toBe(
      'hecaton/3-issue-number-3'
    )

    const log = join(base.path, 'data', 'events', 'p', 'pair-1.jsonl')
    expect(JSON.parse(readFileSync(log, 'utf8'))).toMatchObject({
      by: 'app',
      type: 'started',
      issue: 'o/app#3'
    })

    const started = runner.started[0]
    expect(started).toMatchObject({
      name: 'hecaton-p-app-3-worker',
      cwd: repo.path,
      kickoff: 'Start on issue o/app#3. Your brief has the steps.',
      allowedTools: [`Bash(node ${SCRIPT} *)`]
    })
    const brief = readFileSync(started?.briefFile ?? '', 'utf8')
    expect(brief).toContain(`node ${SCRIPT} --log`)
    expect(brief).toContain(`--agent worker-1 --role worker --token ${record?.agents[0]?.token}`)
    expect(brief).toContain(`\`${record?.slot?.path}\``)
    expect(changes.length).toBeGreaterThan(0)
  })

  it('refuses a second pair at the cap, with the reason', async () => {
    await service.start('p', 'o/app#1')
    expect(await service.start('p', 'o/app#2')).toEqual({
      started: false,
      reason: 'All 1 pair is busy. Stop one, or raise "Pairs at once" in Settings.'
    })
    expect(runner.started).toHaveLength(1)
  })

  it('refuses the main checkout with uncommitted changes, and leaves nothing half-made', async () => {
    settings.firstPairUsesMainCheckout = true
    writeFileSync(join(repo.path, 'README.md'), 'my unsaved work')
    const result = await service.start('p', 'o/app#3')
    expect(result).toMatchObject({
      started: false,
      reason: expect.stringContaining('has uncommitted changes')
    })
    expect(await service.records('p')).toMatchObject([
      { status: 'failed', error: expect.stringContaining('README.md') }
    ])
    expect(await slots.slots(repo)).toMatchObject([{ kind: 'main', heldBy: null }])
    expect(readFileSync(join(repo.path, 'README.md'), 'utf8')).toBe('my unsaved work')
    expect(git(repo.path, 'rev-parse', '--abbrev-ref', 'HEAD')).toBe('main')
    expect(runner.started).toEqual([])
  })

  it('marks the pair failed and frees the slot when the worker cannot start', async () => {
    runner.untrusted.add(repo.path)
    const result = await service.start('p', 'o/app#3')
    expect(result).toEqual({
      started: false,
      reason: new WorkspaceNotTrustedError(repo.path).message
    })
    expect(await service.records('p')).toMatchObject([{ status: 'failed' }])
    expect(await slots.slots(repo)).toMatchObject([{ heldBy: null }])
    // A failed pair does not count toward the cap, and a new start replaces it.
    runner.untrusted.clear()
    expect(await service.start('p', 'o/app#3')).toMatchObject({ started: true })
    expect((await service.records('p')).map((pair) => pair.status)).toEqual(['running'])
  })

  it('starts a blocked issue only with Start anyway', async () => {
    issues.set('o/app#3', issue(3, { openBlockers: ['o/app#9'] }))
    try {
      expect(await service.start('p', 'o/app#3')).toEqual({
        started: false,
        reason: 'o/app#3 is blocked by o/app#9. Use Start anyway to start it.'
      })
      expect(await service.start('p', 'o/app#3', true)).toMatchObject({ started: true })
    } finally {
      issues.set('o/app#3', issue(3))
    }
  })
})

describe('PairService.stop', () => {
  it('stops the sessions, frees the slot, leaves the branch and writes the stopped event', async () => {
    await service.start('p', 'o/app#3')
    const [record] = await service.records('p')
    writeFileSync(join(record?.slot?.path ?? '', 'work.txt'), 'not committed yet')

    expect(await service.stop('p', 'pair-1')).toEqual({ stopped: true })
    expect(runner.sessions[0]?.status).toBeNull()
    expect(await service.records('p')).toMatchObject([{ status: 'stopped' }])
    expect(await slots.slots(repo)).toMatchObject([{ heldBy: null }])
    // The branch and the checkout's files are left as they are.
    expect(git(repo.path, 'branch', '--list', 'hecaton/*')).toContain('hecaton/3-issue-number-3')
    expect(existsSync(join(record?.slot?.path ?? '', 'work.txt'))).toBe(true)
    const lines = readFileSync(join(base.path, 'data', 'events', 'p', 'pair-1.jsonl'), 'utf8')
      .trim()
      .split('\n')
    expect(JSON.parse(lines.at(-1) ?? '{}')).toMatchObject({ by: 'app', type: 'stopped' })

    // Its place is free again.
    expect(await service.start('p', 'o/app#1')).toMatchObject({ started: true })
  })

  it('refuses to stop a pair that is not running', async () => {
    expect(await service.stop('p', 'pair-9')).toEqual({
      stopped: false,
      reason: 'This pair is not running.'
    })
  })

  it('starts an issue again after a stop, in whichever worktree is free', async () => {
    settings.pairsAtOnce = 2
    await service.start('p', 'o/app#1')
    await service.start('p', 'o/app#3')
    const pairs = await service.records('p')
    expect(pairs.map((pair) => pair.slot?.id)).toEqual(['hecaton-1', 'hecaton-2'])

    await service.stop('p', 'pair-1')
    await service.stop('p', 'pair-2')
    // hecaton-1 is the first free worktree; #3's branch was checked out in hecaton-2.
    expect(await service.start('p', 'o/app#3')).toMatchObject({ started: true })
    expect((await service.records('p')).find((pair) => pair.issueKey === 'o/app#3')).toMatchObject({
      status: 'running',
      slot: { id: 'hecaton-1' }
    })
  })

  it('refuses to start an issue again over a kept branch with work not pushed', async () => {
    await service.start('p', 'o/app#3')
    const [record] = await service.records('p')
    const checkout = record?.slot?.path ?? ''
    writeFileSync(join(checkout, 'feature.txt'), 'work')
    git(checkout, 'add', 'feature.txt')
    git(checkout, 'commit', '--quiet', '-m', 'Work not pushed')
    await service.stop('p', 'pair-1')

    expect(await service.start('p', 'o/app#3')).toMatchObject({
      started: false,
      reason: expect.stringContaining('has 1 commit that is not on origin')
    })
    expect(git(repo.path, 'log', '--format=%s', '-1', 'hecaton/3-issue-number-3')).toBe(
      'Work not pushed'
    )
  })
})
