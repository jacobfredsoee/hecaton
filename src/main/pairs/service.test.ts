// Each test runs many git commands, so it takes the longer timeout of the git
// tag, which says why in vitest.config.mts (#177).
// @module-tag git

import {
  appendFileSync,
  existsSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  readlinkSync,
  statSync,
  writeFileSync
} from 'node:fs'
import { join, resolve, sep } from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { FakeForge } from '../../../test/helpers/fake-forge'
import { ForgeError } from '../forge/forge'
import { fakePtySpawner } from '../../../test/helpers/fake-pty'
import { FakeSessionRunner } from '../../../test/helpers/fake-runner'
import { createRepoWithOrigin, git, tempFolder } from '../../../test/helpers/git'
import { expectMode } from '../../../test/helpers/modes'
import { ALL_GATES_ON, type ProjectSettings, type Repo } from '../../shared/projects'
import { SlotManager } from '../checkouts/slots'
import type { TrialMerge } from '../checkouts/trial-merge'
import { WorkspaceNotTrustedError } from '../sessions/runner'
import { chatNameCommandLine, folderReadRule, guardCommandLine, quote } from '../events/command'
import { parseEventLog, type TeamEvent } from '../events/log'
import { appPaths, type AppPaths } from '../platform/paths'
import { loadRoles, type LoadedRole } from '../roles/loader'
import { variantRole } from '../roles/project-roles'
import { skillsParagraph, wikiParagraph } from '../roles/render'
import { repoSkillsPluginDir } from '../roles/skills'
import { AgentService } from '../sessions/agents'
import { namingPart } from '../sessions/chat-names'
import { TerminalManager } from '../sessions/terminals'
import { clockTime, NO_CHECKS_WAIT_MS } from './gates'
import { MERGED_ISSUE_CLOSES_WITHIN_MS } from './decide'
import { PairStore } from './record'
import { PairService, type PairIssue, type PairServiceOptions } from './service'

const ROLES = resolve(__dirname, '..', '..', '..', 'resources', 'roles')
const SKILLS = resolve(__dirname, '..', '..', '..', 'resources', 'skills')
const SCRIPT = '/code/hecaton/out/cli/report.cjs'

/**
 * The role switches of a project whose team is the worker and the reviewer,
 * as a new project's was before #326. A test switches on the roles it tests.
 */
const WORKER_AND_REVIEWER: Readonly<Record<string, boolean>> = {
  taskmaster: false,
  planner: false,
  librarian: false
}

let base: { path: string; cleanup(): void }
let repo: Repo
let runner: FakeSessionRunner
let roles: LoadedRole[]
let settings: ProjectSettings
let service: PairService
let slots: SlotManager
let changes: string[]
let serviceOptions: PairServiceOptions
/** The events the service sees, as the follower would have read them. */
let eventCache: Map<string, TeamEvent[]>
/** Sessions resumed by attaching to them. */
let resumed: string[]
let forge: FakeForge
let paths: AppPaths
/** The rule that lets a team's agent read its team's message files with no prompt (#209). */
const reads = (): string => folderReadRule(paths.messagesDir('p', 'pair-1'))
/** The rule that lets a team's agent name itself with no prompt (#532). */
const names = (): string => 'Bash(node /code/hecaton/out/cli/chat-name.cjs *)'
let clock: number
/** What was typed into which session, and what the fake typer answers. */
let typed: { sessionId: string; line: string }[]
/** The trial merges asked for (#218), and what the fake one finds. */
let trialMerges: { repoPath: string; defaultBranch: string; head: string }[]
let trialMergeFinds: TrialMerge

/** The pair's log, read as the app's follower would, with the record's tokens. */
async function events(pairId: string): Promise<TeamEvent[]> {
  const record = (await service.records('p')).find((pair) => pair.id === pairId)
  let text: string
  try {
    text = readFileSync(paths.eventLog('p', pairId), 'utf8')
  } catch {
    return []
  }
  const agents = Object.fromEntries(
    (record?.agents ?? []).map((agent) => [
      agent.id,
      {
        role: agent.role,
        token: agent.token,
        // As the follower reads it: a librarian started for a question is at no step (#220).
        step:
          agent.question === undefined
            ? (roles.find((candidate) => candidate.name === agent.role)?.step ?? null)
            : null
      }
    ])
  )
  return parseEventLog(text, agents).events
}

function issue(number: number, facts: Partial<PairIssue['facts']> = {}): PairIssue {
  return {
    key: `o/app#${number}`,
    number,
    title: `Issue number ${number}`,
    url: `https://github.com/o/app/issues/${number}`,
    repo: 'o/app',
    facts: { openBlockers: [], hasOpenPullRequest: false, ...facts },
    blockers: []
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
    keepInCheckout: true,
    hiddenLabels: [],
    maxRounds: 3,
    roleModels: {},
    roleEfforts: {},
    leadChoosesModels: false,
    rolesOn: { ...WORKER_AND_REVIEWER },
    roleSkills: {},
    gates: { ...ALL_GATES_ON },
    wikiFolder: 'docs/wiki',
    autoQueue: false,
    autoQueueLeaveAlone: ['idea', 'needs:human'],
    rolePacks: []
  }
  paths = appPaths(join(base.path, 'data'))
  forge = new FakeForge()
  clock = Date.UTC(2026, 11, 11, 18, 0, 0)
  typed = []
  trialMerges = []
  trialMergeFinds = { files: [] }
  eventCache = new Map<string, TeamEvent[]>()
  slots = new SlotManager({ file: paths.slotsFile('p') })
  changes = []
  serviceOptions = {
    paths,
    runner,
    slots: () => slots,
    trialMerge: async (repoPath, defaultBranch, head) => {
      trialMerges.push({ repoPath, defaultBranch, head })
      return trialMergeFinds
    },
    roles: () => roles,
    project: () => ({ baseFolder: origin.work, repos: [repo], settings }),
    issues: () => issues,
    reportRuntime: { kind: 'node', script: SCRIPT },
    skillsDir: SKILLS,
    onChange: (projectId) => changes.push(projectId),
    now: () => clock,
    forge,
    events: (_projectId, pairId) => eventCache.get(pairId) ?? [],
    sessions: () => runner.sessions,
    typer: {
      typeWhenIdle: async (sessionId, line) => {
        const session = runner.sessions.find((candidate) => candidate.id === sessionId)
        if (!session || session.status === null) return 'gone'
        if (session.status !== 'idle') return 'not-idle'
        typed.push({ sessionId, line })
        runner.update(sessionId, { status: 'busy' })
        return 'typed'
      }
    },
    resume: async (_projectId, sessionId) => {
      resumed.push(sessionId)
      runner.update(sessionId, { status: 'idle', state: 'done' })
    }
  }
  resumed = []
  service = followed(new PairService(serviceOptions), eventCache)
})

/** Before each run, reads the logs as the app's follower would. */
function followed(target: PairService, cache: Map<string, TeamEvent[]>): PairService {
  const reconcile = target.reconcile.bind(target)
  target.reconcile = async (projectId: string) => {
    for (const record of await target.records(projectId)) {
      cache.set(record.id, await events(record.id))
    }
    return reconcile(projectId)
  }
  return target
}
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
      { id: 'worker-1', role: 'worker', sessionName: 'hecaton-p-3-worker' },
      { id: 'reviewer-1', role: 'reviewer', sessionName: 'hecaton-p-3-reviewer' }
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
      name: 'hecaton-p-3-worker',
      cwd: repo.path,
      kickoff: 'Start on issue o/app#3. Your brief has the steps.',
      allowedTools: [`Bash(node ${SCRIPT} *)`, reads(), names()],
      // With the skills that ship with the app (#202).
      skillsDir: SKILLS
    })
    const brief = readFileSync(started?.briefFile ?? '', 'utf8')
    expect(brief).toContain(`node ${SCRIPT} --log`)
    expect(brief).toContain(`--agent worker-1 --role worker --token ${record?.agents[0]?.token}`)
    expect(brief).toContain(`\`${record?.slot?.path}\``)
    expect(changes.length).toBeGreaterThan(0)
  })

  it("names the sessions with the repo, less the project's name, when the project has several (#140)", async () => {
    // The project "p" has the repos "p-app" and "web": a pair on p-app is named "app".
    const own = { ...repo, name: 'p-app' }
    const several = followed(
      new PairService({
        ...serviceOptions,
        project: () => ({
          baseFolder: repo.path,
          repos: [own, { ...repo, name: 'web', folder: 'web', path: join(base.path, 'web') }],
          settings
        }),
        issues: () => new Map([['o/p-app#3', { ...issue(3), key: 'o/p-app#3', repo: 'o/p-app' }]])
      }),
      eventCache
    )
    expect(await several.start('p', 'o/p-app#3')).toEqual({ started: true, pairId: 'pair-1' })
    expect((await several.records('p'))[0]?.agents.map((agent) => agent.sessionName)).toEqual([
      'hecaton-p-app-3-worker',
      'hecaton-p-app-3-reviewer'
    ])
    expect(runner.started.map((start) => start.name)).toEqual(['hecaton-p-app-3-worker'])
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
    // With no agents' service to ask to trust the folder, the runner's reason (#618).
    expect(result).toEqual({
      started: false,
      reason: new WorkspaceNotTrustedError(repo.path).message,
      pairId: 'pair-1'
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

describe('PairService: a base folder Claude Code does not trust (#618)', () => {
  let pty: ReturnType<typeof fakePtySpawner>
  let agents: AgentService

  /** What the team that met the prompt says while the trust terminal is open. */
  const asking = (): string =>
    `Claude Code does not trust ${repo.path} yet. Choose Yes in the terminal, then press Start team.`
  /** What a start tried again once the trust terminal ended says, with the issue's button. */
  const stillNot = (button: string): string =>
    `Claude Code still does not trust ${repo.path}. Press ${button} on the issue, to be asked again.`
  const statuses = async (): Promise<string[]> =>
    (await service.records('p')).map((pair) => pair.status)

  beforeEach(() => {
    // The agents' service keeps the trust terminal, as in the app.
    pty = fakePtySpawner()
    const holder: { agents?: AgentService } = {}
    const terminals = new TerminalManager(pty.spawn, {
      data: () => {},
      exit: (id) => holder.agents?.terminalExited(id)
    })
    agents = new AgentService({
      runner,
      terminals,
      project: (id) => (id === 'p' ? { id, baseFolder: repo.path } : null),
      onChange: () => {},
      checkEnvironment: async () => []
    })
    holder.agents = agents
    service = followed(new PairService({ ...serviceOptions, trust: agents }), eventCache)
    runner.untrusted.add(repo.path)
  })

  it('asks to trust the folder on Start, and starts the team with the same request once you accept', async () => {
    expect(await service.start('p', 'o/app#3')).toEqual({
      started: false,
      reason: asking(),
      pairId: 'pair-1'
    })
    // The team that could not start stays failed and frees its slot, as before.
    expect(await service.records('p')).toMatchObject([
      { id: 'pair-1', status: 'failed', error: asking() }
    ])
    expect(await slots.slots(repo)).toMatchObject([{ heldBy: null }])
    // The interactive claude that asks opens in the folder, with the team waiting for it.
    expect(pty.started).toHaveLength(1)
    expect(pty.started[0]?.options).toMatchObject({ command: 'claude', args: [], cwd: repo.path })
    expect(agents.view('p').trust).toEqual({
      folder: repo.path,
      terminalId: expect.any(String),
      talk: null,
      role: null,
      team: 'o/app#3'
    })

    const [failed] = await service.records('p')

    // You accept the trust prompt and the interactive claude ends: no second
    // Start. The new team replaces the failed one, as any new start does.
    runner.untrusted.clear()
    pty.started[0]?.exit({ exitCode: 0, signal: null })
    await vi.waitFor(async () => expect(await statuses()).toEqual(['running']))
    const [started] = await service.records('p')
    expect(started).toMatchObject({ id: 'pair-2', issueKey: 'o/app#3', autoQueued: false })
    // The same choices: its roles, their models and the checkout.
    expect(started?.assignment).toEqual(failed?.assignment)
    expect(runner.started.map((options) => options.name)).toEqual(['hecaton-p-3-worker'])
    expect(agents.view('p').trust).toBeNull()
    expect(pty.started).toHaveLength(1)
  })

  it("starts the team from the trust box's button, and closes the trust terminal", async () => {
    await service.start('p', 'o/app#3')

    // Start team before trusting: the prompt stays, nothing new opens, and both
    // the agents pane and the issue say what to do.
    expect(await agents.startWaiting('p')).toEqual({ sessionId: null, trustTerminalId: null })
    expect(agents.view('p').error).toBe(asking())
    expect(await service.records('p')).toMatchObject([
      { id: 'pair-2', status: 'failed', error: asking() }
    ])
    expect(pty.started).toHaveLength(1)
    expect(agents.view('p').trust).toMatchObject({ team: 'o/app#3' })

    // You choose Yes; the interactive claude goes on running. Start team again.
    runner.untrusted.clear()
    const result = await agents.startWaiting('p')
    const [started] = await service.records('p')
    expect(started).toMatchObject({ id: 'pair-3', status: 'running' })
    expect(result).toEqual({ sessionId: started?.agents[0]?.sessionId, trustTerminalId: null })
    expect(pty.started[0]?.killed).toBe(true)
    expect(agents.view('p').trust).toBeNull()
    expect(agents.view('p').error).toBeNull()
    expect(runner.started).toHaveLength(1)
  })

  it('says what to do in the app when the trust terminal ends without trusting', async () => {
    await service.start('p', 'o/app#3')

    // No is the default answer: the interactive claude ends, still untrusted.
    pty.started[0]?.exit({ exitCode: 1, signal: null })
    await vi.waitFor(async () =>
      expect(await service.records('p')).toMatchObject([
        { id: 'pair-2', status: 'failed', error: stillNot('Start') }
      ])
    )
    expect(agents.view('p').error).toBe(stillNot('Start'))
    expect(agents.view('p').trust).toBeNull()
    expect(pty.started).toHaveLength(1)
    expect(runner.started).toEqual([])
    expect(await slots.slots(repo)).toMatchObject([{ heldBy: null }])
  })

  it('asks for Clarify too, says to press Clarify again, and starts the planner alone once you accept', async () => {
    settings.rolesOn = { ...WORKER_AND_REVIEWER, planner: true }
    expect(await service.clarify('p', 'o/app#3')).toEqual({
      started: false,
      reason: asking(),
      pairId: 'pair-1'
    })
    expect(agents.view('p').trust).toMatchObject({ team: 'o/app#3' })
    pty.started[0]?.exit({ exitCode: 1, signal: null })
    await vi.waitFor(async () =>
      expect(await service.records('p')).toMatchObject([
        { id: 'pair-2', status: 'failed', error: stillNot('Clarify') }
      ])
    )

    // Clarify again asks again, and this time you accept.
    expect(await service.clarify('p', 'o/app#3')).toMatchObject({ started: false })
    expect(pty.started).toHaveLength(2)
    runner.untrusted.clear()
    pty.started[1]?.exit({ exitCode: 0, signal: null })
    await vi.waitFor(async () => expect(await statuses()).toEqual(['running']))
    expect(await service.records('p')).toMatchObject([
      {
        id: 'pair-4',
        issueKey: 'o/app#3',
        assignment: { roles: [{ role: 'planner' }], checkout: 'none' }
      }
    ])
    expect(runner.started.map((options) => options.name)).toEqual(['hecaton-p-3-planner'])
  })

  it('asks for a start from the queue too, and starts the team once you accept', async () => {
    runner.untrusted.clear()
    await service.start('p', 'o/app#1')
    expect(await service.start('p', 'o/app#2')).toMatchObject({ queued: true })
    runner.untrusted.add(repo.path)
    expect(await service.stop('p', 'pair-1')).toEqual({ stopped: true })
    await service.reconcile('p')

    expect((await service.records('p'))[1]).toMatchObject({
      id: 'pair-2',
      status: 'failed',
      error: asking()
    })
    expect(agents.view('p').trust).toMatchObject({ folder: repo.path, team: 'o/app#2' })

    runner.untrusted.clear()
    pty.started[0]?.exit({ exitCode: 0, signal: null })
    // The new team replaces the one that left the queue.
    await vi.waitFor(async () => expect(await statuses()).toEqual(['stopped', 'running']))
    expect((await service.records('p'))[1]).toMatchObject({
      id: 'pair-3',
      issueKey: 'o/app#2',
      autoQueued: false,
      queuedAt: null
    })
    expect(runner.started.map((options) => options.name)).toEqual([
      'hecaton-p-1-worker',
      'hecaton-p-2-worker'
    ])
  })
})

describe('PairService: the queue (#100)', () => {
  it('queues a start at the cap, with no slot, branch or session until it starts', async () => {
    await service.start('p', 'o/app#1')
    clock += 1000
    expect(await service.start('p', 'o/app#2')).toEqual({
      started: false,
      queued: true,
      pairId: 'pair-2',
      place: 1
    })
    expect(runner.started).toHaveLength(1)
    const queued = (await service.records('p')).find((pair) => pair.id === 'pair-2')
    expect(queued).toMatchObject({
      issueKey: 'o/app#2',
      status: 'queued',
      slot: null,
      branch: null,
      agents: [],
      queuedAt: clock,
      startAnyway: false
    })
    expect(existsSync(paths.eventLog('p', 'pair-2'))).toBe(false)
    expect(service.view('p').pairs.map(({ id, status, place }) => ({ id, status, place }))).toEqual(
      [
        { id: 'pair-1', status: 'running', place: null },
        { id: 'pair-2', status: 'queued', place: 1 }
      ]
    )
    expect(await service.start('p', 'o/app#3')).toMatchObject({ queued: true, place: 2 })
  })

  it('refuses an issue that is already queued', async () => {
    await service.start('p', 'o/app#1')
    await service.start('p', 'o/app#2')
    expect(await service.start('p', 'o/app#2')).toEqual({
      started: false,
      reason: '#2 is already queued.'
    })
  })

  it('starts the queued pair, under its own id, as soon as the running one stops', async () => {
    await service.start('p', 'o/app#1')
    await service.start('p', 'o/app#2')
    clock += 5000
    expect(await service.stop('p', 'pair-1')).toEqual({ stopped: true })
    // The stop is answered first; the queued pair starts in the same run.
    await service.reconcile('p')

    const started = (await service.records('p')).find((pair) => pair.id === 'pair-2')
    expect(started).toMatchObject({
      status: 'running',
      branch: 'hecaton/2-issue-number-2',
      slot: { id: 'hecaton-1' },
      createdAt: clock,
      queuedAt: clock - 5000
    })
    expect(started?.agents.map((agent) => agent.id)).toEqual(['worker-1', 'reviewer-1'])
    expect(runner.started[1]).toMatchObject({
      name: 'hecaton-p-2-worker',
      kickoff: 'Start on issue o/app#2. Your brief has the steps.'
    })
    expect(service.view('p').pairs.find((pair) => pair.id === 'pair-2')?.place).toBeNull()
  })

  it('starts as many as now fit when "Teams at once" is raised, oldest first', async () => {
    await service.start('p', 'o/app#1')
    await service.start('p', 'o/app#2')
    await service.start('p', 'o/app#3')
    settings.pairsAtOnce = 2
    await service.reconcile('p')
    expect((await service.records('p')).map((pair) => [pair.id, pair.status])).toEqual([
      ['pair-1', 'running'],
      ['pair-2', 'running'],
      ['pair-3', 'queued']
    ])
    expect(service.view('p').pairs.find((pair) => pair.id === 'pair-3')?.place).toBe(1)
  })

  it('sends away a queued issue that gained an open pull request, and starts the next one', async () => {
    const list = new Map(issues)
    const local = followed(new PairService({ ...serviceOptions, issues: () => list }), eventCache)
    await local.start('p', 'o/app#1')
    await local.start('p', 'o/app#2')
    await local.start('p', 'o/app#3')
    list.set('o/app#2', issue(2, { hasOpenPullRequest: true }))
    await local.stop('p', 'pair-1')
    await local.reconcile('p')

    const records = await local.records('p')
    expect(records.find((pair) => pair.id === 'pair-2')).toMatchObject({
      status: 'failed',
      error: 'An open pull request already closes o/app#2.'
    })
    expect(records.find((pair) => pair.id === 'pair-3')).toMatchObject({ status: 'running' })
    expect(runner.started.map((start) => start.name)).toEqual([
      'hecaton-p-1-worker',
      'hecaton-p-3-worker'
    ])
  })

  it('starts the next one when a queued pair fails to start', async () => {
    await service.start('p', 'o/app#1')
    await service.start('p', 'o/app#2')
    await service.start('p', 'o/app#3')
    // The worker of #2 cannot start.
    const start = runner.start.bind(runner)
    runner.start = async (options) => {
      if (options.name.endsWith('-2-worker')) throw new Error('No room for #2.')
      return start(options)
    }
    await service.stop('p', 'pair-1')
    await service.reconcile('p')

    const records = await service.records('p')
    expect(records.find((pair) => pair.id === 'pair-2')).toMatchObject({
      status: 'failed',
      error: 'No room for #2.'
    })
    expect(records.find((pair) => pair.id === 'pair-3')).toMatchObject({ status: 'running' })
    // Its slot went to the next one.
    expect(await slots.slots(repo)).toMatchObject([{ heldBy: 'pair-3' }])
  })

  it('waits while the issue list is not loaded, and goes on once it is', async () => {
    let known = true
    const local = followed(
      new PairService({ ...serviceOptions, issuesKnown: () => known }),
      eventCache
    )
    await local.start('p', 'o/app#1')
    await local.start('p', 'o/app#2')
    known = false
    await local.stop('p', 'pair-1')
    await local.reconcile('p')
    expect((await local.records('p')).map((pair) => pair.status)).toEqual(['stopped', 'queued'])
    known = true
    await local.reconcile('p')
    expect((await local.records('p')).map((pair) => pair.status)).toEqual(['stopped', 'running'])
  })

  it('removes a queued pair with nothing to undo, and refuses a running one', async () => {
    await service.start('p', 'o/app#1')
    await service.start('p', 'o/app#2')
    await service.start('p', 'o/app#3')
    expect(await service.remove('p', 'pair-2')).toEqual({ removed: true })
    expect(await service.remove('p', 'pair-1')).toEqual({
      removed: false,
      reason: 'This team is not queued.'
    })
    expect((await service.records('p')).map((pair) => pair.id)).toEqual(['pair-1', 'pair-3'])
    expect(service.view('p').pairs.find((pair) => pair.id === 'pair-3')?.place).toBe(1)
    expect(runner.started).toHaveLength(1)
    // The issue can be started, or queued, again.
    expect(await service.start('p', 'o/app#2')).toMatchObject({ queued: true, place: 2 })
  })
})

describe('PairService: Start when unblocked (#117)', () => {
  /** A chain: #2 is blocked by #1, and #3 by #2. */
  function chain(): Map<string, PairIssue> {
    return new Map([
      ['o/app#1', issue(1)],
      ['o/app#2', issue(2, { openBlockers: ['o/app#1'] })],
      ['o/app#3', issue(3, { openBlockers: ['o/app#2'] })]
    ])
  }

  it('queues a chain link by link to wait for its blockers, with no place and nothing started', async () => {
    const list = chain()
    const local = followed(new PairService({ ...serviceOptions, issues: () => list }), eventCache)
    await local.start('p', 'o/app#1')
    expect(local.whenUnblockedRefusal('p', 'o/app#3', ['o/app#2'])).toBe(
      '#2 is not running or queued.'
    )
    clock += 1000
    expect(await local.start('p', 'o/app#2', false, true)).toEqual({
      started: false,
      queued: true,
      pairId: 'pair-2',
      place: null,
      waitsFor: ['o/app#1']
    })
    // #2 now waits, so #3 can wait for it.
    expect(local.whenUnblockedRefusal('p', 'o/app#3', ['o/app#2'])).toBeNull()
    expect(await local.start('p', 'o/app#3', false, true)).toMatchObject({
      queued: true,
      place: null,
      waitsFor: ['o/app#2']
    })
    expect(await local.start('p', 'o/app#3', false, true)).toEqual({
      started: false,
      reason: '#3 is already queued.'
    })

    expect((await local.records('p')).find((pair) => pair.id === 'pair-2')).toMatchObject({
      status: 'queued',
      slot: null,
      branch: null,
      agents: [],
      queuedAt: clock,
      waitsFor: ['o/app#1']
    })
    expect(
      local
        .view('p')
        .pairs.map(({ id, status, place, waitsFor }) => ({ id, status, place, waitsFor }))
    ).toEqual([
      { id: 'pair-1', status: 'running', place: null, waitsFor: null },
      { id: 'pair-2', status: 'queued', place: null, waitsFor: ['o/app#1'] },
      { id: 'pair-3', status: 'queued', place: null, waitsFor: ['o/app#2'] }
    ])
    expect(runner.started).toHaveLength(1)
    expect(existsSync(paths.eventLog('p', 'pair-2'))).toBe(false)
  })

  it('moves the next link on when its blocker closes, and starts it once a place is free', async () => {
    const list = chain()
    const local = followed(new PairService({ ...serviceOptions, issues: () => list }), eventCache)
    await local.start('p', 'o/app#1')
    await local.start('p', 'o/app#2', false, true)
    await local.start('p', 'o/app#3', false, true)

    // #1 closes on GitHub, while its pair still holds the one place.
    list.delete('o/app#1')
    list.set('o/app#2', issue(2))
    await local.reconcile('p')
    const view = () =>
      local.view('p').pairs.map(({ id, status, place, waitsFor }) => [id, status, place, waitsFor])
    expect(view()).toEqual([
      ['pair-1', 'running', null, null],
      ['pair-2', 'queued', 1, null],
      ['pair-3', 'queued', null, ['o/app#2']]
    ])

    await local.stop('p', 'pair-1')
    await local.reconcile('p')
    expect(view()).toEqual([
      ['pair-1', 'stopped', null, null],
      ['pair-2', 'running', null, null],
      ['pair-3', 'queued', null, ['o/app#2']]
    ])
    expect(runner.started.map((start) => start.name)).toEqual([
      'hecaton-p-1-worker',
      'hecaton-p-2-worker'
    ])
  })

  it('sends a chain away one after another, in one run, when its head stops', async () => {
    const list = chain()
    let known = true
    const local = followed(
      new PairService({ ...serviceOptions, issues: () => list, issuesKnown: () => known }),
      eventCache
    )
    await local.start('p', 'o/app#1')
    await local.start('p', 'o/app#2', false, true)
    await local.start('p', 'o/app#3', false, true)
    // Held while the list is not settled, then one run sends both links away.
    known = false
    await local.stop('p', 'pair-1')
    await local.reconcile('p')
    expect((await local.records('p')).map((pair) => pair.status)).toEqual([
      'stopped',
      'queued',
      'queued'
    ])
    known = true
    await local.reconcile('p')

    const records = await local.records('p')
    expect(
      records.map(({ id, status, error, waitsFor }) => ({ id, status, error, waitsFor }))
    ).toEqual([
      { id: 'pair-1', status: 'stopped', error: null, waitsFor: null },
      {
        id: 'pair-2',
        status: 'failed',
        error: '#1 is still open, but no team works on it.',
        waitsFor: null
      },
      {
        id: 'pair-3',
        status: 'failed',
        error: '#2 is still open, but no team works on it.',
        waitsFor: null
      }
    ])
    expect(runner.started).toHaveLength(1)
    // Each can be removed, or started again.
    expect(await local.remove('p', 'pair-3')).toEqual({ removed: true })
  })

  it('survives a restart, still waiting', async () => {
    const list = chain()
    const options = { ...serviceOptions, issues: () => list }
    const first = followed(new PairService(options), eventCache)
    await first.start('p', 'o/app#1')
    await first.start('p', 'o/app#2', false, true)

    const again = followed(new PairService(options), eventCache)
    await again.reconcile('p')
    expect(
      (await again.records('p')).map(({ id, status, waitsFor }) => [id, status, waitsFor])
    ).toEqual([
      ['pair-1', 'running', null],
      ['pair-2', 'queued', ['o/app#1']]
    ])
    expect(again.view('p').pairs[1]).toMatchObject({ place: null, waitsFor: ['o/app#1'] })
  })
})

describe('PairService: auto queue (#430)', () => {
  /** The lines the app wrote to a team's log, by type. */
  const appLines = async (pairId: string): Promise<string[]> =>
    (await events(pairId)).flatMap((event) => (event.kind === 'app' ? [event.line.type] : []))

  it("starts or queues an issue as Start does, marks the team as auto queue's, and its log says so first", async () => {
    expect(await service.autoQueue('p', 'o/app#1', false)).toMatchObject({ started: true })
    expect(await service.autoQueue('p', 'o/app#2', false)).toMatchObject({
      queued: true,
      place: 1
    })
    expect(await service.start('p', 'o/app#3')).toMatchObject({ queued: true, place: 2 })
    expect(
      service.view('p').pairs.map(({ id, status, autoQueued }) => [id, status, autoQueued])
    ).toEqual([
      ['pair-1', 'running', true],
      ['pair-2', 'queued', true],
      ['pair-3', 'queued', false]
    ])
    expect(await appLines('pair-1')).toEqual(['auto-queued', 'started'])

    // Queued, it keeps the mark once it starts.
    await service.stop('p', 'pair-1')
    await service.reconcile('p')
    expect((await service.records('p')).find((pair) => pair.id === 'pair-2')).toMatchObject({
      status: 'running',
      autoQueued: true
    })
    expect(await appLines('pair-2')).toEqual(['auto-queued', 'started'])
  })

  it('queues a blocked issue to wait for its blockers, as Start when unblocked does', async () => {
    const list = new Map([
      ['o/app#1', issue(1)],
      ['o/app#2', issue(2, { openBlockers: ['o/app#1'] })]
    ])
    const local = followed(new PairService({ ...serviceOptions, issues: () => list }), eventCache)
    // In one run, lowest first: the blocker queued just before counts.
    const [first, second] = await Promise.all([
      local.autoQueue('p', 'o/app#1', false),
      local.autoQueue('p', 'o/app#2', true)
    ])
    expect(first).toMatchObject({ started: true })
    expect(second).toMatchObject({ queued: true, place: null, waitsFor: ['o/app#1'] })
    expect((await local.records('p'))[1]).toMatchObject({ status: 'queued', autoQueued: true })
  })

  it('keeps the issues you remove from the queue, or whose team you stop, until you start one by hand', async () => {
    await service.start('p', 'o/app#1')
    await service.autoQueue('p', 'o/app#2', false)
    await service.start('p', 'o/app#3')
    expect(await service.takenOut('p')).toEqual([])

    await service.remove('p', 'pair-2')
    await service.stop('p', 'pair-1')
    expect(await service.takenOut('p')).toEqual(['o/app#2', 'o/app#1'])

    // Auto queue brings none back; a start by hand does.
    await service.autoQueue('p', 'o/app#1', false)
    expect(await service.takenOut('p')).toEqual(['o/app#2', 'o/app#1'])
    await service.start('p', 'o/app#2')
    expect(await service.takenOut('p')).toEqual(['o/app#1'])

    // Kept across a restart, until forgotten.
    const again = new PairService(serviceOptions)
    expect(await again.takenOut('p')).toEqual(['o/app#1'])
    await again.forgetTakenOut('p', ['o/app#1'])
    expect(await again.takenOut('p')).toEqual([])
  })

  it('takes its own queued team out quietly when its issue is left alone: nothing taken out, nothing failed', async () => {
    await service.start('p', 'o/app#1')
    await service.autoQueue('p', 'o/app#2', false)
    expect(await service.leaveAlone('p', 'pair-2')).toEqual({ removed: true })
    expect((await service.records('p')).map((pair) => pair.id)).toEqual(['pair-1'])
    expect(await service.takenOut('p')).toEqual([])
    expect(await service.leaveAlone('p', 'pair-1')).toEqual({
      removed: false,
      reason: 'This team is not queued.'
    })
  })
})

describe('PairService: every agent of a team names itself (#532)', () => {
  it('ends each brief with its naming part, for its own part of the work, with its own name file', async () => {
    await service.start('p', 'o/app#3')
    const [worker] = (await service.records('p'))[0]?.agents ?? []
    const file = paths.chatNameFile(worker?.nameKey ?? '')
    const brief = readFileSync(paths.briefFile('p', 'pair-1', 'worker-1'), 'utf8')
    const command = chatNameCommandLine({ kind: 'node', script: SCRIPT }, file)
    expect(brief.endsWith(`\n\n${namingPart(command, { team: true })}\n`)).toBe(true)
    // The command never makes folders, so the app does.
    expect(existsSync(paths.chatNamesDir)).toBe(true)
  })

  it('keeps a name an agent gave itself on its agent in the record, and in the view', async () => {
    await service.start('p', 'o/app#3')
    const [worker, reviewer] = (await service.records('p'))[0]?.agents ?? []
    expect(worker?.nameKey).not.toBe(reviewer?.nameKey)
    const before = changes.length
    await service.namesRead(new Map([[worker?.nameKey ?? '', '  Retry\nbackoff tests ']]))
    expect((await service.records('p'))[0]?.agents.map((agent) => agent.ownName)).toEqual([
      'Retry backoff tests',
      undefined
    ])
    expect(service.view('p').pairs[0]?.agents[0]?.ownName).toBe('Retry backoff tests')
    expect(changes.length).toBeGreaterThan(before)

    // Read again unchanged, empty, or for a key no agent has: nothing is written or sent.
    const after = changes.length
    await service.namesRead(
      new Map([
        [worker?.nameKey ?? '', 'Retry backoff tests'],
        [reviewer?.nameKey ?? '', '   '],
        ['f'.repeat(32), 'Nobody']
      ])
    )
    expect(changes.length).toBe(after)
  })

  it("deletes its agents' name files when you stop the team", async () => {
    await service.start('p', 'o/app#3')
    const [worker] = (await service.records('p'))[0]?.agents ?? []
    const file = paths.chatNameFile(worker?.nameKey ?? '')
    writeFileSync(file, '{"name":"Retry backoff tests"}\n')
    expect(await service.stop('p', 'pair-1')).toEqual({ stopped: true })
    expect(existsSync(file)).toBe(false)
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
      reason: 'This team is not running.'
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

  it('starts an issue again on its kept branch, and tells the worker to continue (#64)', async () => {
    await service.start('p', 'o/app#3')
    const [record] = await service.records('p')
    const checkout = record?.slot?.path ?? ''
    writeFileSync(join(checkout, 'feature.txt'), 'work')
    git(checkout, 'add', 'feature.txt')
    git(checkout, 'commit', '--quiet', '-m', 'Work not pushed')
    await service.stop('p', 'pair-1')

    expect(await service.start('p', 'o/app#3')).toEqual({ started: true, pairId: 'pair-2' })
    const again = (await service.records('p')).find((pair) => pair.id === 'pair-2')
    expect(git(again?.slot?.path ?? '', 'log', '--format=%s', '-1')).toBe('Work not pushed')
    expect(runner.started[1]?.kickoff).toBe(
      'Continue on issue o/app#3. Its branch hecaton/3-issue-number-3 already has work: read its commits and any open pull request from it, and carry on from there. If a pull request is open from it, continue that one and report pr-opened for it; do not open another. Your brief has the steps.'
    )
  })

  it('continues a branch with an open pull request: the reviewer starts once the worker reports it', async () => {
    await service.start('p', 'o/app#3')
    const branch = (await service.records('p'))[0]?.branch ?? ''
    const checkout = (await service.records('p'))[0]?.slot?.path ?? ''
    writeFileSync(join(checkout, 'feature.txt'), 'work')
    git(checkout, 'add', 'feature.txt')
    git(checkout, 'commit', '--quiet', '-m', 'Work')
    git(checkout, 'push', '--quiet', 'origin', branch)
    openPullRequest(branch)
    await service.stop('p', 'pair-1')

    expect(await service.start('p', 'o/app#3')).toMatchObject({ started: true, pairId: 'pair-2' })
    expect(runner.started[1]?.kickoff).toContain('continue that one and report pr-opened for it')
    // The continuing worker reports the pull request that is already open.
    clock += 1000
    const worker = (await service.records('p')).find((pair) => pair.id === 'pair-2')?.agents[0]
    appendFileSync(
      paths.eventLog('p', 'pair-2'),
      `${JSON.stringify({ time: new Date(clock).toISOString(), agent: 'worker-1', role: 'worker', type: 'pr-opened', pr: 12, sha: 'aaa1111', token: worker?.token })}\n`
    )
    await service.reconcile('p')
    expect(runner.started.map((started) => started.name)).toEqual([
      'hecaton-p-3-worker',
      'hecaton-p-3-worker',
      'hecaton-p-3-reviewer'
    ])
  })
})

/** Writes an agent's report to the pair's log, as the report command would. */
async function report(
  agentId: string,
  type: string,
  fields: Record<string, unknown> = {}
): Promise<void> {
  const record = (await service.records('p')).find((pair) => pair.id === 'pair-1')
  const agent = record?.agents.find((candidate) => candidate.id === agentId)
  if (!agent) throw new Error(`No agent ${agentId}`)
  clock += 1000
  const line = {
    time: new Date(clock).toISOString(),
    agent: agent.id,
    role: agent.role,
    type,
    ...fields,
    token: agent.token
  }
  appendFileSync(paths.eventLog('p', 'pair-1'), `${JSON.stringify(line)}\n`)
}

/** Pull request #12 open on GitHub for the branch, at its head commit. */
function openPullRequest(branch: string, head = 'aaa1111'): void {
  forge.pullRequestInfo.set('o/app', [
    {
      number: 12,
      state: 'open',
      headBranch: branch,
      headSha: head,
      draft: false,
      conflicts: 'none',
      url: 'https://github.com/o/app/pull/12'
    }
  ])
}

/** The one required check on pull request #12 passed, and so did the latest run on main. */
function greenChecks(): void {
  forge.checks.set('o/app#12', {
    summary: 'passed',
    requiredOnly: true,
    checks: [{ name: 'Checks', bucket: 'pass' }]
  })
  forge.pipelines.set('o/app', { status: 'passed', url: 'u' })
}

/** The one required check on pull request #12 failed. */
function failingChecks(): void {
  forge.checks.set('o/app#12', {
    summary: 'failed',
    requiredOnly: true,
    checks: [{ name: 'e2e', bucket: 'fail' }]
  })
}

/**
 * Started on #3, with pull request #12 reported and its reviewer started on
 * it. Returns the sessions of the worker and the reviewer.
 */
async function inReview(): Promise<{ worker: string; reviewer: string }> {
  await service.start('p', 'o/app#3')
  openPullRequest((await service.records('p'))[0]?.branch ?? '')
  await report('worker-1', 'pr-opened', { pr: 12, sha: 'aaa1111' })
  await service.reconcile('p')
  const [worker, reviewer] = (await service.records('p'))[0]?.agents ?? []
  return { worker: worker?.sessionId ?? '', reviewer: reviewer?.sessionId ?? '' }
}

describe('PairService: the review', () => {
  it('starts the reviewer once GitHub confirms the pull request, then delivers each hand-off once', async () => {
    await service.start('p', 'o/app#3')
    const branch = (await service.records('p'))[0]?.branch ?? ''
    await report('worker-1', 'implementing')
    await report('worker-1', 'pr-opened', { pr: 12, sha: 'aaa1111' })

    // GitHub does not show it yet: the mismatch is shown, and nothing starts.
    await service.reconcile('p')
    expect((await service.records('p'))[0]?.attention).toEqual({
      kind: 'pull-request-mismatch',
      message: `PR #12 was reported, but GitHub shows no open pull request from ${branch}. Checking again.`
    })
    expect(runner.started).toHaveLength(1)

    openPullRequest(branch)
    clock += 20_000
    await service.reconcile('p')
    const record = (await service.records('p'))[0]
    expect(record?.attention).toBeNull()
    expect(forge.calls.filter((call) => call.startsWith('findPullRequest'))).toHaveLength(2)
    expect(runner.started[1]).toMatchObject({
      name: 'hecaton-p-3-reviewer',
      kickoff: 'Review pull request #12 for issue o/app#3. Your brief has the steps.',
      allowedTools: [`Bash(node ${SCRIPT} *)`, reads(), names()],
      skillsDir: SKILLS
    })
    const brief = readFileSync(paths.briefFile('p', 'pair-1', 'reviewer-1'), 'utf8')
    expect(brief).toContain('gh pr comment 12 --repo o/app --body-file -')
    expect(brief).toContain(
      `--agent reviewer-1 --role reviewer --token ${record?.agents[1]?.token}`
    )
    expect(
      (await events('pair-1')).filter((event) => event.line.type === 'reviewer-started')
    ).toMatchObject([{ kind: 'app', line: { agent: 'reviewer-1', pr: 12 } }])
    const workerSession = record?.agents[0]?.sessionId ?? ''
    const reviewerSession = record?.agents[1]?.sessionId ?? ''
    expect(record?.agents[1]?.startedAt).toBe(clock)

    // Started once.
    await service.reconcile('p')
    expect(runner.started).toHaveLength(2)

    // A verdict is typed into the worker only once it is idle.
    await report('reviewer-1', 'reviewing')
    await report('reviewer-1', 'verdict', { verdict: 'request-changes', sha: 'aaa1111' })
    await service.reconcile('p')
    runner.update(workerSession, {
      status: 'waiting',
      state: 'blocked',
      waitingFor: 'permission prompt'
    })
    await service.reconcile('p')
    expect(typed).toEqual([])
    runner.update(workerSession, { status: 'idle', state: 'done', waitingFor: null })
    await service.reconcile('p')
    expect(typed).toEqual([
      {
        sessionId: workerSession,
        line: 'The reviewer posted a verdict on PR #12. Read it and continue.'
      }
    ])

    // Delivered once, even when the worker is idle again.
    runner.update(workerSession, { status: 'idle' })
    await service.reconcile('p')
    expect(typed).toHaveLength(1)

    // New commits are typed into the reviewer.
    await report('worker-1', 'addressing-feedback')
    await report('worker-1', 'pr-updated', { pr: 12, sha: 'bbb2222' })
    runner.update(reviewerSession, { status: 'idle' })
    await service.reconcile('p')
    expect(typed[1]).toEqual({
      sessionId: reviewerSession,
      line: 'The worker pushed new commits to PR #12. Review the new head.'
    })
    expect(
      (await events('pair-1')).filter((event) => event.line.type === 'handoff-delivered')
    ).toMatchObject([{ line: { to: 'worker-1' } }, { line: { to: 'reviewer-1' } }])
  })

  it('asks GitHub again after a mismatch, keeping the alert up in between, and starts the reviewer once it matches', async () => {
    await service.start('p', 'o/app#3')
    const branch = (await service.records('p'))[0]?.branch ?? ''
    const pullRequest = (number: number, state: 'open' | 'closed') => ({
      number,
      state,
      headBranch: branch,
      headSha: 'aaa1111',
      draft: false,
      conflicts: 'none' as const,
      url: `https://github.com/o/app/pull/${number}`
    })
    // An older pull request from the same branch, closed.
    forge.pullRequestInfo.set('o/app', [pullRequest(12, 'closed')])
    await report('worker-1', 'pr-opened', { pr: 12, sha: 'aaa1111' })
    await service.reconcile('p')
    const lookups = () => forge.calls.filter((call) => call.startsWith('findPullRequest')).length
    expect(lookups()).toBe(1)
    expect((await service.records('p'))[0]?.attention?.kind).toBe('pull-request-mismatch')

    // Another number is open now. Not asked again yet, and the alert stays.
    forge.pullRequestInfo.set('o/app', [pullRequest(13, 'open')])
    clock += 5_000
    changes = []
    await service.reconcile('p')
    expect(lookups()).toBe(1)
    expect((await service.records('p'))[0]?.attention?.message).toBe(
      `PR #12 was reported, but GitHub shows no open pull request from ${branch}. Checking again.`
    )
    expect(changes).toEqual([])

    clock += 15_000
    await service.reconcile('p')
    expect(lookups()).toBe(2)
    expect((await service.records('p'))[0]?.attention?.message).toBe(
      `PR #12 was reported, but the open pull request from ${branch} is #13. Checking again.`
    )

    // A failed look keeps the last answer and its alert.
    forge.failures.set('o/app', new ForgeError('network', 'offline'))
    clock += 15_000
    await service.reconcile('p')
    expect(lookups()).toBe(3)
    expect((await service.records('p'))[0]?.attention?.kind).toBe('pull-request-mismatch')
    forge.failures.clear()

    forge.pullRequestInfo.set('o/app', [pullRequest(12, 'open')])
    clock += 15_000
    await service.reconcile('p')
    expect(lookups()).toBe(4)
    expect((await service.records('p'))[0]?.attention).toBeNull()
    expect(runner.started.map((started) => started.name)).toEqual([
      'hecaton-p-3-worker',
      'hecaton-p-3-reviewer'
    ])
  })

  it('needs you when the review token file is missing, and starts the reviewer once it is there', async () => {
    const tokenFile = join(base.path, 'review token')
    settings.reviewAccount = 'hansi-bot'
    settings.reviewTokenFile = tokenFile
    await inReview()
    expect((await service.records('p'))[0]?.attention).toEqual({
      kind: 'review-token-missing',
      message: `The review token file ${tokenFile} does not exist, so the reviewer was not started. Create it, or change the review account in Settings.`
    })
    expect(runner.started).toHaveLength(1)

    writeFileSync(tokenFile, 'not a real token')
    await service.reconcile('p')
    expect((await service.records('p'))[0]?.attention).toBeNull()
    expect(readFileSync(paths.briefFile('p', 'pair-1', 'reviewer-1'), 'utf8')).toContain(
      `GH_TOKEN="$(cat '${tokenFile}')" gh pr review 12 --repo o/app --approve --body-file -`
    )
  })

  it('says so when the reviewer cannot be started, and tries again after a minute', async () => {
    await service.start('p', 'o/app#3')
    openPullRequest((await service.records('p'))[0]?.branch ?? '')
    await report('worker-1', 'pr-opened', { pr: 12, sha: 'aaa1111' })
    runner.untrusted.add(repo.path)
    await service.reconcile('p')
    expect((await service.records('p'))[0]?.attention).toEqual({
      kind: 'start-failed',
      message: `Could not start the review: ${new WorkspaceNotTrustedError(repo.path).message}. Trying again in a minute.`
    })

    runner.untrusted.clear()
    clock += 30_000
    await service.reconcile('p')
    expect(runner.started).toHaveLength(1)
    expect((await service.records('p'))[0]?.attention?.kind).toBe('start-failed')

    clock += 30_000
    await service.reconcile('p')
    expect(runner.started.map((started) => started.name)).toEqual([
      'hecaton-p-3-worker',
      'hecaton-p-3-reviewer'
    ])
    expect((await service.records('p'))[0]?.attention).toBeNull()
  })

  it('marks the pair at the round limit and hands nothing more off', async () => {
    settings.maxRounds = 1
    const { worker: workerSession } = await inReview()
    await report('reviewer-1', 'verdict', { verdict: 'request-changes', sha: 'aaa1111' })
    runner.update(workerSession, { status: 'idle' })
    await service.reconcile('p')
    expect(typed).toEqual([])
    expect((await service.records('p'))[0]?.attention?.kind).toBe('round-limit')
    // With the planner off, no planner is added or started.
    expect((await service.records('p'))[0]?.agents).toHaveLength(2)
    expect(runner.started).toHaveLength(2)
  })

  it('marks the pair when the session a hand-off is for has stopped', async () => {
    const { worker: workerSession } = await inReview()
    await report('reviewer-1', 'verdict', { verdict: 'approve', sha: 'aaa1111' })
    await runner.stop(workerSession)
    await service.reconcile('p')
    expect(typed).toEqual([])
    expect((await service.records('p'))[0]?.attention?.kind).toBe('session-stopped')
  })

  it('needs you when a hand-off has waited ten minutes on a session still busy after it said it was waiting (#517)', async () => {
    const { worker: workerSession } = await inReview()
    await report('worker-1', 'waiting')
    await report('reviewer-1', 'verdict', { verdict: 'request-changes', sha: 'aaa1111' })
    const attention = async () => (await service.records('p'))[0]?.attention ?? null
    // The worker's turn is over, but a background task it left keeps its session busy.
    runner.update(workerSession, { status: 'busy', state: 'done' })
    await service.reconcile('p')
    clock += 9 * 60_000
    await service.reconcile('p')
    expect(await attention()).toBeNull()

    // One run on a permission prompt: the session was not busy on every run, so the wait starts again.
    runner.update(workerSession, { status: 'waiting', waitingFor: 'permission prompt' })
    clock += 2 * 60_000
    await service.reconcile('p')
    runner.update(workerSession, { status: 'busy', waitingFor: null })
    await service.reconcile('p')
    clock += 9 * 60_000
    await service.reconcile('p')
    expect(await attention()).toBeNull()

    clock += 60_000
    await service.reconcile('p')
    expect(await attention()).toEqual({
      kind: 'session-busy',
      message:
        'A hand-off to the worker has waited 10 minutes. Its session still counts as busy after it said it was waiting, so it may have left a background task running. Look in its terminal.',
      agent: 'worker-1'
    })
    // Nothing is typed into a busy session.
    expect(typed).toEqual([])

    // Once its session is idle, the hand-off is delivered, and it needs you no more.
    runner.update(workerSession, { status: 'idle' })
    await service.reconcile('p')
    expect(typed).toEqual([
      {
        sessionId: workerSession,
        line: 'The reviewer posted a verdict on PR #12. Read it and continue.'
      }
    ])
    expect(await attention()).toBeNull()
  })

  it('needs you no more once the agent whose hand-off waits on its busy session reports again (#517)', async () => {
    const { worker: workerSession } = await inReview()
    await report('worker-1', 'waiting')
    await report('reviewer-1', 'verdict', { verdict: 'request-changes', sha: 'aaa1111' })
    runner.update(workerSession, { status: 'busy', state: 'done' })
    await service.reconcile('p')
    clock += 10 * 60_000
    await service.reconcile('p')
    expect((await service.records('p'))[0]?.attention?.kind).toBe('session-busy')

    await report('worker-1', 'addressing-feedback')
    await service.reconcile('p')
    expect((await service.records('p'))[0]?.attention).toBeNull()
    expect(typed).toEqual([])
  })

  it('times the wait on a busy session on every run, also while another attention is shown (#517)', async () => {
    const { worker: workerSession, reviewer: reviewerSession } = await inReview()
    await report('worker-1', 'waiting')
    await report('reviewer-1', 'verdict', { verdict: 'request-changes', sha: 'aaa1111' })
    const attention = async () => (await service.records('p'))[0]?.attention ?? null
    runner.update(workerSession, { status: 'busy', state: 'done' })
    await service.reconcile('p')

    // A minute on: the worker pushes and waits, still busy, and the reviewer
    // its push goes to has stopped. That hand-off needs you first.
    clock += 60_000
    await report('worker-1', 'pr-updated', { pr: 12, sha: 'bbb2222' })
    await report('worker-1', 'waiting')
    await runner.stop(reviewerSession)
    await service.reconcile('p')
    expect((await attention())?.kind).toBe('session-stopped')

    // Meanwhile one run finds the worker on a permission prompt, so its wait starts again.
    clock += 60_000
    runner.update(workerSession, { status: 'waiting', waitingFor: 'permission prompt' })
    await service.reconcile('p')
    clock += 60_000
    runner.update(workerSession, { status: 'busy', waitingFor: null })
    await service.reconcile('p')
    expect((await attention())?.kind).toBe('session-stopped')

    // The reviewer is back and handed the push: nine minutes of busy runs are not ten.
    runner.update(reviewerSession, { status: 'idle', state: 'done' })
    clock += 8 * 60_000
    await service.reconcile('p')
    clock += 60_000
    await service.reconcile('p')
    expect(await attention()).toBeNull()
    clock += 60_000
    await service.reconcile('p')
    expect((await attention())?.kind).toBe('session-busy')
    expect(typed.map((each) => each.sessionId)).toEqual([reviewerSession])
  })
})

describe('PairService: the merge gates', () => {
  it('gathers the gates once a pull request is reported, again when the team reports, and otherwise every 20 seconds', async () => {
    await service.start('p', 'o/app#3')
    const branch = (await service.records('p'))[0]?.branch ?? ''
    expect(service.mergeView('p', 'pair-1')).toBeNull()
    openPullRequest(branch)
    forge.checks.set('o/app#12', {
      summary: 'running',
      requiredOnly: true,
      checks: [{ name: 'Checks', bucket: 'pending' }]
    })
    forge.pipelines.set('o/app', { status: 'passed', url: 'u' })
    await report('worker-1', 'pr-opened', { pr: 12, sha: 'aaa1111' })
    await service.reconcile('p')

    const gates = () =>
      service.mergeView('p', 'pair-1')?.gates.map(({ name, open, reason }) => [name, open, reason])
    expect(service.mergeView('p', 'pair-1')?.pullRequest).toEqual({
      number: 12,
      url: 'https://github.com/o/app/pull/12',
      checks: 'running',
      conflicts: 'none'
    })
    expect(gates()).toEqual([
      ['approved', false, 'No verdict from the reviewer yet.'],
      ['checks', false, 'Still running: Checks.'],
      ['blockers', true, 'Not blocked by any issue.'],
      ['main-healthy', true, 'The latest run on main passed.']
    ])
    const asked = () => forge.calls.filter((call) => call.startsWith('getChecks')).length
    expect(asked()).toBe(1)

    // Nothing new, and not 20 seconds yet: GitHub is not asked again.
    clock += 5_000
    await service.reconcile('p')
    expect(asked()).toBe(1)

    // The reviewer approves the head commit: gathered again at once.
    greenChecks()
    await report('reviewer-1', 'verdict', { verdict: 'approve', sha: 'aaa1111' })
    await service.reconcile('p')
    expect(asked()).toBe(2)
    expect(gates()?.slice(0, 2)).toEqual([
      ['approved', true, 'Approved by the reviewer on the head commit.'],
      ['checks', true, 'The one required check passed, and there are no conflicts.']
    ])

    // The default branch fails: seen within the next 20 seconds.
    forge.pipelines.set('o/app', { status: 'failed', url: 'u' })
    clock += 30_000
    await service.reconcile('p')
    expect(gates()?.[3]).toEqual(['main-healthy', false, 'The latest run on main failed.'])
  })
})

describe('PairService.merge', () => {
  /** A pair whose pull request is open, checked, approved and unblocked. */
  async function readyPair(): Promise<void> {
    await service.start('p', 'o/app#3')
    openPullRequest((await service.records('p'))[0]?.branch ?? '')
    greenChecks()
    await report('worker-1', 'pr-opened', { pr: 12, sha: 'aaa1111' })
    await report('reviewer-1', 'verdict', { verdict: 'approve', sha: 'aaa1111' })
    await service.reconcile('p')
  }

  it("merges with the project's method on the head commit, from fresh reads, and records it", async () => {
    settings.mergeMethod = 'rebase'
    await readyPair()
    const checksRead = forge.calls.filter((call) => call.startsWith('getChecks')).length
    expect(await service.merge('p', 'pair-1')).toEqual({ merged: true })
    // The gates were worked out again, not taken from what was gathered a moment ago.
    expect(forge.calls.filter((call) => call.startsWith('getChecks')).length).toBe(checksRead + 1)
    expect(forge.merged).toEqual([{ pr: 'o/app#12', method: 'rebase', headSha: 'aaa1111' }])
    expect((await service.records('p'))[0]).toMatchObject({ status: 'merged', endedAt: clock })
    expect((await events('pair-1')).filter((event) => event.line.type === 'merged')).toMatchObject([
      { kind: 'app', line: { pr: 12, sha: 'aaa1111', method: 'rebase', via: 'button' } }
    ])
  })

  it('merges nothing while a gate is closed, and names it', async () => {
    await readyPair()
    forge.pipelines.set('o/app', { status: 'failed', url: 'u' })
    expect(await service.merge('p', 'pair-1')).toEqual({
      merged: false,
      reason: 'Not ready to merge. Main healthy: The latest run on main failed.'
    })
    expect(forge.merged).toEqual([])
    expect((await service.records('p'))[0]?.status).toBe('running')
    expect(service.mergeView('p', 'pair-1')?.gates[3]?.open).toBe(false)
  })

  it('merges nothing when the head moves between the gate check and the merge', async () => {
    await readyPair()
    // A push lands right after the gates read the pull request.
    const getChecks = forge.getChecks.bind(forge)
    forge.getChecks = async (repo, number) => {
      const pr = forge.pullRequestInfo.get('o/app')?.[0]
      if (pr) pr.headSha = 'ddd4444'
      return getChecks(repo, number)
    }
    expect(await service.merge('p', 'pair-1')).toEqual({
      merged: false,
      reason:
        'GitHub did not merge PR #12: Head branch was modified. Review and try the merge again.'
    })
    expect(forge.merged).toEqual([])
    expect((await service.records('p'))[0]?.status).toBe('running')
    expect((await events('pair-1')).some((event) => event.line.type === 'merged')).toBe(false)
  })

  it('says it is merging while GitHub merges it, and not once it is done or refused (#89)', async () => {
    await readyPair()
    const seen: (true | undefined)[] = []
    const merge = forge.merge.bind(forge)
    let refuse = true
    forge.merge = async (...args: Parameters<typeof forge.merge>) => {
      seen.push(service.mergeView('p', 'pair-1')?.merging)
      if (refuse) throw new Error('Base branch was modified.')
      return merge(...args)
    }
    expect(await service.merge('p', 'pair-1')).toMatchObject({ merged: false })
    expect(service.mergeView('p', 'pair-1')?.merging).toBeUndefined()
    refuse = false
    expect(await service.merge('p', 'pair-1')).toEqual({ merged: true })
    expect(seen).toEqual([true, true])
    expect(service.mergeView('p', 'pair-1')?.merging).toBeUndefined()
  })

  it('refuses a pair that is not running', async () => {
    await readyPair()
    await service.stop('p', 'pair-1')
    expect(await service.merge('p', 'pair-1')).toEqual({
      merged: false,
      reason: 'This team is not running.'
    })
    expect(await service.merge('p', 'pair-9')).toEqual({
      merged: false,
      reason: 'This team is not running.'
    })
  })
})

describe('PairService: after a merge', () => {
  /** Starts a pair, commits on its branch, and merges its pull request on that commit. */
  async function mergedPair(): Promise<{ branch: string; checkout: string; head: string }> {
    await service.start('p', 'o/app#3')
    const record = (await service.records('p'))[0]
    const branch = record?.branch ?? ''
    const checkout = record?.slot?.path ?? ''
    writeFileSync(join(checkout, 'feature.txt'), 'work')
    git(checkout, 'add', 'feature.txt')
    git(checkout, 'commit', '--quiet', '-m', 'Work')
    const head = git(checkout, 'rev-parse', 'HEAD')
    openPullRequest(branch, head)
    greenChecks()
    await report('worker-1', 'pr-opened', { pr: 12, sha: head })
    await service.reconcile('p')
    await report('reviewer-1', 'verdict', { verdict: 'approve', sha: head })
    expect(await service.merge('p', 'pair-1')).toEqual({ merged: true })
    return { branch, checkout, head }
  }

  const sessionStatuses = () => runner.sessions.map((session) => session.status)

  it('starts a queued pair once the merged pair is cleaned up, in the checkout it released (#100)', async () => {
    const { branch } = await mergedPair()
    // Merged but not cleaned up yet: it keeps its place, so #1 waits.
    expect(await service.start('p', 'o/app#1')).toMatchObject({ queued: true, place: 1 })
    await service.reconcile('p')

    // The merged pair was cleaned up first, then #1 started in its checkout.
    const records = await service.records('p')
    expect(records.map((pair) => [pair.id, pair.status])).toEqual([
      ['pair-1', 'done'],
      ['pair-2', 'running']
    ])
    expect(git(repo.path, 'branch', '--list', branch)).toBe('')
    expect(records[1]).toMatchObject({ slot: { id: 'hecaton-1' } })
    expect(await slots.slots(repo)).toMatchObject([{ id: 'hecaton-1', heldBy: 'pair-2' }])
  })

  /** A service whose issue list is `list`, read in full at `listedAt()`, that counts the refreshes after a merge. */
  function waitingOnMerge(listedAt: () => number | null): {
    list: Map<string, PairIssue>
    merged: string[]
  } {
    const merged: string[] = []
    const list = new Map(issues)
    list.set('o/app#2', issue(2, { openBlockers: ['o/app#3'] }))
    service = followed(
      new PairService({
        ...serviceOptions,
        issues: () => list,
        issuesListedAt: listedAt,
        onMerged: (projectId) => merged.push(projectId)
      }),
      eventCache
    )
    return { list, merged }
  }

  it('fetches the issue list again at once, and a pair waiting on the merged one waits while GitHub closes it (#117)', async () => {
    let listedAt: number | null = null
    const { merged } = waitingOnMerge(() => listedAt)
    await mergedPair()
    const mergedAt = clock
    expect(merged).toEqual(['p'])
    expect((await service.records('p'))[0]).toMatchObject({ status: 'merged', endedAt: mergedAt })

    // #3's pair merged, so #2 can still wait for it.
    clock += 1000
    expect(await service.start('p', 'o/app#2', false, true)).toMatchObject({
      queued: true,
      waitsFor: ['o/app#3']
    })
    // A list read just after the merge still has #3 open: GitHub has not closed it yet.
    listedAt = clock
    await service.reconcile('p')
    expect(
      (await service.records('p')).map(({ id, status, waitsFor }) => [id, status, waitsFor])
    ).toEqual([
      ['pair-1', 'done', null],
      ['pair-2', 'queued', ['o/app#3']]
    ])

    // A list read the grace after the merge still has #3 open: it was merged
    // without "Closes #3", and #2 leaves, as its row is flagged.
    clock = mergedAt + MERGED_ISSUE_CLOSES_WITHIN_MS
    listedAt = clock
    await service.reconcile('p')
    expect((await service.records('p')).find((pair) => pair.id === 'pair-2')).toMatchObject({
      status: 'failed',
      error: '#3 is still open, but no team works on it.'
    })
  })

  it('moves a pair waiting on the merged one on as soon as a list shows its issue closed (#117)', async () => {
    let listedAt: number | null = null
    const { list } = waitingOnMerge(() => listedAt)
    await mergedPair()
    clock += 1000
    await service.start('p', 'o/app#2', false, true)

    // GitHub closed #3 a little after the merge; the next fetch sees it.
    clock += 20_000
    listedAt = clock
    list.delete('o/app#3')
    list.set('o/app#2', issue(2))
    await service.reconcile('p')
    expect((await service.records('p')).map((pair) => [pair.id, pair.status])).toEqual([
      ['pair-1', 'done'],
      ['pair-2', 'running']
    ])
  })

  it('stops the sessions, frees the slot, deletes the merged branch and marks the pair done', async () => {
    const { branch } = await mergedPair()
    expect(sessionStatuses()).toEqual(['busy', 'busy'])
    await service.reconcile('p')

    expect(sessionStatuses()).toEqual([null, null])
    // Stopped, not removed: their conversations are kept.
    expect(runner.sessions).toHaveLength(2)
    expect(await slots.slots(repo)).toMatchObject([{ heldBy: null, branch: null }])
    expect(git(repo.path, 'branch', '--list', branch)).toBe('')
    expect((await service.records('p'))[0]).toMatchObject({ status: 'done', attention: null })
    expect((await events('pair-1')).filter((event) => event.line.type === 'cleaned')).toMatchObject(
      [{ line: { branch, branchDeleted: true } }]
    )

    // Done is done: nothing runs again.
    await service.reconcile('p')
    expect((await events('pair-1')).filter((event) => event.line.type === 'cleaned')).toHaveLength(
      1
    )
  })

  it("deletes its agents' name files in the clean-up, and keeps the names they gave themselves (#532)", async () => {
    await mergedPair()
    const agents = (await service.records('p'))[0]?.agents ?? []
    const files = agents.map((agent) => paths.chatNameFile(agent.nameKey ?? ''))
    mkdirSync(paths.chatNamesDir, { recursive: true })
    for (const file of files) writeFileSync(file, '{"name":"Retry backoff tests"}\n')
    const keyOf = (index: number): string => agents[index]?.nameKey ?? ''
    await service.namesRead(new Map([[keyOf(0), 'Retry backoff tests']]))
    await service.reconcile('p')

    expect((await service.records('p'))[0]).toMatchObject({ status: 'done' })
    expect(files.map((file) => existsSync(file))).toEqual([false, false])
    expect((await service.records('p'))[0]?.agents.map((agent) => agent.ownName)).toEqual([
      'Retry backoff tests',
      undefined
    ])
  })

  it('resumes a clean-up that was cut off halfway', async () => {
    const { branch } = await mergedPair()
    // The first stop fails, as if the app had quit in the middle.
    const stop = runner.stop.bind(runner)
    let failures = 1
    runner.stop = async (id: string) => {
      if (failures-- > 0) throw new Error('claude stop did not answer.')
      return stop(id)
    }
    await service.reconcile('p')
    expect((await service.records('p'))[0]).toMatchObject({
      status: 'merged',
      attention: {
        kind: 'cleanup-failed',
        message:
          'Cleaning up after the merge failed: claude stop did not answer. Fix it, and the app tries again.'
      }
    })
    expect(await slots.slots(repo)).toMatchObject([{ heldBy: 'pair-1' }])

    await service.reconcile('p')
    expect((await service.records('p'))[0]).toMatchObject({ status: 'done', attention: null })
    expect(sessionStatuses()).toEqual([null, null])
    expect(git(repo.path, 'branch', '--list', branch)).toBe('')
  })

  it('skips what is done already: sessions stopped and the slot released by hand', async () => {
    await mergedPair()
    for (const session of runner.sessions) await runner.stop(session.id)
    const stops = vi.spyOn(runner, 'stop')
    const [slot] = await slots.slots(repo)
    if (slot) await slots.release(slot, repo, { mergedHead: null })

    await service.reconcile('p')
    expect(stops).not.toHaveBeenCalled()
    expect((await service.records('p'))[0]?.status).toBe('done')
    expect((await events('pair-1')).filter((event) => event.line.type === 'cleaned')).toHaveLength(
      1
    )
  })

  it('keeps the branch when it has work the merged pull request did not have', async () => {
    const { branch, checkout } = await mergedPair()
    writeFileSync(join(checkout, 'later.txt'), 'later')
    git(checkout, 'add', 'later.txt')
    git(checkout, 'commit', '--quiet', '-m', 'Later')
    await service.reconcile('p')
    expect(git(repo.path, 'branch', '--list', branch)).toContain(branch)
    expect((await events('pair-1')).filter((event) => event.line.type === 'cleaned')).toMatchObject(
      [{ line: { branch, branchDeleted: false } }]
    )
    expect((await service.records('p'))[0]?.status).toBe('done')
  })

  describe("the repo's own folder after the merge (#578)", () => {
    const cleaned = async () =>
      (await events('pair-1')).filter((event) => event.line.type === 'cleaned')

    it('fast-forwards it to the merged default branch, and says so', async () => {
      const { checkout, head } = await mergedPair()
      // GitHub merged it: the default branch on origin has the work now.
      git(checkout, 'push', '--quiet', 'origin', 'HEAD:main')
      await service.reconcile('p')

      expect(git(repo.path, 'rev-parse', 'main')).toBe(head)
      expect(existsSync(join(repo.path, 'feature.txt'))).toBe(true)
      expect(await cleaned()).toMatchObject([
        { line: { folder: { repo: 'o/app', defaultBranch: 'main', updated: true } } }
      ])
    })

    it('leaves it on another branch as it is, says why, and still cleans up', async () => {
      git(repo.path, 'checkout', '--quiet', '-b', 'my-work')
      const { checkout } = await mergedPair()
      git(checkout, 'push', '--quiet', 'origin', 'HEAD:main')
      await service.reconcile('p')

      expect(git(repo.path, 'rev-parse', '--abbrev-ref', 'HEAD')).toBe('my-work')
      expect(existsSync(join(repo.path, 'feature.txt'))).toBe(false)
      expect(await cleaned()).toMatchObject([
        {
          line: {
            folder: {
              repo: 'o/app',
              defaultBranch: 'main',
              updated: false,
              reason: 'branch',
              branch: 'my-work'
            }
          }
        }
      ])
      expect((await service.records('p'))[0]).toMatchObject({ status: 'done', attention: null })
    })

    it('says nothing of it after a team in the main checkout, which is fast-forwarded as before', async () => {
      settings.firstPairUsesMainCheckout = true
      const { checkout, head } = await mergedPair()
      expect(checkout).toBe(repo.path)
      git(checkout, 'push', '--quiet', 'origin', 'HEAD:main')
      await service.reconcile('p')

      expect(git(repo.path, 'rev-parse', '--abbrev-ref', 'HEAD')).toBe('main')
      expect(git(repo.path, 'rev-parse', 'main')).toBe(head)
      expect(await cleaned()).toMatchObject([{ line: { folder: null } }])
    })
  })

  it('marks the repo red when its default branch fails after the merge, until a later run passes', async () => {
    await mergedPair()
    forge.pipelines.set('o/app', { status: 'failed', url: 'u' })
    clock += 31_000
    await service.reconcile('p')
    expect(service.redRepos('p')).toEqual(['o/app'])

    // Still red an hour later, while it has not passed.
    clock += 2 * 60 * 60_000
    await service.reconcile('p')
    expect(service.redRepos('p')).toEqual(['o/app'])

    forge.pipelines.set('o/app', { status: 'passed', url: 'u' })
    clock += 31_000
    await service.reconcile('p')
    expect(service.redRepos('p')).toEqual([])
  })
})

describe('PairService: auto-merge', () => {
  /** A pair whose pull request is open, checked and approved on its head commit. */
  async function approvedPair(): Promise<void> {
    await service.start('p', 'o/app#3')
    openPullRequest((await service.records('p'))[0]?.branch ?? '')
    greenChecks()
    await report('worker-1', 'pr-opened', { pr: 12, sha: 'aaa1111' })
    await service.reconcile('p')
    await report('reviewer-1', 'verdict', { verdict: 'approve', sha: 'aaa1111' })
  }

  const mergedEvents = async () =>
    (await events('pair-1')).filter((event) => event.line.type === 'merged')

  it('merges an approved, green pull request with no click, exactly once', async () => {
    settings.autoMerge = true
    await approvedPair()
    await service.reconcile('p')
    expect(forge.merged).toEqual([{ pr: 'o/app#12', method: 'squash', headSha: 'aaa1111' }])
    expect((await service.records('p'))[0]?.status).toBe('merged')
    expect(await mergedEvents()).toMatchObject([{ line: { pr: 12, via: 'auto' } }])

    clock += 120_000
    await service.reconcile('p')
    await service.reconcile('p')
    expect(forge.merged).toHaveLength(1)
  })

  it('waits for an open blocker, and merges once it closes', async () => {
    settings.autoMerge = true
    const blocked = (state: 'open' | 'closed') =>
      issues.set('o/app#3', {
        ...issue(3),
        blockers: [{ key: 'o/app#5', url: '', state, unreadable: false }]
      })
    blocked('open')
    try {
      await approvedPair()
      await service.reconcile('p')
      expect(forge.merged).toEqual([])
      expect(service.mergeView('p', 'pair-1')?.gates[2]).toMatchObject({
        open: false,
        reason: 'Blocked by o/app#5 (open).'
      })

      // The issue list shows the blocker closed: the gates are gathered again at once.
      blocked('closed')
      await service.reconcile('p')
      expect(forge.merged).toHaveLength(1)
    } finally {
      issues.set('o/app#3', issue(3))
    }
  })

  it.each([
    ['needs you', [['worker-1', 'needs-you', { question: 'Squash or not?' }]]],
    ['failed', [['worker-1', 'failed', { reason: 'No simulator' }]]],
    [
      'hit the round limit',
      [
        ['reviewer-1', 'verdict', { verdict: 'request-changes', sha: 'aaa1111' }],
        ['reviewer-1', 'verdict', { verdict: 'request-changes', sha: 'aaa1111' }],
        ['reviewer-1', 'verdict', { verdict: 'request-changes', sha: 'aaa1111' }],
        ['reviewer-1', 'verdict', { verdict: 'approve', sha: 'aaa1111' }]
      ]
    ]
  ] as [string, [string, string, Record<string, unknown>][]][])(
    'never merges a pair that %s',
    async (_, reports) => {
      settings.autoMerge = true
      await approvedPair()
      for (const [agent, type, fields] of reports) await report(agent, type, fields)
      await service.reconcile('p')
      await service.reconcile('p')
      expect(forge.merged).toEqual([])
    }
  )

  it('never merges a stopped pair', async () => {
    settings.autoMerge = true
    await approvedPair()
    await service.stop('p', 'pair-1')
    await service.reconcile('p')
    expect(forge.merged).toEqual([])
  })

  it("follows the pair's own switch: off by the project default, then on", async () => {
    await approvedPair()
    await service.reconcile('p')
    expect(forge.merged).toEqual([])
    expect(await service.setAutoMerge('p', 'pair-1', true)).toEqual({ changed: true })
    await service.reconcile('p')
    expect(forge.merged).toHaveLength(1)
    expect(await mergedEvents()).toMatchObject([{ line: { via: 'auto' } }])
  })

  it('tries again a minute after GitHub refused, and says why', async () => {
    settings.autoMerge = true
    await approvedPair()
    forge.mergeFailure = new ForgeError('unknown', 'Base branch was modified.')
    await service.reconcile('p')
    const tries = () => forge.calls.filter((call) => call.startsWith('merge')).length
    expect(tries()).toBe(1)
    expect(service.mergeView('p', 'pair-1')?.autoMergeProblem).toBe(
      'GitHub did not merge PR #12: Base branch was modified.'
    )
    clock += 30_000
    await service.reconcile('p')
    expect(tries()).toBe(1)

    forge.mergeFailure = null
    clock += 31_000
    await service.reconcile('p')
    expect(tries()).toBe(2)
    expect((await service.records('p'))[0]?.status).toBe('merged')
  })
})

describe('PairService: a switch per merge gate (#197)', () => {
  /** A pair whose pull request on aaa1111 is open, with the default branch green. */
  async function pullRequest(): Promise<void> {
    forge.pipelines.set('o/app', { status: 'passed', url: 'u' })
    await inReview()
  }
  const names = () => service.mergeView('p', 'pair-1')?.gates.map((gate) => gate.name)
  const asked = (method: string) => forge.calls.filter((call) => call.startsWith(method)).length

  it('applies a switch at once to a running pair, at the next reading of the gates', async () => {
    failingChecks()
    await pullRequest()
    await report('reviewer-1', 'verdict', { verdict: 'approve', sha: 'aaa1111' })
    await service.reconcile('p')
    expect(names()).toEqual(['approved', 'checks', 'blockers', 'main-healthy'])
    const checksRead = asked('getChecks')

    // Not 20 seconds later: the switch alone is a change of the gates' inputs.
    settings.gates = { ...settings.gates, checks: false }
    clock += 1_000
    await service.reconcile('p')
    expect(names()).toEqual(['approved', 'conflicts', 'blockers', 'main-healthy'])
    expect(service.mergeView('p', 'pair-1')?.gates[1]).toEqual({
      name: 'conflicts',
      label: 'Conflicts',
      open: true,
      reason: 'No conflicts with main.'
    })
    // The checks are not read, and not shown.
    expect(asked('getChecks')).toBe(checksRead)
    expect(service.mergeView('p', 'pair-1')?.pullRequest).toEqual({
      number: 12,
      url: 'https://github.com/o/app/pull/12',
      conflicts: 'none'
    })

    settings.gates = { ...settings.gates, checks: true }
    clock += 1_000
    await service.reconcile('p')
    expect(names()).toEqual(['approved', 'checks', 'blockers', 'main-healthy'])
  })

  it('Checks off: merges a pull request whose check failed, and never tells the worker to fix it', async () => {
    settings.gates = { ...settings.gates, checks: false }
    failingChecks()
    await pullRequest()
    const [record] = await service.records('p')
    const worker = record?.agents[0]?.sessionId ?? ''
    const reviewer = record?.agents[1]?.sessionId ?? ''
    await report('reviewer-1', 'verdict', { verdict: 'approve', sha: 'aaa1111' })
    runner.update(worker, { status: 'idle' })
    runner.update(reviewer, { status: 'idle' })
    await service.reconcile('p')
    runner.update(worker, { status: 'idle' })
    clock += 30_000
    await service.reconcile('p')
    expect(typed.map(({ line }) => line)).toEqual([
      'The reviewer posted a verdict on PR #12. Read it and continue.'
    ])
    expect(asked('getChecks')).toBe(0)
    expect(await service.merge('p', 'pair-1')).toEqual({ merged: true })
  })

  it('Checks off: a conflicting pull request still cannot merge, and the worker still hears of it', async () => {
    settings.gates = { ...settings.gates, checks: false }
    greenChecks()
    await pullRequest()
    const pr = forge.pullRequestInfo.get('o/app')?.[0]
    if (pr) pr.conflicts = 'conflicting'
    const [record] = await service.records('p')
    const worker = record?.agents[0]?.sessionId ?? ''
    const reviewer = record?.agents[1]?.sessionId ?? ''
    await report('reviewer-1', 'verdict', { verdict: 'approve', sha: 'aaa1111' })
    runner.update(worker, { status: 'idle' })
    runner.update(reviewer, { status: 'idle' })
    await service.reconcile('p')
    runner.update(worker, { status: 'idle' })
    clock += 30_000
    await service.reconcile('p')
    expect(typed.at(-1)?.line).toBe('PR #12 conflicts with main. Update your branch and push.')
    expect(await service.merge('p', 'pair-1')).toEqual({
      merged: false,
      reason: 'Not ready to merge. Conflicts: The pull request has conflicts.'
    })
    expect(forge.merged).toEqual([])
  })

  it('Checks off: a pull request with no checks is not held for five minutes', async () => {
    settings.gates = { ...settings.gates, checks: false }
    // No checks entry: the fake forge reports none at all.
    await pullRequest()
    await report('reviewer-1', 'verdict', { verdict: 'approve', sha: 'aaa1111' })
    await service.reconcile('p')
    expect(await service.merge('p', 'pair-1')).toEqual({ merged: true })
  })

  it('Approved off: auto-merge merges with no verdict, while the reviewer still reviews', async () => {
    settings.autoMerge = true
    settings.gates = { ...settings.gates, approved: false }
    greenChecks()
    await pullRequest()
    // The reviewer was started as usual.
    expect((await service.records('p'))[0]?.agents[1]?.sessionId).not.toBeNull()
    await service.reconcile('p')
    expect(forge.merged).toEqual([{ pr: 'o/app#12', method: 'squash', headSha: 'aaa1111' }])
    expect((await events('pair-1')).filter((event) => event.line.type === 'merged')).toMatchObject([
      { line: { via: 'auto' } }
    ])
  })

  it('Approved off: a change request does not stop the merge', async () => {
    settings.gates = { ...settings.gates, approved: false }
    greenChecks()
    await pullRequest()
    await report('reviewer-1', 'verdict', { verdict: 'request-changes', sha: 'aaa1111' })
    await service.reconcile('p')
    expect(names()).toEqual(['checks', 'blockers', 'main-healthy'])
    expect(await service.merge('p', 'pair-1')).toEqual({ merged: true })
  })

  it('Blockers off and Main healthy off: an open blocker and a failed default branch stop no merge', async () => {
    issues.set('o/app#3', {
      ...issue(3),
      blockers: [{ key: 'o/app#5', url: '', state: 'open', unreadable: false }]
    })
    try {
      greenChecks()
      await pullRequest()
      forge.pipelines.set('o/app', { status: 'failed', url: 'u' })
      await report('reviewer-1', 'verdict', { verdict: 'approve', sha: 'aaa1111' })
      await service.reconcile('p')
      expect(await service.merge('p', 'pair-1')).toMatchObject({ merged: false })

      settings.gates = { ...settings.gates, blockers: false, mainHealthy: false }
      expect(await service.merge('p', 'pair-1')).toEqual({ merged: true })
      expect(names()).toEqual(['approved', 'checks'])
    } finally {
      issues.set('o/app#3', issue(3))
    }
  })

  describe('a team where nobody gives approvals, with Approved on', () => {
    const YOURS = 'Nobody in this team gives approvals. Your click on Merge is the approval.'
    /** The worker alone: the project has its reviewer switched off (#198). */
    async function workerOnly(): Promise<void> {
      settings.rolesOn = { ...WORKER_AND_REVIEWER, reviewer: false }
      greenChecks()
      await pullRequest()
      expect((await service.records('p'))[0]?.agents.map((agent) => agent.role)).toEqual(['worker'])
    }

    it('shows the gate open with its text, and merges only when Merge is pressed', async () => {
      settings.autoMerge = true
      await workerOnly()
      // Its record says auto-merge is on: the app still never merges it by itself.
      expect((await service.records('p'))[0]?.autoMerge).toBe(true)
      clock += 60_000
      await service.reconcile('p')
      await service.reconcile('p')
      expect(forge.merged).toEqual([])
      expect(service.mergeView('p', 'pair-1')?.gates[0]).toEqual({
        name: 'approved',
        label: 'Approved',
        open: true,
        reason: YOURS
      })
      expect(await service.merge('p', 'pair-1')).toEqual({ merged: true })
      expect(
        (await events('pair-1')).filter((event) => event.line.type === 'merged')
      ).toMatchObject([{ line: { via: 'button' } }])
    })

    it('refuses to turn auto-merge on', async () => {
      await workerOnly()
      expect(await service.setAutoMerge('p', 'pair-1', true)).toEqual({
        changed: false,
        reason: 'No auto-merge: your click on Merge is the approval.'
      })
      expect((await service.records('p'))[0]?.autoMerge).toBe(false)
    })

    it('is the same with a review account set, whose reviews are not read', async () => {
      const tokenFile = join(base.path, 'review token')
      writeFileSync(tokenFile, 'not a real token')
      settings.reviewAccount = 'hansi-bot'
      settings.reviewTokenFile = tokenFile
      settings.autoMerge = true
      await workerOnly()
      await service.reconcile('p')
      expect(forge.merged).toEqual([])
      expect(service.mergeView('p', 'pair-1')?.gates[0]?.reason).toBe(YOURS)
      expect(asked('listReviews')).toBe(0)
      expect(await service.merge('p', 'pair-1')).toEqual({ merged: true })
    })

    it('merges by itself once the Approved gate is off', async () => {
      settings.autoMerge = true
      await workerOnly()
      settings.gates = { ...settings.gates, approved: false }
      await service.reconcile('p')
      expect(forge.merged).toHaveLength(1)
    })
  })
})

describe("PairService: a team that follows the project's roles (#198)", () => {
  const NOBODY = 'Nobody reviews this pull request.'
  const SOMEBODY = 'A reviewer reviews the pull request.'
  const workerBrief = () => readFileSync(paths.briefFile('p', 'pair-1', 'worker-1'), 'utf8')
  const typeOf = async (type: string) =>
    (await events('pair-1')).filter((event) => event.line.type === type)

  it("says in the worker's brief that a reviewer reviews, with the reviewer on", async () => {
    await service.start('p', 'o/app#3')
    expect(workerBrief()).toContain(SOMEBODY)
    expect(workerBrief()).not.toContain(NOBODY)
  })

  it('takes a worker alone from Start to a cleaned-up merge, with the reviewer off', async () => {
    settings.rolesOn = { ...WORKER_AND_REVIEWER, reviewer: false }
    expect(await service.start('p', 'o/app#3')).toEqual({ started: true, pairId: 'pair-1' })
    const record = (await service.records('p'))[0]
    expect(record?.assignment.roles.map(({ role }) => role)).toEqual(['worker'])
    expect(record?.agents.map((agent) => agent.id)).toEqual(['worker-1'])
    expect(runner.started.map((start) => start.name)).toEqual(['hecaton-p-3-worker'])
    expect(workerBrief()).toContain(NOBODY)
    expect(workerBrief()).not.toContain(SOMEBODY)

    // The worker commits, pushes and reports its pull request.
    const checkout = record?.slot?.path ?? ''
    const branch = record?.branch ?? ''
    writeFileSync(join(checkout, 'feature.txt'), 'work')
    git(checkout, 'add', 'feature.txt')
    git(checkout, 'commit', '--quiet', '-m', 'Work')
    const head = git(checkout, 'rev-parse', 'HEAD')
    openPullRequest(branch, head)
    greenChecks()
    await report('worker-1', 'pr-opened', { pr: 12, sha: head })
    await report('worker-1', 'waiting')
    runner.update(record?.agents[0]?.sessionId ?? '', { status: 'idle' })
    await service.reconcile('p')
    await service.reconcile('p')

    // Nobody is started, nothing is typed, and nothing needs you.
    expect(runner.started).toHaveLength(1)
    expect(await typeOf('reviewer-started')).toEqual([])
    expect(typed).toEqual([])
    expect((await service.records('p'))[0]?.attention).toBeNull()
    // Your click on Merge is the approval, so the app does not merge it by itself.
    expect(service.mergeView('p', 'pair-1')?.gates.every((gate) => gate.open)).toBe(true)
    expect(forge.merged).toEqual([])

    expect(await service.merge('p', 'pair-1')).toEqual({ merged: true })
    await service.reconcile('p')
    expect((await service.records('p'))[0]).toMatchObject({ status: 'done', attention: null })
    expect(runner.sessions.map((session) => session.status)).toEqual([null])
    expect(await slots.slots(repo)).toMatchObject([{ heldBy: null, branch: null }])
    expect(await typeOf('cleaned')).toMatchObject([{ line: { branch, branchDeleted: true } }])
  })

  it('hands failed checks to the worker alone at once, with no verdict to wait for', async () => {
    settings.rolesOn = { ...WORKER_AND_REVIEWER, reviewer: false }
    await service.start('p', 'o/app#3')
    openPullRequest((await service.records('p'))[0]?.branch ?? '')
    failingChecks()
    await report('worker-1', 'pr-opened', { pr: 12, sha: 'aaa1111' })
    await report('worker-1', 'waiting')
    const worker = (await service.records('p'))[0]?.agents[0]?.sessionId ?? ''
    runner.update(worker, { status: 'idle' })
    await service.reconcile('p')
    expect(typed).toEqual([
      { sessionId: worker, line: 'Checks failed on PR #12. Read them and fix.' }
    ])
    expect(runner.started).toHaveLength(1)
  })

  it('starts a removed worker again with the brief of its team', async () => {
    settings.rolesOn = { ...WORKER_AND_REVIEWER, reviewer: false }
    await service.start('p', 'o/app#3')
    const worker = (await service.records('p'))[0]?.agents[0]?.sessionId ?? ''
    await runner.remove(worker)
    clock += 60_000
    expect(await service.restart('p', 'pair-1', 'worker-1')).toEqual({
      restarted: true,
      how: 'started'
    })
    expect(workerBrief()).toContain(NOBODY)
  })

  it('keeps the reviewer of a pair that was running when the reviewer was switched off', async () => {
    await service.start('p', 'o/app#3')
    settings.rolesOn = { ...WORKER_AND_REVIEWER, reviewer: false }
    openPullRequest((await service.records('p'))[0]?.branch ?? '')
    await report('worker-1', 'pr-opened', { pr: 12, sha: 'aaa1111' })
    await service.reconcile('p')
    expect(runner.started.map((start) => start.name)).toEqual([
      'hecaton-p-3-worker',
      'hecaton-p-3-reviewer'
    ])
    expect(await typeOf('reviewer-started')).toMatchObject([{ line: { agent: 'reviewer-1' } }])
  })

  it('gives a queued issue the team of the moment it starts', async () => {
    await service.start('p', 'o/app#1')
    expect(await service.start('p', 'o/app#2')).toMatchObject({ queued: true, place: 1 })
    // Switched off while #2 waits in line.
    settings.rolesOn = { ...WORKER_AND_REVIEWER, reviewer: false }
    clock += 5000
    await service.stop('p', 'pair-1')
    await service.reconcile('p')
    const records = await service.records('p')
    expect(
      records.map((pair) => [pair.id, pair.status, pair.agents.map((agent) => agent.role)])
    ).toEqual([
      ['pair-1', 'stopped', ['worker', 'reviewer']],
      ['pair-2', 'running', ['worker']]
    ])
    expect(readFileSync(paths.briefFile('p', 'pair-2', 'worker-1'), 'utf8')).toContain(NOBODY)
  })
})

describe('PairService: after the app restarts', () => {
  it('reads the log again and delivers no hand-off a second time', async () => {
    const { worker: workerSession } = await inReview()
    await report('reviewer-1', 'verdict', { verdict: 'request-changes', sha: 'aaa1111' })
    runner.update(workerSession, { status: 'idle' })
    await service.reconcile('p')
    expect(typed).toHaveLength(1)

    // A new app run: a new service over the same data folder, reading the log from the start.
    runner.update(workerSession, { status: 'idle' })
    eventCache.clear()
    const again = followed(new PairService(serviceOptions), eventCache)
    await again.reconcile('p')
    await again.reconcile('p')
    expect(typed).toHaveLength(1)
    expect(runner.started).toHaveLength(2)
    expect((await again.records('p'))[0]).toMatchObject({ status: 'running' })
  })
})

describe('PairService: a pair started before #140', () => {
  const OLD = ['hecaton-p-app-3-worker', 'hecaton-p-app-3-reviewer']

  /**
   * A running pair whose record names its sessions in the form from before
   * #140, `hecaton-<project>-<repo>-<number>-<role>`, read by a new app run.
   */
  async function startedBefore(): Promise<void> {
    await service.start('p', 'o/app#3')
    const store = new PairStore(paths.pairsFile('p'))
    await store.load()
    const record = store.get('pair-1')
    if (!record) throw new Error('No pair-1')
    const agents = record.agents.map((agent, i) => ({ ...agent, sessionName: OLD[i] ?? '' }))
    await store.put({ ...record, agents })
    for (const agent of agents) {
      if (agent.sessionId) runner.update(agent.sessionId, { name: agent.sessionName })
    }
    eventCache.clear()
    service = followed(new PairService(serviceOptions), eventCache)
  }

  it('keeps its session names: the reviewer and a restart start with them', async () => {
    await startedBefore()
    openPullRequest((await service.records('p'))[0]?.branch ?? '')
    await report('worker-1', 'pr-opened', { pr: 12, sha: 'aaa1111' })
    await service.reconcile('p')
    expect(runner.sessions.map((session) => session.name)).toEqual(OLD)

    const [worker, reviewer] = (await service.records('p'))[0]?.agents ?? []
    await runner.remove(reviewer?.sessionId ?? '')
    expect(await service.restart('p', 'pair-1', 'reviewer-1')).toMatchObject({ how: 'started' })
    // Started again with its brief and the app's skills (#202).
    expect(runner.started.at(-1)).toMatchObject({ name: OLD[1], skillsDir: SKILLS })
    await runner.stop(worker?.sessionId ?? '')
    expect(await service.restart('p', 'pair-1', 'worker-1')).toMatchObject({ how: 'resumed' })
    expect(resumed).toEqual([worker?.sessionId])
    expect(runner.sessions.map((session) => session.name)).toEqual(OLD)
    expect((await service.records('p'))[0]?.agents.map((agent) => agent.sessionName)).toEqual(OLD)
  })

  it('stops its sessions when it is cleaned up after its merge', async () => {
    await startedBefore()
    const record = (await service.records('p'))[0]
    const checkout = record?.slot?.path ?? ''
    writeFileSync(join(checkout, 'feature.txt'), 'work')
    git(checkout, 'add', 'feature.txt')
    git(checkout, 'commit', '--quiet', '-m', 'Work')
    const head = git(checkout, 'rev-parse', 'HEAD')
    openPullRequest(record?.branch ?? '', head)
    greenChecks()
    await report('worker-1', 'pr-opened', { pr: 12, sha: head })
    await service.reconcile('p')
    await report('reviewer-1', 'verdict', { verdict: 'approve', sha: head })
    expect(await service.merge('p', 'pair-1')).toEqual({ merged: true })
    await service.reconcile('p')

    expect(runner.sessions.map(({ name, status }) => ({ name, status }))).toEqual(
      OLD.map((name) => ({ name, status: null }))
    )
    expect((await service.records('p'))[0]).toMatchObject({ status: 'done', attention: null })
  })
})

describe('PairService.restart', () => {
  it('resumes a stopped session by attaching to it', async () => {
    const { worker } = await inReview()
    await runner.stop(worker)
    expect(await service.restart('p', 'pair-1', 'worker-1')).toEqual({
      restarted: true,
      how: 'resumed'
    })
    expect(resumed).toEqual([worker])
    expect(runner.started).toHaveLength(2)
  })

  it('starts a removed session again, with its brief and a kickoff to continue', async () => {
    const { reviewer } = await inReview()
    await runner.remove(reviewer)
    clock += 60_000
    expect(await service.restart('p', 'pair-1', 'reviewer-1')).toEqual({
      restarted: true,
      how: 'started'
    })
    expect(runner.started[2]).toMatchObject({
      name: 'hecaton-p-3-reviewer',
      kickoff:
        'You were started again. Re-read issue o/app#3 and pull request #12, and continue from what is there. Your brief has the steps.',
      allowedTools: [`Bash(node ${SCRIPT} *)`, reads(), names()]
    })
    const record = (await service.records('p'))[0]
    expect(record?.agents[1]).toMatchObject({
      sessionId: runner.started.length ? expect.any(String) : null,
      startedAt: clock
    })
    expect(record?.agents[1]?.sessionId).not.toBe(reviewer)
    expect(readFileSync(paths.briefFile('p', 'pair-1', 'reviewer-1'), 'utf8')).toContain(
      `--agent reviewer-1 --role reviewer --token ${record?.agents[1]?.token}`
    )
    expect(
      (await events('pair-1')).filter((event) => event.line.type === 'restarted')
    ).toMatchObject([{ line: { agent: 'reviewer-1' } }])
  })

  it('refuses a running session, an agent never started, and a pair not running', async () => {
    await inReview()
    expect(await service.restart('p', 'pair-1', 'worker-1')).toEqual({
      restarted: false,
      reason: 'Its session is running.'
    })
    expect(await service.restart('p', 'pair-1', 'tester-1')).toEqual({
      restarted: false,
      reason: 'This agent has not been started yet.'
    })
    await service.stop('p', 'pair-1')
    expect(await service.restart('p', 'pair-1', 'worker-1')).toEqual({
      restarted: false,
      reason: 'This team is not running.'
    })
    expect(runner.started).toHaveLength(2)
  })
})

describe("PairService: a project's more skills for a role (#196)", () => {
  /** The brief file an agent of the pair was started with. */
  const brief = (agent: string): string =>
    readFileSync(paths.briefFile('p', 'pair-1', agent), 'utf8')
  /** The skills a loaded role's own file names, so the tests follow the role files. */
  const own = (role: string): string[] =>
    roles.find((candidate) => candidate.name === role)?.skills ?? []
  /** The skills an agent's brief names: its skills paragraph, or none without one. */
  const skillsIn = (agent: string): string[] => {
    const text = brief(agent)
    const at = text.indexOf('\n\n## Skills\n')
    if (at === -1) return []
    // Only the naming part comes after it (#532).
    const end = text.indexOf('\n\n## Your name\n', at)
    const paragraph = text.slice(at + 2, end === -1 ? undefined : end).trimEnd()
    const listed = /skills: (.*)\.\n/.exec(paragraph)?.[1] ?? ''
    const skills = [...listed.matchAll(/`([^`]+)`/g)].map((match) => match[1] ?? '')
    // The paragraph is the standard one.
    expect(paragraph).toBe(skillsParagraph(skills))
    return skills
  }

  it("ends each agent's brief with its own role's skills, then the project's, and the reviewer never gets the worker's", async () => {
    // The built-in roles' own skills (#203, #204): a change to them shows here.
    expect(own('worker')).toEqual(['hecaton:implementing'])
    expect(own('reviewer')).toEqual(['hecaton:reviewing'])
    settings.roleSkills = { worker: ['ui-components-preference'] }
    await inReview()
    expect(runner.started.map((start) => start.name)).toEqual([
      'hecaton-p-3-worker',
      'hecaton-p-3-reviewer'
    ])
    expect(skillsIn('worker-1')).toEqual([...own('worker'), 'ui-components-preference'])
    expect(skillsIn('reviewer-1')).toEqual(own('reviewer'))
    expect(brief('reviewer-1')).not.toContain('ui-components-preference')
  })

  it('gives the reviewer the more skills saved for the reviewer', async () => {
    settings.roleSkills = { worker: ['ui-components-preference'], reviewer: ['code-review'] }
    await inReview()
    expect(skillsIn('reviewer-1')).toEqual([...own('reviewer'), 'code-review'])
    expect(brief('reviewer-1')).not.toContain('ui-components-preference')
  })

  it("names only each role's own skills in a project with no more skills", async () => {
    await inReview()
    expect(skillsIn('worker-1')).toEqual(own('worker'))
    expect(skillsIn('reviewer-1')).toEqual(own('reviewer'))
  })

  it("starts a removed worker again with the project's skills as they are then", async () => {
    settings.roleSkills = { worker: ['ui-components-preference'] }
    const { worker } = await inReview()
    // A running agent keeps the brief it started with.
    settings.roleSkills = { worker: ['tdd'] }
    await service.reconcile('p')
    expect(skillsIn('worker-1')).toEqual([...own('worker'), 'ui-components-preference'])

    await runner.remove(worker)
    expect(await service.restart('p', 'pair-1', 'worker-1')).toEqual({
      restarted: true,
      how: 'started'
    })
    expect(runner.started.at(-1)?.name).toBe('hecaton-p-3-worker')
    expect(skillsIn('worker-1')).toEqual([...own('worker'), 'tdd'])
  })
})

describe("PairService: the wiki in a team's briefs (#214)", () => {
  const OTHER = {
    path: '/code/other',
    folder: 'other',
    owner: 'o',
    name: 'other',
    defaultBranch: 'main'
  }
  const OTHER_INDEX = join(OTHER.path, 'docs/wiki/index.md')
  /** The wiki indexes that are there, by full path. */
  let there: (path: string) => boolean
  /** The paths the service asked about. */
  let asked: string[]

  beforeEach(() => {
    there = () => false
    asked = []
    service = followed(
      new PairService({
        ...serviceOptions,
        // A project of two repos: the issue's, and another.
        project: () => ({ baseFolder: base.path, repos: [repo, OTHER], settings }),
        fileExists: async (path) => {
          asked.push(path)
          return there(path)
        }
      }),
      eventCache
    )
  })

  const brief = (agent: string): string =>
    readFileSync(paths.briefFile('p', 'pair-1', agent), 'utf8')
  const checkout = async (): Promise<string> => (await service.records('p'))[0]?.slot?.path ?? ''

  it("names the index in the team's checkout for the issue's repo, and in its own folder for another", async () => {
    there = (path) => path.endsWith(join(sep, 'docs', 'wiki', 'index.md'))
    await service.start('p', 'o/app#3')
    const slot = await checkout()
    expect(slot).not.toBe(repo.path)
    expect(asked).toEqual([join(slot, 'docs/wiki/index.md'), OTHER_INDEX])
    expect(brief('worker-1')).toContain(
      `\n\n${wikiParagraph([
        { repo: 'o/app', path: join(slot, 'docs/wiki/index.md') },
        { repo: 'o/other', path: OTHER_INDEX }
      ])}\n\n## Skills\n`
    )
  })

  it('says nothing about a wiki when no repo has one', async () => {
    await service.start('p', 'o/app#3')
    expect(asked).toHaveLength(2)
    expect(brief('worker-1')).not.toMatch(/wiki/i)
  })

  it('names only the indexes that are there, in the wiki folder of the settings', async () => {
    settings.wikiFolder = 'notes/kb'
    there = (path) => path === join(OTHER.path, 'notes/kb/index.md')
    await service.start('p', 'o/app#3')
    expect(asked).toEqual([
      join(await checkout(), 'notes/kb/index.md'),
      join(OTHER.path, 'notes/kb/index.md')
    ])
    expect(brief('worker-1')).toContain(
      wikiParagraph([{ repo: 'o/other', path: join(OTHER.path, 'notes/kb/index.md') }]) ?? ''
    )
  })

  it('gives the reviewer the paragraph too, and an agent started again the wiki as it is then', async () => {
    there = (path) => path === OTHER_INDEX
    await inReview()
    const other = wikiParagraph([{ repo: 'o/other', path: OTHER_INDEX }])
    expect(brief('reviewer-1')).toContain(other ?? '')

    // The issue's repo gets a wiki in the checkout; the worker is removed and started again.
    const slot = await checkout()
    there = (path) => path.endsWith(join(sep, 'docs', 'wiki', 'index.md'))
    const worker = (await service.records('p'))[0]?.agents[0]?.sessionId ?? ''
    await runner.remove(worker)
    expect(await service.restart('p', 'pair-1', 'worker-1')).toEqual({
      restarted: true,
      how: 'started'
    })
    expect(brief('worker-1')).toContain(
      wikiParagraph([
        { repo: 'o/app', path: join(slot, 'docs/wiki/index.md') },
        { repo: 'o/other', path: OTHER_INDEX }
      ]) ?? ''
    )
  })
})

describe('PairService: sign-offs (#215)', () => {
  const brief = (agent: string): string =>
    readFileSync(paths.briefFile('p', 'pair-1', agent), 'utf8')
  const token = async (agent: string): Promise<string> =>
    (await service.records('p'))[0]?.agents.find((candidate) => candidate.id === agent)?.token ?? ''

  it('asks neither the worker nor the reviewer for one with the librarian off', async () => {
    await inReview()
    expect(runner.started.map((start) => start.name)).toEqual([
      'hecaton-p-3-worker',
      'hecaton-p-3-reviewer'
    ])
    for (const agent of ['worker-1', 'reviewer-1']) {
      expect(brief(agent)).not.toContain('## Sign-off')
      expect(brief(agent)).not.toContain('signed-off')
    }
  })

  it('asks the worker and the reviewer, each for its own, with the librarian on', async () => {
    settings.rolesOn = { ...WORKER_AND_REVIEWER, librarian: true }
    await inReview()
    // The librarian waits for the approval and the sign-off (#217).
    expect(runner.started.map((start) => start.name)).toEqual([
      'hecaton-p-3-worker',
      'hecaton-p-3-reviewer'
    ])
    const worker = brief('worker-1')
    expect(worker).toContain('\n\n## Sign-off\n')
    expect(worker).toContain('<!-- hecaton:signoff role=worker -->')
    expect(worker).toContain(
      'When the app tells you of a verdict and the verdict approves the pull request'
    )
    expect(worker).toContain('gh pr comment <number> --repo o/app --body-file -')
    expect(worker).toContain(
      `--agent worker-1 --role worker --token ${await token('worker-1')} signed-off --pr <number>`
    )
    const reviewer = brief('reviewer-1')
    expect(reviewer).toContain('\n\n## Sign-off\n')
    expect(reviewer).toContain('<!-- hecaton:signoff role=reviewer -->')
    expect(reviewer).toContain('### Debt and nits')
    expect(reviewer).not.toContain('signed-off')
  })

  it('asks a worker whose team has no approval to sign off right after its pull request', async () => {
    settings.rolesOn = { ...WORKER_AND_REVIEWER, librarian: true, reviewer: false }
    await service.start('p', 'o/app#3')
    expect(brief('worker-1')).toContain(
      'Nobody in this team gives an approval, so none will come. Sign off right after you report the pull request in step 5'
    )
    expect(brief('worker-1')).not.toContain('When the app tells you of a verdict and the verdict')
  })

  it('writes each brief from the team as it started, whatever the switch says later (#217)', async () => {
    await service.start('p', 'o/app#3')
    expect(brief('worker-1')).not.toContain('## Sign-off')

    // Switched on after the start: the team has no librarian, so nobody is asked.
    settings.rolesOn = { ...WORKER_AND_REVIEWER, librarian: true }
    openPullRequest((await service.records('p'))[0]?.branch ?? '')
    await report('worker-1', 'pr-opened', { pr: 12, sha: 'aaa1111' })
    await service.reconcile('p')
    expect(brief('reviewer-1')).not.toContain('## Sign-off')
    const worker = (await service.records('p'))[0]?.agents[0]?.sessionId ?? ''
    await runner.remove(worker)
    expect(await service.restart('p', 'pair-1', 'worker-1')).toEqual({
      restarted: true,
      how: 'started'
    })
    expect(brief('worker-1')).not.toContain('## Sign-off')
  })

  it('keeps asking a team that started with the librarian, after it is switched off', async () => {
    settings.rolesOn = { ...WORKER_AND_REVIEWER, librarian: true }
    await service.start('p', 'o/app#3')
    settings.rolesOn = { ...WORKER_AND_REVIEWER, librarian: false }
    openPullRequest((await service.records('p'))[0]?.branch ?? '')
    await report('worker-1', 'pr-opened', { pr: 12, sha: 'aaa1111' })
    await service.reconcile('p')
    expect(brief('reviewer-1')).toContain('<!-- hecaton:signoff role=reviewer -->')
    await runner.remove((await service.records('p'))[0]?.agents[0]?.sessionId ?? '')
    await service.restart('p', 'pair-1', 'worker-1')
    expect(brief('worker-1')).toContain('<!-- hecaton:signoff role=worker -->')
    expect(brief('worker-1')).toContain('When the app tells you of a verdict')
  })
})

// #217: the after step. The librarian is started on an approved, signed-off
// pull request, its push goes to the reviewer, and the merge waits for it.
describe('PairService: the after step (#217)', () => {
  const brief = (agent: string): string =>
    readFileSync(paths.briefFile('p', 'pair-1', agent), 'utf8')
  const agents = async () => (await service.records('p'))[0]?.agents ?? []
  const sessionOf = async (id: string): Promise<string> =>
    (await agents()).find((agent) => agent.id === id)?.sessionId ?? ''
  const idle = async (...ids: string[]): Promise<void> => {
    for (const id of ids) runner.update(await sessionOf(id), { status: 'idle' })
  }
  /** Moves the pull request's head on GitHub, as a push does. */
  const headOnGitHub = async (sha: string): Promise<void> => {
    const [pr] = forge.pullRequestInfo.get('o/app') ?? []
    if (pr) forge.pullRequestInfo.set('o/app', [{ ...pr, headSha: sha }])
    clock += 30_000
  }

  /** The librarian on, the pull request approved, and the worker told of it. */
  async function approved(): Promise<void> {
    settings.rolesOn = { ...WORKER_AND_REVIEWER, librarian: true }
    greenChecks()
    await inReview()
    await report('reviewer-1', 'verdict', { verdict: 'approve', sha: 'aaa1111' })
    await report('reviewer-1', 'waiting')
    await idle('worker-1', 'reviewer-1')
    await service.reconcile('p')
  }

  it('has the librarian in the team from the start, not started until the sign-off', async () => {
    await approved()
    expect((await agents()).map((agent) => [agent.id, agent.sessionId !== null])).toEqual([
      ['worker-1', true],
      ['reviewer-1', true],
      ['librarian-1', false]
    ])
    expect(runner.started).toHaveLength(2)

    await report('worker-1', 'signed-off', { pr: 12 })
    await idle('worker-1')
    await service.reconcile('p')
    expect(runner.started.map((start) => start.name)).toEqual([
      'hecaton-p-3-worker',
      'hecaton-p-3-reviewer',
      'hecaton-p-3-librarian'
    ])
    const [, , librarian] = runner.started
    const record = (await service.records('p'))[0]
    const checkout = record?.slot?.path ?? ''
    expect(librarian).toMatchObject({
      cwd: repo.path,
      kickoff:
        'File what issue o/app#3 taught. Pull request #12 is approved and signed off. Your brief has the steps.',
      allowedTools: [`Bash(node ${SCRIPT} *)`, reads(), names()],
      skillsDir: SKILLS
    })
    const text = brief('librarian-1')
    expect(text).toContain(`- Pull request: #12, from \`${record?.branch}\``)
    expect(text).toContain(`- The wiki's folder: \`${join(checkout, 'docs', 'wiki')}\``)
    expect(text).toContain(`grep -F '"type":"needs-you"' ${quote(paths.eventLog('p', 'pair-1'))}`)
    expect(text).toContain(
      `--agent librarian-1 --role librarian --token ${(await agents())[2]?.token} filing`
    )
    expect(text).toContain('A reviewer reviews the pull request.')
    expect(text).not.toContain('## Sign-off')
    const started = (await events('pair-1')).find(
      (event) => event.kind === 'app' && event.line.type === 'after-step-started'
    )
    expect(started?.line).toMatchObject({ agent: 'librarian-1', pr: 12 })

    // Once per pull request.
    await idle('librarian-1')
    await service.reconcile('p')
    expect(runner.started).toHaveLength(3)
  })

  it('holds the merge until the librarian has pushed, then needs the approval of the new head', async () => {
    await approved()
    await report('worker-1', 'signed-off', { pr: 12 })
    await idle('worker-1')
    await service.reconcile('p')
    expect(service.mergeView('p', 'pair-1')?.hold).toEqual({
      role: 'librarian',
      reason: 'Waiting for the librarian.'
    })
    expect(service.mergeView('p', 'pair-1')?.gates.every((gate) => gate.open)).toBe(true)
    expect(await service.merge('p', 'pair-1')).toEqual({
      merged: false,
      reason: 'Not ready to merge. Waiting for the librarian.'
    })

    // Its push: handed to the reviewer, worded for the librarian, and no round.
    await report('librarian-1', 'filing')
    await headOnGitHub('ccc3333')
    await report('librarian-1', 'pr-updated', { pr: 12, sha: 'ccc3333' })
    await report('librarian-1', 'waiting')
    await idle('librarian-1')
    typed.length = 0
    await service.reconcile('p')
    expect(typed).toEqual([
      {
        sessionId: await sessionOf('reviewer-1'),
        line: 'The librarian pushed new commits to PR #12. Review the new head.'
      }
    ])
    expect(service.mergeView('p', 'pair-1')?.hold).toBeUndefined()
    expect(
      service.mergeView('p', 'pair-1')?.gates.find((gate) => gate.name === 'approved')?.open
    ).toBe(false)
    expect(await service.merge('p', 'pair-1')).toMatchObject({ merged: false })

    // Its verdict goes to the librarian, not to the worker.
    await report('reviewer-1', 'verdict', { verdict: 'approve', sha: 'ccc3333' })
    await report('reviewer-1', 'waiting')
    await idle('reviewer-1')
    typed.length = 0
    await service.reconcile('p')
    expect(typed).toEqual([
      {
        sessionId: await sessionOf('librarian-1'),
        line: 'The reviewer posted a verdict on PR #12. Read it and continue.'
      }
    ])
    expect(await service.merge('p', 'pair-1')).toEqual({ merged: true })
  })

  it('merges on the approval already there after nothing-to-file, also by auto-merge', async () => {
    settings.autoMerge = true
    await approved()
    await report('worker-1', 'signed-off', { pr: 12 })
    await idle('worker-1')
    await service.reconcile('p')
    expect(forge.merged).toEqual([])
    expect(service.mergeView('p', 'pair-1')?.hold?.reason).toBe('Waiting for the librarian.')

    await report('librarian-1', 'filing')
    await report('librarian-1', 'nothing-to-file')
    await idle('librarian-1')
    typed.length = 0
    await service.reconcile('p')
    expect(typed).toEqual([])
    expect(forge.merged).toHaveLength(1)
    expect((await service.records('p'))[0]?.status).toBe('merged')
  })

  it('stops the three sessions in the clean-up', async () => {
    await approved()
    await report('worker-1', 'signed-off', { pr: 12 })
    await idle('worker-1')
    await service.reconcile('p')
    await report('librarian-1', 'nothing-to-file')
    await idle('librarian-1')
    await service.reconcile('p')
    expect(await service.merge('p', 'pair-1')).toEqual({ merged: true })
    await service.reconcile('p')
    const sessions = await Promise.all(['worker-1', 'reviewer-1', 'librarian-1'].map(sessionOf))
    expect(sessions.every((id) => id !== '')).toBe(true)
    for (const id of sessions) {
      expect(runner.sessions.find((session) => session.id === id)?.status).toBeNull()
    }
  })

  it('starts the librarian on the sign-off in a team with the reviewer off, and hands its push to no one', async () => {
    settings.rolesOn = { ...WORKER_AND_REVIEWER, librarian: true, reviewer: false }
    greenChecks()
    await service.start('p', 'o/app#3')
    openPullRequest((await service.records('p'))[0]?.branch ?? '')
    await report('worker-1', 'pr-opened', { pr: 12, sha: 'aaa1111' })
    await report('worker-1', 'signed-off', { pr: 12 })
    await report('worker-1', 'waiting')
    await idle('worker-1')
    await service.reconcile('p')
    expect(runner.started.map((start) => start.name)).toEqual([
      'hecaton-p-3-worker',
      'hecaton-p-3-librarian'
    ])
    expect(runner.started[1]?.kickoff).toBe(
      'File what issue o/app#3 taught. Pull request #12 is signed off. Your brief has the steps.'
    )
    expect(brief('librarian-1')).toContain('Nobody reviews this pull request.')
    // Your click on Merge is the approval, once the librarian has reported.
    expect(await service.merge('p', 'pair-1')).toEqual({
      merged: false,
      reason: 'Not ready to merge. Waiting for the librarian.'
    })

    await headOnGitHub('ccc3333')
    await report('librarian-1', 'pr-updated', { pr: 12, sha: 'ccc3333' })
    await report('librarian-1', 'waiting')
    await idle('librarian-1')
    await service.reconcile('p')
    expect(typed).toEqual([])
    expect(await service.merge('p', 'pair-1')).toEqual({ merged: true })
  })

  it('says so when the librarian cannot be started, and tries again after a minute', async () => {
    await approved()
    await report('worker-1', 'signed-off', { pr: 12 })
    await idle('worker-1')
    runner.untrusted.add(repo.path)
    await service.reconcile('p')
    expect((await service.records('p'))[0]?.attention).toEqual({
      kind: 'start-failed',
      message: `Could not start the after step: ${new WorkspaceNotTrustedError(repo.path).message}. Trying again in a minute.`
    })

    runner.untrusted.clear()
    clock += 30_000
    await service.reconcile('p')
    expect(runner.started).toHaveLength(2)
    expect((await service.records('p'))[0]?.attention?.kind).toBe('start-failed')

    clock += 30_000
    await service.reconcile('p')
    expect(runner.started.at(-1)?.name).toBe('hecaton-p-3-librarian')
    expect((await service.records('p'))[0]?.attention).toBeNull()
  })

  it('gives a librarian started again its own brief, and refuses before a pull request', async () => {
    await approved()
    await report('worker-1', 'signed-off', { pr: 12 })
    await idle('worker-1')
    await service.reconcile('p')
    const before = brief('librarian-1')
    await runner.remove(await sessionOf('librarian-1'))
    expect(await service.restart('p', 'pair-1', 'librarian-1')).toEqual({
      restarted: true,
      how: 'started'
    })
    expect(runner.started.at(-1)?.kickoff).toBe(
      'You were started again. Re-read issue o/app#3 and pull request #12, and continue from what is there. Your brief has the steps.'
    )
    expect(brief('librarian-1')).toBe(before)
  })

  it('shows the team as stuck on the after step when the librarian stops without a report', async () => {
    serviceOptions.stuckAfterMs = 60_000
    service = followed(new PairService(serviceOptions), eventCache)
    // The app stamps its own events with the real time: this test's clock starts there.
    clock = Date.now()
    await approved()
    // Before the librarian starts, it is not at work, and the team waits for its start.
    await report('worker-1', 'signed-off', { pr: 12 })
    await idle('worker-1')
    await service.reconcile('p')
    // It stops before its first report. One that reported `filing` and
    // stopped owes a report, and is told to continue first (#518).
    await idle('librarian-1')
    clock += 30_000
    await service.reconcile('p')
    expect(service.mergeView('p', 'pair-1')?.stuck).toBeUndefined()

    clock += 61_000
    await service.reconcile('p')
    expect(service.mergeView('p', 'pair-1')?.stuck).toMatchObject({
      gate: 'after-step',
      label: 'After step',
      reason: 'Waiting for the librarian.'
    })
  })

  it('starts nothing with the librarian off, and merges as before', async () => {
    greenChecks()
    await inReview()
    await report('reviewer-1', 'verdict', { verdict: 'approve', sha: 'aaa1111' })
    await idle('worker-1', 'reviewer-1')
    await service.reconcile('p')
    expect((await agents()).map((agent) => agent.id)).toEqual(['worker-1', 'reviewer-1'])
    expect(service.mergeView('p', 'pair-1')?.hold).toBeUndefined()
    expect(await service.merge('p', 'pair-1')).toEqual({ merged: true })
    expect(runner.started).toHaveLength(2)
  })

  describe('a conflict goes to the role that wrote the conflicting files (#218)', () => {
    const USUAL = 'PR #12 conflicts with main. Update your branch and push.'
    /** Approved and signed off; the librarian pushed ccc3333, approved too. Everyone is idle. */
    async function filed(): Promise<void> {
      await approved()
      await report('worker-1', 'signed-off', { pr: 12 })
      await idle('worker-1')
      await service.reconcile('p')
      await report('librarian-1', 'filing')
      await headOnGitHub('ccc3333')
      await report('librarian-1', 'pr-updated', { pr: 12, sha: 'ccc3333' })
      await report('librarian-1', 'waiting')
      await idle('librarian-1')
      await service.reconcile('p')
      await report('reviewer-1', 'verdict', { verdict: 'approve', sha: 'ccc3333' })
      await report('reviewer-1', 'waiting')
      await idle('reviewer-1')
      await service.reconcile('p')
      await idle('librarian-1')
      typed.length = 0
    }
    /** What GitHub says about the pull request's conflicts. */
    const conflicts = (value: 'none' | 'conflicting'): void => {
      const [pr] = forge.pullRequestInfo.get('o/app') ?? []
      if (pr) forge.pullRequestInfo.set('o/app', [{ ...pr, conflicts: value }])
      clock += 30_000
    }
    const lastEvent = async () => (await events('pair-1')).at(-1)?.line

    it('hands a conflict in a wiki page alone to the librarian, and the worker gets no line', async () => {
      await filed()
      trialMergeFinds = { files: ['docs/wiki/pairs.md'] }
      conflicts('conflicting')
      await service.reconcile('p')
      // In the repo's own folder, for the head GitHub shows.
      expect(trialMerges).toEqual([{ repoPath: repo.path, defaultBranch: 'main', head: 'ccc3333' }])
      expect(typed).toEqual([
        {
          sessionId: await sessionOf('librarian-1'),
          line: 'PR #12 conflicts with main in the docs. Update the branch and push.'
        }
      ])
      expect(await lastEvent()).toMatchObject({
        type: 'handoff-delivered',
        source: 'app conflict 12 ccc3333',
        to: 'librarian-1',
        conflict: 'docs'
      })
      // Once per head commit: no second trial merge, and no second line.
      await idle('librarian-1')
      clock += 30_000
      await service.reconcile('p')
      expect(trialMerges).toHaveLength(1)
      expect(typed).toHaveLength(1)
    })

    it("hands a conflict in code alone to the worker with today's line", async () => {
      await filed()
      trialMergeFinds = { files: ['src/app.ts'] }
      conflicts('conflicting')
      await service.reconcile('p')
      expect(typed).toEqual([{ sessionId: await sessionOf('worker-1'), line: USUAL }])
      expect(await lastEvent()).toMatchObject({ to: 'worker-1', conflict: 'code' })
    })

    it('hands a conflict in both to the worker, then the redo to the librarian once its push is approved, and holds the merge until the librarian reports', async () => {
      await filed()
      trialMergeFinds = { files: ['docs/wiki/pairs.md', 'src/app.ts'] }
      conflicts('conflicting')
      await service.reconcile('p')
      const worker = await sessionOf('worker-1')
      expect(typed).toEqual([
        {
          sessionId: worker,
          line: "PR #12 conflicts with main in code and in docs. Update your branch, take main's side of the docs, and push."
        }
      ])
      expect(await lastEvent()).toMatchObject({ to: 'worker-1', conflict: 'both' })

      // The worker's merge, handed to the reviewer as usual. The merge waits for the librarian.
      await report('worker-1', 'implementing')
      await headOnGitHub('ddd4444')
      conflicts('none')
      await report('worker-1', 'pr-updated', { pr: 12, sha: 'ddd4444' })
      await report('worker-1', 'waiting')
      await idle('worker-1')
      typed.length = 0
      await service.reconcile('p')
      expect(typed).toEqual([
        {
          sessionId: await sessionOf('reviewer-1'),
          line: 'The worker pushed new commits to PR #12. Review the new head.'
        }
      ])
      expect(service.mergeView('p', 'pair-1')?.hold).toEqual({
        role: 'librarian',
        reason: 'Waiting for the librarian.'
      })

      // Approved: the verdict goes to the worker, who pushed it, and then the redo to the librarian.
      await report('reviewer-1', 'verdict', { verdict: 'approve', sha: 'ddd4444' })
      await report('reviewer-1', 'waiting')
      await idle('reviewer-1')
      typed.length = 0
      await service.reconcile('p')
      expect(typed).toEqual([
        {
          sessionId: worker,
          line: 'The reviewer posted a verdict on PR #12. Read it and continue.'
        }
      ])
      expect(await service.merge('p', 'pair-1')).toEqual({
        merged: false,
        reason: 'Not ready to merge. Waiting for the librarian.'
      })
      await idle('worker-1')
      await service.reconcile('p')
      expect(typed.at(-1)).toEqual({
        sessionId: await sessionOf('librarian-1'),
        line: 'PR #12 was updated from main, and your changes to the docs were dropped where they conflicted. Redo them on the new head and push.'
      })
      expect(await lastEvent()).toMatchObject({
        source: 'app docs-redo 12 ccc3333',
        to: 'librarian-1'
      })
      expect(service.mergeView('p', 'pair-1')?.hold).toBeDefined()

      // Nothing was lost: once it says so, the approval there merges.
      await report('librarian-1', 'filing')
      await report('librarian-1', 'nothing-to-file')
      await idle('librarian-1')
      await service.reconcile('p')
      expect(service.mergeView('p', 'pair-1')?.hold).toBeUndefined()
      expect(await service.merge('p', 'pair-1')).toEqual({ merged: true })
    })

    it("hands a conflict before the librarian's push to the worker with today's line, and runs no trial merge", async () => {
      await approved()
      await idle('worker-1')
      typed.length = 0
      conflicts('conflicting')
      await service.reconcile('p')
      expect(typed).toEqual([{ sessionId: await sessionOf('worker-1'), line: USUAL }])
      expect(trialMerges).toEqual([])
    })

    it("tells the worker with today's line when the trial merge cannot be done, and the app's log says why", async () => {
      const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})
      try {
        await filed()
        trialMergeFinds = { error: 'git merge-tree exited with code 129' }
        conflicts('conflicting')
        await service.reconcile('p')
        expect(typed).toEqual([{ sessionId: await sessionOf('worker-1'), line: USUAL }])
        const why = 'The trial merge could not be done: git merge-tree exited with code 129'
        expect(await lastEvent()).toMatchObject({ to: 'worker-1', conflict: 'code', why })
        expect(warn).toHaveBeenCalledWith(`o/app#3: ${why} worker-1 was told with the usual line.`)
      } finally {
        warn.mockRestore()
      }
    })
  })
})

describe('PairService: models (#39) and efforts (#103)', () => {
  it("starts each agent on the project's model for its role, and the default with none", async () => {
    settings.roleModels = { reviewer: 'opus' }
    await inReview()
    expect(runner.started.map((start) => start.model)).toEqual([undefined, 'opus'])
    const record = (await service.records('p'))[0]
    expect(record?.assignment.roles).toEqual([
      { role: 'worker', model: null, effort: null },
      { role: 'reviewer', model: 'opus', effort: null }
    ])
    expect(record?.agents.map((agent) => agent.model)).toEqual([null, 'opus'])
  })

  it("starts each agent at the project's effort for its role, with no --effort for the default", async () => {
    settings.roleEfforts = { worker: 'high' }
    await inReview()
    expect(runner.started.map((start) => start.effort)).toEqual(['high', undefined])
    const record = (await service.records('p'))[0]
    expect(record?.assignment.roles).toEqual([
      { role: 'worker', model: null, effort: 'high' },
      { role: 'reviewer', model: null, effort: null }
    ])
    expect(record?.agents.map((agent) => agent.effort)).toEqual(['high', null])
  })

  it('restarts an idle agent at another effort, keeps its model, and writes both in the event', async () => {
    settings.roleModels = { worker: 'opus' }
    const { worker } = await inReview()
    runner.update(worker, { status: 'idle' })
    const result = await service.restartOnModel('p', 'pair-1', 'worker-1', {
      model: 'opus',
      effort: 'low'
    })
    expect(result).toMatchObject({ result: 'restarted' })
    expect(runner.started.at(-1)).toMatchObject({
      resume: `${worker}-uuid`,
      model: 'opus',
      effort: 'low'
    })
    expect((await service.records('p'))[0]?.agents[0]).toMatchObject({
      model: 'opus',
      effort: 'low'
    })
    expect(
      (await events('pair-1')).filter((event) => event.line.type === 'model-changed')
    ).toMatchObject([{ line: { agent: 'worker-1', model: 'opus', effort: 'low' } }])
  })

  it('restarts an idle agent on another model, on the same conversation, with its brief', async () => {
    const { worker } = await inReview()
    runner.update(worker, { status: 'idle' })
    clock += 1_000
    const result = await service.restartOnModel('p', 'pair-1', 'worker-1', {
      model: 'sonnet',
      effort: null
    })
    const restarted = runner.sessions.find((session) => session.name === 'hecaton-p-3-worker')
    expect(result).toEqual({ result: 'restarted', sessionId: restarted?.id })
    expect(runner.started.at(-1)).toEqual({
      name: 'hecaton-p-3-worker',
      cwd: runner.started[0]?.cwd,
      resume: `${worker}-uuid`,
      briefFile: paths.briefFile('p', 'pair-1', 'worker-1'),
      // Given again: --resume does not keep the app's skills (#202).
      skillsDir: SKILLS,
      allowedTools: [`Bash(node ${SCRIPT} *)`, reads(), names()],
      // Guarded on its new start too (#300).
      editGuard: guardCommandLine(
        { kind: 'node', script: SCRIPT },
        {
          log: paths.eventLog('p', 'pair-1'),
          agent: 'worker-1',
          checkout: (await service.records('p'))[0]?.slot?.path ?? null
        }
      ),
      model: 'sonnet'
    })
    // The old session is gone from the list; the record names the new one and its model.
    expect(runner.sessions.some((session) => session.id === worker)).toBe(false)
    expect((await service.records('p'))[0]?.agents[0]).toMatchObject({
      sessionId: restarted?.id,
      model: 'sonnet',
      startedAt: clock
    })
    expect(
      (await events('pair-1')).filter((event) => event.line.type === 'model-changed')
    ).toMatchObject([{ line: { agent: 'worker-1', model: 'sonnet', effort: null } }])
  })

  it('starts an agent with no conversation yet again without --resume, with its brief (#573)', async () => {
    const { worker } = await inReview()
    runner.update(worker, { status: 'idle' })
    // Claude Code writes a conversation with its first message: there is none to resume.
    runner.conversations.set(worker, null)
    const result = await service.restartOnModel('p', 'pair-1', 'worker-1', {
      model: 'fable',
      effort: 'xhigh'
    })
    const restarted = runner.sessions.find((session) => session.name === 'hecaton-p-3-worker')
    expect(result).toEqual({ result: 'restarted', sessionId: restarted?.id })
    expect(runner.started.at(-1)).not.toHaveProperty('resume')
    expect(runner.started.at(-1)).toMatchObject({
      name: 'hecaton-p-3-worker',
      briefFile: paths.briefFile('p', 'pair-1', 'worker-1'),
      skillsDir: SKILLS,
      model: 'fable',
      effort: 'xhigh'
    })
    expect(runner.started.at(-1)?.kickoff).toBeUndefined()
    expect(runner.sessions.some((session) => session.id === worker)).toBe(false)
    expect((await service.records('p'))[0]?.agents[0]).toMatchObject({
      sessionId: restarted?.id,
      model: 'fable',
      effort: 'xhigh'
    })
  })

  it('restarts an agent with no message since its last restart on the conversation it was copied from (#573)', async () => {
    const { worker } = await inReview()
    runner.update(worker, { status: 'idle' })
    await service.restartOnModel('p', 'pair-1', 'worker-1', { model: 'opus', effort: null })
    const copy = (await service.records('p'))[0]?.agents[0]?.sessionId ?? ''
    runner.conversations.set(copy, `${worker}-uuid`)
    await service.restartOnModel('p', 'pair-1', 'worker-1', { model: 'sonnet', effort: null })
    expect(runner.started.at(-1)).toMatchObject({ resume: `${worker}-uuid`, model: 'sonnet' })
  })

  it('leaves the agent running when it cannot tell whether it has a conversation (#573)', async () => {
    const { worker } = await inReview()
    runner.update(worker, { status: 'idle' })
    runner.conversations.set(worker, new Error('Could not read its job state'))
    expect(
      await service.restartOnModel('p', 'pair-1', 'worker-1', { model: 'opus', effort: null })
    ).toEqual({ result: 'refused', reason: 'Could not read its job state' })
    expect(runner.sessions.find((session) => session.id === worker)?.status).toBe('idle')
    expect(runner.started).toHaveLength(2)
    expect((await service.records('p'))[0]?.agents[0]?.sessionId).toBe(worker)
  })

  it('leaves a busy or waiting agent alone, and refuses a gone one', async () => {
    const opus = { model: 'opus', effort: null }
    const { worker, reviewer } = await inReview()
    runner.update(worker, { status: 'busy' })
    expect(await service.restartOnModel('p', 'pair-1', 'worker-1', opus)).toEqual({
      result: 'not-idle'
    })
    runner.update(reviewer, { status: 'waiting', waitingFor: 'permission prompt' })
    expect(await service.restartOnModel('p', 'pair-1', 'reviewer-1', opus)).toEqual({
      result: 'not-idle'
    })
    expect(runner.sessions.map((session) => session.status)).toEqual(['busy', 'waiting'])
    expect(typed).toEqual([])
    await runner.remove(worker)
    expect(await service.restartOnModel('p', 'pair-1', 'worker-1', opus)).toEqual({
      result: 'refused',
      reason: 'Its session is gone. Restart it first.'
    })
    expect(runner.started).toHaveLength(2)
  })
})

describe('PairService: a pull request with no checks at all (decided on #20)', () => {
  it('merges it only five minutes after its head was first seen, by the button or automatically', async () => {
    await service.start('p', 'o/app#3')
    openPullRequest((await service.records('p'))[0]?.branch ?? '')
    // No checks entry: the fake forge reports none at all.
    forge.pipelines.set('o/app', { status: 'passed', url: 'u' })
    await report('worker-1', 'pr-opened', { pr: 12, sha: 'aaa1111' })
    await service.reconcile('p')
    const seen = clock
    await report('reviewer-1', 'verdict', { verdict: 'approve', sha: 'aaa1111' })
    await service.reconcile('p')

    const waiting = `Not ready to merge. Checks: No checks have reported on the head commit yet. Waiting until ${clockTime(seen + NO_CHECKS_WAIT_MS)}.`
    expect(await service.merge('p', 'pair-1')).toEqual({ merged: false, reason: waiting })

    // Auto-merge on: still nothing within the five minutes.
    expect(await service.setAutoMerge('p', 'pair-1', true)).toEqual({ changed: true })
    clock = seen + NO_CHECKS_WAIT_MS - 30_000
    await service.reconcile('p')
    expect(forge.merged).toEqual([])

    clock = seen + NO_CHECKS_WAIT_MS + 1_000
    await service.reconcile('p')
    expect(forge.merged).toEqual([{ pr: 'o/app#12', method: 'squash', headSha: 'aaa1111' }])
  })
})

describe('PairService: when the pull request cannot merge (#88)', () => {
  /** A pair whose pull request on aaa1111 is approved, with the hand-off read by the worker. */
  async function approved(): Promise<{ worker: string; reviewer: string }> {
    await service.start('p', 'o/app#3')
    openPullRequest((await service.records('p'))[0]?.branch ?? '')
    forge.pipelines.set('o/app', { status: 'passed', url: 'u' })
    forge.checks.set('o/app#12', {
      summary: 'running',
      requiredOnly: true,
      checks: [{ name: 'e2e', bucket: 'pending' }]
    })
    await report('worker-1', 'pr-opened', { pr: 12, sha: 'aaa1111' })
    await report('worker-1', 'waiting')
    await service.reconcile('p')
    const [record] = await service.records('p')
    const worker = record?.agents[0]?.sessionId ?? ''
    const reviewer = record?.agents[1]?.sessionId ?? ''
    await report('reviewer-1', 'verdict', { verdict: 'approve', sha: 'aaa1111' })
    await report('reviewer-1', 'waiting')
    runner.update(worker, { status: 'idle' })
    runner.update(reviewer, { status: 'idle' })
    await service.reconcile('p')
    expect(typed.map(({ line }) => line)).toEqual([
      'The reviewer posted a verdict on PR #12. Read it and continue.'
    ])
    // The worker reads the approval and stops, as its role says.
    runner.update(worker, { status: 'idle' })
    return { worker, reviewer }
  }

  it('tells the worker once when the checks on the approved head fail', async () => {
    const { worker } = await approved()
    clock += 30_000
    await service.reconcile('p')
    expect(typed).toHaveLength(1)

    failingChecks()
    clock += 30_000
    await service.reconcile('p')
    expect(typed.at(-1)).toEqual({
      sessionId: worker,
      line: 'Checks failed on PR #12. Read them and fix.'
    })
    expect((await events('pair-1')).at(-1)?.line).toMatchObject({
      type: 'handoff-delivered',
      source: 'app checks-failed 12 aaa1111',
      to: 'worker-1'
    })

    // Once per head commit.
    runner.update(worker, { status: 'idle' })
    clock += 30_000
    await service.reconcile('p')
    await service.reconcile('p')
    expect(typed).toHaveLength(2)
  })

  it('shows a pair as stuck once a gate has been closed for a few minutes with nobody acting', async () => {
    serviceOptions.stuckAfterMs = 60_000
    service = followed(new PairService(serviceOptions), eventCache)
    // The app stamps its own events with the real time: this test's clock starts
    // there, and catches up with the time the approval took (#582).
    clock = Date.now()
    await approved()
    clock = Math.max(clock, Date.now())
    const url = 'https://github.com/o/app/actions/runs/42'
    forge.checks.set('o/app#12', {
      summary: 'passed',
      requiredOnly: true,
      checks: [{ name: 'e2e', bucket: 'pass' }]
    })
    forge.pipelines.set('o/app', { status: 'failed', url })
    clock += 30_000
    await service.reconcile('p')
    expect(service.mergeView('p', 'pair-1')?.stuck).toBeUndefined()

    clock += 61_000
    await service.reconcile('p')
    expect(service.mergeView('p', 'pair-1')?.stuck).toMatchObject({
      gate: 'main-healthy',
      reason: 'The latest run on main failed.',
      link: url
    })
    // No hand-off for it: nobody in the pair can fix the default branch.
    expect(typed).toHaveLength(1)

    // An agent at work is someone acting on it.
    const [record] = await service.records('p')
    runner.update(record?.agents[0]?.sessionId ?? '', { status: 'busy' })
    await service.reconcile('p')
    expect(service.mergeView('p', 'pair-1')?.stuck).toBeUndefined()
  })
})

describe('PairService.clarify (#206)', () => {
  let planned: string[]

  beforeEach(() => {
    settings.rolesOn = { ...WORKER_AND_REVIEWER, planner: true }
    planned = []
    service = followed(
      new PairService({ ...serviceOptions, onPlanned: (projectId) => planned.push(projectId) }),
      eventCache
    )
  })

  it('starts a team of one planner in the base folder, with no checkout, branch or pull request', async () => {
    const result = await service.clarify('p', 'o/app#3')
    expect(result).toEqual({ started: true, pairId: 'pair-1', sessionId: expect.any(String) })

    const [record] = await service.records('p')
    expect(record).toMatchObject({
      id: 'pair-1',
      issueKey: 'o/app#3',
      status: 'running',
      assignment: { roles: [{ role: 'planner' }], checkout: 'none' },
      slot: null,
      branch: null,
      autoMerge: false
    })
    expect(record?.agents.map(({ id, role, sessionName }) => ({ id, role, sessionName }))).toEqual([
      { id: 'planner-1', role: 'planner', sessionName: 'hecaton-p-3-planner' }
    ])
    expect(record?.agents[0]?.token).toMatch(/^[0-9a-f]{32}$/)
    expect(record?.agents[0]?.sessionId).toBe(result.started ? result.sessionId : null)
    // No slot is taken: it reads the repo's own folder and changes no files.
    expect(await slots.slots(repo)).toEqual([])

    expect(JSON.parse(readFileSync(paths.eventLog('p', 'pair-1'), 'utf8'))).toMatchObject({
      by: 'app',
      type: 'started',
      issue: 'o/app#3',
      agents: ['planner-1']
    })
    expect(runner.started).toHaveLength(1)
    const started = runner.started[0]
    expect(started).toMatchObject({
      name: 'hecaton-p-3-planner',
      cwd: repo.path,
      kickoff: 'Clarify issue o/app#3 with the human. Your brief has the steps.',
      allowedTools: [`Bash(node ${SCRIPT} *)`, reads(), names()],
      skillsDir: SKILLS
    })
    const brief = readFileSync(started?.briefFile ?? '', 'utf8')
    expect(brief).toContain(`--agent planner-1 --role planner --token ${record?.agents[0]?.token}`)
    expect(brief).toContain('o/app#3')
    expect(brief).toContain(`\`${repo.path}\``)
  })

  it('puts the planner on the model and effort the project gives the role', async () => {
    settings.roleModels = { planner: 'sonnet' }
    settings.roleEfforts = { planner: 'low' }
    await service.clarify('p', 'o/app#3')
    expect((await service.records('p'))[0]?.agents[0]).toMatchObject({
      model: 'sonnet',
      effort: 'low'
    })
    expect(runner.started[0]).toMatchObject({ model: 'sonnet', effort: 'low' })
  })

  it('takes no place under Pairs at once, and is never queued', async () => {
    expect(await service.start('p', 'o/app#1')).toEqual({ started: true, pairId: 'pair-1' })
    expect(await service.clarify('p', 'o/app#3')).toMatchObject({ started: true, pairId: 'pair-2' })
    // The one place is the pair's: the next start queues, the planner did not take it.
    expect(await service.start('p', 'o/app#2')).toMatchObject({ started: false, queued: true })
    expect((await service.records('p')).map((pair) => [pair.issueKey, pair.status])).toEqual([
      ['o/app#1', 'running'],
      ['o/app#3', 'running'],
      ['o/app#2', 'queued']
    ])
  })

  it('starts on a blocked issue, with no Start anyway', async () => {
    issues.set('o/app#3', issue(3, { openBlockers: ['o/app#9'] }))
    try {
      expect(await service.clarify('p', 'o/app#3')).toMatchObject({ started: true })
    } finally {
      issues.set('o/app#3', issue(3))
    }
  })

  it('refuses an issue not in the list, one a team works on, and one that is queued', async () => {
    expect(await service.clarify('p', 'o/app#77')).toEqual({
      started: false,
      reason: 'o/app#77 is not in the issue list. Refresh it and try again.'
    })
    await service.start('p', 'o/app#1')
    expect(await service.clarify('p', 'o/app#1')).toEqual({
      started: false,
      reason: 'A team is already working on o/app#1.'
    })
    await service.start('p', 'o/app#2')
    expect(await service.clarify('p', 'o/app#2')).toEqual({
      started: false,
      reason: '#2 is queued. Remove it from the queue first.'
    })
    await service.clarify('p', 'o/app#3')
    expect(await service.clarify('p', 'o/app#3')).toEqual({
      started: false,
      reason: 'A team is already working on o/app#3.'
    })
    // And Start on the issue the planner works on.
    expect(await service.start('p', 'o/app#3')).toEqual({
      started: false,
      reason: 'A team is already working on o/app#3.'
    })
    expect(runner.started.map((start) => start.name)).toEqual([
      'hecaton-p-1-worker',
      'hecaton-p-3-planner'
    ])
  })

  it('starts one team for two clicks at once', async () => {
    const [first, second] = await Promise.all([
      service.clarify('p', 'o/app#3'),
      service.clarify('p', 'o/app#3')
    ])
    expect(first).toMatchObject({ started: true })
    expect(second).toEqual({ started: false, reason: 'A team is already working on o/app#3.' })
    expect(runner.started).toHaveLength(1)
  })

  it('refuses when the project has no role at the before step on', async () => {
    settings.rolesOn = { ...WORKER_AND_REVIEWER }
    expect(await service.clarify('p', 'o/app#3')).toEqual({
      started: false,
      reason: 'No role in this project clarifies issues. Switch the Planner on in Settings.'
    })
    expect(await service.records('p')).toEqual([])
    expect(runner.started).toEqual([])
  })

  it('marks the team failed with the reason when the planner cannot start', async () => {
    runner.untrusted.add(repo.path)
    expect(await service.clarify('p', 'o/app#3')).toEqual({
      started: false,
      reason: new WorkspaceNotTrustedError(repo.path).message,
      pairId: 'pair-1'
    })
    expect(await service.records('p')).toMatchObject([
      { status: 'failed', error: new WorkspaceNotTrustedError(repo.path).message }
    ])
    runner.untrusted.clear()
    expect(await service.clarify('p', 'o/app#3')).toMatchObject({ started: true })
  })

  it('is not a pair working on its issue: no pair can wait for it (#117)', async () => {
    await service.clarify('p', 'o/app#3')
    expect(service.whenUnblockedRefusal('p', 'o/app#2', ['o/app#3'])).toBe(
      '#3 is not running or queued.'
    )
  })

  it('never starts a reviewer, gathers gates or merges, and has no auto-merge', async () => {
    await service.clarify('p', 'o/app#3')
    await report('planner-1', 'planning')
    await report('planner-1', 'needs-you', { question: 'Archive or delete?' })
    await service.reconcile('p')
    await service.reconcile('p')
    expect(runner.started).toHaveLength(1)
    expect(service.mergeView('p', 'pair-1')).toBeNull()
    expect(forge.merged).toEqual([])
    expect(await service.setAutoMerge('p', 'pair-1', true)).toEqual({
      changed: false,
      reason: 'A team that clarifies an issue never merges.'
    })
    expect(await service.merge('p', 'pair-1')).toMatchObject({ merged: false })
    // The app types nothing: you answer the planner in its terminal.
    expect(typed).toEqual([])
    expect((await service.records('p'))[0]?.status).toBe('running')
  })

  it('on planned, stops the session, keeping it, marks the team done and has the list fetched again', async () => {
    const result = await service.clarify('p', 'o/app#3')
    const sessionId = result.started ? result.sessionId : ''
    await report('planner-1', 'planning')
    await report('planner-1', 'planned')
    clock += 1000
    await service.reconcile('p')

    expect(runner.sessions.find((session) => session.id === sessionId)).toMatchObject({
      status: null
    })
    expect((await service.records('p'))[0]).toMatchObject({ status: 'done', endedAt: clock })
    expect(planned).toEqual(['p'])

    // The issue is free again: Start puts a worker on it, and the planner's team stays done.
    expect(await service.start('p', 'o/app#3')).toEqual({ started: true, pairId: 'pair-2' })
    expect((await service.records('p')).map((pair) => [pair.id, pair.status])).toEqual([
      ['pair-1', 'done'],
      ['pair-2', 'running']
    ])
    expect(runner.started.map((start) => start.name)).toEqual([
      'hecaton-p-3-planner',
      'hecaton-p-3-worker'
    ])
  })

  it('starts a new team when Clarify is clicked again after it is done', async () => {
    await service.clarify('p', 'o/app#3')
    await report('planner-1', 'planned')
    await service.reconcile('p')
    expect(await service.clarify('p', 'o/app#3')).toMatchObject({ started: true, pairId: 'pair-2' })
    expect((await service.records('p')).map((pair) => [pair.id, pair.status])).toEqual([
      ['pair-1', 'done'],
      ['pair-2', 'running']
    ])
  })

  it('does nothing on planned until the session list has loaded', async () => {
    const lists = followed(new PairService({ ...serviceOptions, sessions: () => null }), eventCache)
    await lists.clarify('p', 'o/app#3')
    await report('planner-1', 'planned')
    await lists.reconcile('p')
    expect((await lists.records('p'))[0]?.status).toBe('running')
  })

  it('resumes a stopped planner, and starts a removed one again with its brief', async () => {
    const result = await service.clarify('p', 'o/app#3')
    const sessionId = result.started ? result.sessionId : ''
    await runner.stop(sessionId)
    expect(await service.restart('p', 'pair-1', 'planner-1')).toEqual({
      restarted: true,
      how: 'resumed'
    })
    expect(resumed).toEqual([sessionId])

    await runner.remove(sessionId)
    clock += 60_000
    expect(await service.restart('p', 'pair-1', 'planner-1')).toEqual({
      restarted: true,
      how: 'started'
    })
    expect(runner.started[1]).toMatchObject({
      name: 'hecaton-p-3-planner',
      cwd: repo.path,
      kickoff:
        'You were started again. Re-read issue o/app#3 and its comments, and go on clarifying it with the human. Your brief has the steps.',
      allowedTools: [`Bash(node ${SCRIPT} *)`, reads(), names()]
    })
    const record = (await service.records('p'))[0]
    expect(record?.agents[0]).toMatchObject({ startedAt: clock })
    expect(record?.agents[0]?.sessionId).not.toBe(sessionId)
    expect(readFileSync(paths.briefFile('p', 'pair-1', 'planner-1'), 'utf8')).toContain(
      `--agent planner-1 --role planner --token ${record?.agents[0]?.token}`
    )
  })

  it('stops like any team: its session stops and its record says stopped', async () => {
    const result = await service.clarify('p', 'o/app#3')
    expect(await service.stop('p', 'pair-1')).toEqual({ stopped: true })
    expect(
      runner.sessions.find((session) => session.id === (result.started ? result.sessionId : ''))
    ).toMatchObject({ status: null })
    expect((await service.records('p'))[0]?.status).toBe('stopped')
  })
})

describe('PairService: a planning round at the round limit (#207)', () => {
  const KICKOFF =
    'Changes were requested 1 time on pull request #12 for issue o/app#3. Read the issue and the pull request, find what the worker and the reviewer disagree about, and settle it with the human. Your brief has the steps.'
  const REPLAN =
    'The planner updated issue o/app#3. Read it again, then the latest review on PR #12, and continue.'

  beforeEach(() => {
    settings.maxRounds = 1
    settings.rolesOn = { ...WORKER_AND_REVIEWER, planner: true }
  })

  const record = async () => (await service.records('p'))[0]
  const sessionOf = async (agentId: string) =>
    (await record())?.agents.find((agent) => agent.id === agentId)?.sessionId ?? ''
  const planningStarted = async () =>
    (await events('pair-1')).filter((event) => event.line.type === 'planning-started')

  /** A pair whose reviewer requested changes once, the most the project allows. */
  async function atLimit(): Promise<void> {
    await service.start('p', 'o/app#3')
    openPullRequest((await record())?.branch ?? '')
    await report('worker-1', 'pr-opened', { pr: 12, sha: 'aaa1111' })
    await report('worker-1', 'waiting')
    await service.reconcile('p')
    await report('reviewer-1', 'verdict', { verdict: 'request-changes', sha: 'aaa1111' })
    await report('reviewer-1', 'waiting')
    runner.update(await sessionOf('worker-1'), { status: 'idle' })
    runner.update(await sessionOf('reviewer-1'), { status: 'idle' })
  }

  it('adds the planner to the team and starts it with its brief, and hands the verdict to nobody', async () => {
    await atLimit()
    await service.reconcile('p')

    const team = await record()
    expect(team?.attention).toBeNull()
    expect(team?.agents.map(({ id, role, sessionName }) => ({ id, role, sessionName }))).toEqual([
      { id: 'worker-1', role: 'worker', sessionName: 'hecaton-p-3-worker' },
      { id: 'reviewer-1', role: 'reviewer', sessionName: 'hecaton-p-3-reviewer' },
      { id: 'planner-1', role: 'planner', sessionName: 'hecaton-p-3-planner' }
    ])
    const planner = team?.agents[2]
    expect(planner?.token).toMatch(/^[0-9a-f]{32}$/)
    expect(planner).toMatchObject({ startedAt: clock, sessionId: expect.any(String) })
    expect(runner.started[2]).toMatchObject({
      name: 'hecaton-p-3-planner',
      cwd: repo.path,
      kickoff: KICKOFF,
      allowedTools: [`Bash(node ${SCRIPT} *)`, reads(), names()],
      skillsDir: SKILLS
    })
    // Its brief for the issue (#205), which reads the repo's own folder.
    const brief = readFileSync(paths.briefFile('p', 'pair-1', 'planner-1'), 'utf8')
    expect(brief).toContain('# You are the planner')
    expect(brief).toContain('## At the round limit')
    expect(brief).toContain(`--agent planner-1 --role planner --token ${planner?.token}`)
    expect(brief).toContain(`- The repo's folder: \`${repo.path}\`. Read it only.`)
    expect((await planningStarted()).map((event) => event.line)).toMatchObject([
      { by: 'app', reason: 'round-limit', agent: 'planner-1', pr: 12, rounds: 1 }
    ])
    // The verdict that reached the limit is not handed to the worker.
    expect(typed).toEqual([])

    // Begun once, also when it is idle again.
    runner.update(planner?.sessionId ?? '', { status: 'idle' })
    await service.reconcile('p')
    expect(runner.started).toHaveLength(3)
    expect(typed).toEqual([])
    expect(await planningStarted()).toHaveLength(1)
  })

  it("tells the worker once when the planner is done, and the worker's push reaches the reviewer", async () => {
    await atLimit()
    await service.reconcile('p')
    await report('planner-1', 'planning')
    await report('planner-1', 'needs-you', { question: 'Which colour?' })
    await report('planner-1', 'planning')
    await report('planner-1', 'planned')
    await service.reconcile('p')
    const worker = await sessionOf('worker-1')
    expect(typed).toEqual([{ sessionId: worker, line: REPLAN }])
    expect(
      (await events('pair-1')).filter((event) => event.line.type === 'handoff-delivered')
    ).toMatchObject([{ line: { to: 'worker-1', text: REPLAN } }])

    runner.update(worker, { status: 'idle' })
    await service.reconcile('p')
    expect(typed).toHaveLength(1)

    await report('worker-1', 'pr-updated', { pr: 12, sha: 'bbb2222' })
    await service.reconcile('p')
    expect(typed[1]).toEqual({
      sessionId: await sessionOf('reviewer-1'),
      line: 'The worker pushed new commits to PR #12. Review the new head.'
    })
  })

  it('brings the same planner back with a line when the limit is reached again', async () => {
    await atLimit()
    await service.reconcile('p')
    await report('planner-1', 'planned')
    await service.reconcile('p')
    await report('worker-1', 'pr-updated', { pr: 12, sha: 'bbb2222' })
    await service.reconcile('p')
    await report('reviewer-1', 'verdict', { verdict: 'request-changes', sha: 'bbb2222' })
    const planner = await sessionOf('planner-1')
    runner.update(planner, { status: 'idle' })
    runner.update(await sessionOf('worker-1'), { status: 'idle' })
    await service.reconcile('p')

    expect(runner.started).toHaveLength(3)
    expect(typed.at(-1)).toEqual({
      sessionId: planner,
      line: 'Changes were requested 1 more time on PR #12. Read the issue and the pull request again, and settle it with the human.'
    })
    expect(await planningStarted()).toHaveLength(2)
    await service.reconcile('p')
    expect(typed.filter((entry) => entry.sessionId === planner)).toHaveLength(1)
  })

  it('says so when the planner cannot be started, and tries again after a minute', async () => {
    await atLimit()
    runner.untrusted.add(repo.path)
    await service.reconcile('p')
    expect((await record())?.attention).toEqual({
      kind: 'start-failed',
      message: `Could not start the planning round: ${new WorkspaceNotTrustedError(repo.path).message}. Trying again in a minute.`
    })
    expect(await planningStarted()).toEqual([])

    runner.untrusted.clear()
    clock += 30_000
    await service.reconcile('p')
    expect(runner.started.map((started) => started.name)).not.toContain('hecaton-p-3-planner')
    expect((await record())?.attention?.kind).toBe('start-failed')

    clock += 30_000
    await service.reconcile('p')
    expect(runner.started.at(-1)).toMatchObject({ name: 'hecaton-p-3-planner', kickoff: KICKOFF })
    // The agent added before the failed start is the one started: the team has one planner.
    expect((await record())?.agents.map((agent) => agent.id)).toEqual([
      'worker-1',
      'reviewer-1',
      'planner-1'
    ])
    expect((await record())?.attention).toBeNull()
  })

  it('tells the worker and the reviewer in their briefs what the round limit does in the project', async () => {
    await atLimit()
    const flat = (agentId: string) =>
      readFileSync(paths.briefFile('p', 'pair-1', agentId), 'utf8').replace(/\s+/g, ' ')
    for (const agentId of ['worker-1', 'reviewer-1']) {
      expect(flat(agentId)).toContain(
        'After 1 rounds of requested changes the app starts a planning round with the human.'
      )
    }
  })

  it('starts a removed planner again with its brief and the kickoff of the team', async () => {
    await atLimit()
    await service.reconcile('p')
    const planner = await sessionOf('planner-1')
    await runner.remove(planner)
    clock += 60_000
    expect(await service.restart('p', 'pair-1', 'planner-1')).toEqual({
      restarted: true,
      how: 'started'
    })
    expect(runner.started.at(-1)).toMatchObject({
      name: 'hecaton-p-3-planner',
      cwd: repo.path,
      kickoff:
        'You were started again. Re-read issue o/app#3 and pull request #12, and continue from what is there. Your brief has the steps.'
    })
    expect(readFileSync(paths.briefFile('p', 'pair-1', 'planner-1'), 'utf8')).toContain(
      '# You are the planner'
    )
    expect(await sessionOf('planner-1')).not.toBe(planner)
  })
})

describe('PairService: requests (#208)', () => {
  const SENT_BACK = 'Issue o/app#3 was sent back to you. Read it again and continue.'
  const REQUEST = '/code/hecaton/out/cli/request.cjs'
  const STATUS = '/code/hecaton/out/cli/status.cjs'
  // The built-in taskmaster (#211) is the role at the lead step. It is off,
  // so Start starts the worker, and `led` puts the taskmaster in the team.
  beforeEach(() => {
    settings.rolesOn = { ...WORKER_AND_REVIEWER, planner: true }
  })

  const record = async () => (await service.records('p'))[0]
  const sessionOf = async (agentId: string) =>
    (await record())?.agents.find((agent) => agent.id === agentId)?.sessionId ?? ''
  /** The app's answers in the log, as the request command reads them. */
  const answers = async () =>
    (await events('pair-1'))
      .filter((event) => event.kind === 'app' && event.line.type.startsWith('request-'))
      .map((event) => event.line as Record<string, unknown>)
  /** Asks as an agent of the team, as the request command would. */
  const ask = (kind: string, step: string, agentId = 'taskmaster-1') =>
    report(agentId, 'request', { request: kind, step })

  /**
   * A running team with a worker at work and a taskmaster, idle, as a team
   * led by one is once its worker started (#211): the record is written so,
   * and the app runs again on it.
   */
  async function led(): Promise<void> {
    await service.start('p', 'o/app#3')
    const store = new PairStore(paths.pairsFile('p'))
    await store.load()
    const team = store.get('pair-1')
    if (!team) throw new Error('No pair-1')
    runner.add({ id: 'aaaa0001', name: 'hecaton-p-3-taskmaster' })
    const lead = {
      id: 'taskmaster-1',
      role: 'taskmaster',
      model: null,
      effort: null,
      sessionName: 'hecaton-p-3-taskmaster',
      sessionId: 'aaaa0001',
      startedAt: clock,
      token: 'a1b2c3d4e5f6a7b8a1b2c3d4e5f6a7b8'
    }
    await store.put({ ...team, agents: [lead, ...team.agents] })
    eventCache.clear()
    service = followed(new PairService(serviceOptions), eventCache)
  }

  it('makes the team its own folder when it starts, readable by you only, and keeps it when it ends', async () => {
    await service.start('p', 'o/app#3')
    const folder = paths.teamDir('p', 'pair-1')
    expect(statSync(folder).isDirectory()).toBe(true)
    expectMode(folder, 0o700)
    expectMode(join(paths.root, 'teams', 'p'), 0o700)
    await service.stop('p', 'pair-1')
    expect(existsSync(folder)).toBe(true)
    // A team that clarifies its issue (#206) has one too.
    await service.clarify('p', 'o/app#1')
    expectMode(paths.teamDir('p', 'pair-2'), 0o700)
  })

  it('starts the planner at the before step: one more agent of the team, with its brief, and says so', async () => {
    await led()
    await ask('start-step', 'before')
    await service.reconcile('p')

    expect((await record())?.agents.map((agent) => agent.id)).toEqual([
      'taskmaster-1',
      'worker-1',
      'reviewer-1',
      'planner-1'
    ])
    expect(runner.started.at(-1)).toMatchObject({
      name: 'hecaton-p-3-planner',
      cwd: repo.path,
      kickoff: 'Clarify issue o/app#3 with the human. Your brief has the steps.',
      allowedTools: [`Bash(node ${SCRIPT} *)`, reads(), names()]
    })
    expect(readFileSync(paths.briefFile('p', 'pair-1', 'planner-1'), 'utf8')).toContain(
      '# You are the planner'
    )
    expect(await answers()).toMatchObject([
      {
        type: 'request-done',
        request: expect.stringMatching(/^taskmaster-1 request /),
        step: 'before',
        outcome: 'started',
        agent: 'planner-1',
        text: 'started the before step.'
      }
    ])

    // It is at work now: a second one is never started.
    await ask('start-step', 'before')
    await service.reconcile('p')
    expect((await answers())[1]).toMatchObject({
      type: 'request-refused',
      reason: 'The Planner is already at work on this issue.'
    })
    expect(runner.started.filter((start) => start.name === 'hecaton-p-3-planner')).toHaveLength(1)
  })

  it('brings a stopped planner back: resumes it, and types the line only once it is idle, once', async () => {
    await led()
    await ask('start-step', 'before')
    await service.reconcile('p')
    const planner = await sessionOf('planner-1')
    await runner.stop(planner)
    typed = []

    await ask('start-step', 'before')
    await service.reconcile('p')
    expect(resumed).toEqual([planner])
    expect((await answers())[1]).toMatchObject({
      type: 'request-done',
      outcome: 'brought-back',
      agent: 'planner-1',
      text: 'sent the issue back to the Planner.'
    })
    expect(runner.started).toHaveLength(2)

    // Busy, or on a permission prompt: nothing is typed.
    runner.update(planner, { status: 'busy' })
    await service.reconcile('p')
    runner.update(planner, { status: 'waiting', waitingFor: 'permission prompt' })
    await service.reconcile('p')
    expect(typed).toEqual([])

    runner.update(planner, { status: 'idle', waitingFor: null })
    await service.reconcile('p')
    expect(typed).toEqual([{ sessionId: planner, line: SENT_BACK }])
    expect(
      (await events('pair-1')).filter((event) => event.line.type === 'handoff-delivered')
    ).toMatchObject([{ line: { to: 'planner-1', text: SENT_BACK } }])

    runner.update(planner, { status: 'idle' })
    await service.reconcile('p')
    expect(typed).toHaveLength(1)
  })

  it('brings back the worker, which is idle, at the build step', async () => {
    await led()
    const worker = await sessionOf('worker-1')
    runner.update(worker, { status: 'idle' })
    await ask('start-step', 'build')
    await service.reconcile('p')
    expect((await answers())[0]).toMatchObject({ outcome: 'brought-back', agent: 'worker-1' })
    await service.reconcile('p')
    expect(typed).toEqual([{ sessionId: worker, line: SENT_BACK }])
  })

  it('starts the reviewer on the pull request reported, before GitHub confirms it', async () => {
    await led()
    await report('worker-1', 'pr-opened', { pr: 12, sha: 'aaa1111' })
    await ask('start-step', 'review')
    await service.reconcile('p')
    expect((await answers())[0]).toMatchObject({
      outcome: 'started',
      agent: 'reviewer-1',
      text: 'started the review step.'
    })
    expect(runner.started.at(-1)).toMatchObject({
      name: 'hecaton-p-3-reviewer',
      kickoff: 'Review pull request #12 for issue o/app#3. Your brief has the steps.'
    })
    expect(readFileSync(paths.briefFile('p', 'pair-1', 'reviewer-1'), 'utf8')).toContain(
      'gh pr comment 12 --repo o/app'
    )
    // GitHub confirms it later: the reviewer is not started a second time.
    openPullRequest((await record())?.branch ?? '')
    await service.reconcile('p')
    expect(runner.started.filter((start) => start.name === 'hecaton-p-3-reviewer')).toHaveLength(1)
  })

  it('records a skip of the before step, and starts nothing', async () => {
    await led()
    await ask('skip-step', 'before')
    await service.reconcile('p')
    expect(await answers()).toMatchObject([
      { type: 'request-done', step: 'before', outcome: 'skipped', text: 'skipped the before step.' }
    ])
    expect(runner.started).toHaveLength(1)
    expect(typed).toEqual([])
  })

  it('merges by auto-merge past the before step with only its own question open (#507)', async () => {
    settings.autoMerge = true
    await led()
    await ask('skip-step', 'before')
    await service.reconcile('p')
    openPullRequest((await record())?.branch ?? '')
    greenChecks()
    await report('worker-1', 'pr-opened', { pr: 12, sha: 'aaa1111' })
    await service.reconcile('p')
    await report('reviewer-1', 'verdict', { verdict: 'approve', sha: 'aaa1111' })
    await report('taskmaster-1', 'needs-you', { question: 'Please type into reviewer-1.' })
    await service.reconcile('p')
    expect(forge.merged).toEqual([{ pr: 'o/app#12', method: 'squash', headSha: 'aaa1111' }])
    expect((await record())?.status).toBe('merged')
  })

  it('writes each refusal with its reason, once', async () => {
    await led()
    settings.rolesOn = { ...WORKER_AND_REVIEWER }
    await ask('start-step', 'before', 'worker-1')
    // A line with a token that is not the agent's.
    clock += 1000
    appendFileSync(
      paths.eventLog('p', 'pair-1'),
      `${JSON.stringify({
        time: new Date(clock).toISOString(),
        agent: 'taskmaster-1',
        role: 'taskmaster',
        type: 'request',
        request: 'start-step',
        step: 'before',
        token: 'not0the0token000'
      })}\n`
    )
    await ask('skip-step', 'build')
    await ask('start-step', 'before')
    await ask('start-step', 'review')
    await ask('start-step', 'build')
    await service.reconcile('p')
    await service.reconcile('p')

    expect((await answers()).map((answer) => [answer['type'], answer['reason']])).toEqual([
      ['request-refused', 'Only the role that leads the issue can make a request.'],
      ['request-refused', 'The token or role of the request does not match.'],
      ['request-refused', 'The build step cannot be skipped.'],
      ['request-refused', 'This project has no role on at the before step.'],
      ['request-refused', 'The turn of the review step has not come.'],
      ['request-refused', 'The Worker is already at work on this issue.']
    ])
    expect(runner.started).toHaveLength(1)
  })

  it('refuses a request to a team that is not running', async () => {
    await led()
    const store = new PairStore(paths.pairsFile('p'))
    await store.load()
    const team = store.get('pair-1')
    if (!team) throw new Error('No pair-1')
    await store.put({ ...team, status: 'merged', mergedHead: 'aaa1111' })
    service = followed(new PairService(serviceOptions), eventCache)
    await ask('start-step', 'before')
    await service.reconcile('p')
    expect(await answers()).toMatchObject([
      { type: 'request-refused', reason: 'The team is not running.' }
    ])
  })

  it('carries out no request twice and types no line twice after the app restarts', async () => {
    await led()
    await ask('start-step', 'before')
    await service.reconcile('p')
    const planner = await sessionOf('planner-1')
    runner.update(planner, { status: 'idle' })
    await ask('start-step', 'before')
    await ask('skip-step', 'before')
    await service.reconcile('p')
    expect((await answers()).map((answer) => answer['outcome'])).toEqual([
      'started',
      'brought-back',
      'skipped'
    ])

    // The app restarts before the line is typed: it is typed once, by the new run.
    eventCache.clear()
    service = followed(new PairService(serviceOptions), eventCache)
    await service.reconcile('p')
    expect(typed).toEqual([{ sessionId: planner, line: SENT_BACK }])

    // And again: nothing more is started, answered or typed.
    runner.update(planner, { status: 'idle' })
    eventCache.clear()
    service = followed(new PairService(serviceOptions), eventCache)
    await service.reconcile('p')
    await service.reconcile('p')
    expect(await answers()).toHaveLength(3)
    expect(runner.started).toHaveLength(2)
    expect(typed).toHaveLength(1)
  })

  it('gives a role at lead the request command, allowed with no permission prompt, and no other role', async () => {
    await led()
    expect(runner.started[0]?.allowedTools).toEqual([`Bash(node ${SCRIPT} *)`, reads(), names()])
    await runner.remove('aaaa0001')
    expect(await service.restart('p', 'pair-1', 'taskmaster-1')).toEqual({
      restarted: true,
      how: 'started'
    })
    // Its brief uses the status command too (#210, #211).
    expect(runner.started.at(-1)).toMatchObject({
      name: 'hecaton-p-3-taskmaster',
      allowedTools: [
        `Bash(node ${SCRIPT} *)`,
        reads(),
        `Bash(node ${REQUEST} *)`,
        `Bash(node ${STATUS} *)`
      ]
    })
    const brief = readFileSync(paths.briefFile('p', 'pair-1', 'taskmaster-1'), 'utf8')
    expect(brief).toContain(
      `node ${REQUEST} --log ${quote(paths.eventLog('p', 'pair-1'))} --agent taskmaster-1 --role taskmaster --token a1b2c3d4e5f6a7b8a1b2c3d4e5f6a7b8 skip-step --step before`
    )
  })

  describe('answering an agent (#209)', () => {
    const FILE = '001-taskmaster-1-to-worker-1.md'
    const LINE =
      'The taskmaster answered your question. Read 001-taskmaster-1-to-worker-1.md in your messages folder and continue.'
    const TEXT = 'The helper is `formatDate` in "src/shared/dates.ts".\nIt takes a \'Date\'.\n'
    const QUESTION = 'Where is the date helper?'
    const ASKED = 'The worker has a question. Run the status command and decide.'
    const answer = (to: string, agentId = 'taskmaster-1') =>
      report(agentId, 'request', { request: 'answer', to, text: TEXT })
    const messages = () => paths.messagesDir('p', 'pair-1')
    const saved = () => (existsSync(messages()) ? readdirSync(messages()) : [])
    /**
     * The lead's team, its worker asking a question and then at rest, and
     * the lead told of the question (#213).
     */
    async function asked(): Promise<string> {
      await led()
      const worker = await sessionOf('worker-1')
      await report('worker-1', 'needs-you', { question: QUESTION })
      runner.update(worker, { status: 'idle' })
      await service.reconcile('p')
      expect(typed).toEqual([{ sessionId: 'aaaa0001', line: ASKED }])
      typed.length = 0
      return worker
    }

    it('names the messages folder in the brief of each agent, and lets it read the files there', async () => {
      await service.start('p', 'o/app#3')
      expectMode(messages(), 0o700)
      expect(readFileSync(paths.briefFile('p', 'pair-1', 'worker-1'), 'utf8')).toContain(
        `Your messages folder is \`${messages()}\`.`
      )
      expect(runner.started[0]?.allowedTools).toContain(folderReadRule(messages()))
    })

    it('saves the answer as a message file, says so, and types the line once the agent is idle', async () => {
      const worker = await asked()
      await answer('worker-1')
      await service.reconcile('p')

      expect(await answers()).toMatchObject([
        {
          type: 'request-done',
          request: expect.stringMatching(/^taskmaster-1 request /),
          outcome: 'answered',
          agent: 'worker-1',
          fromRole: 'taskmaster',
          message: FILE,
          text: `saved ${FILE} for worker-1.`
        }
      ])
      expect(saved()).toEqual([FILE])
      const file = join(messages(), FILE)
      const sent = (await events('pair-1')).find((event) => event.line.type === 'request')
      expect(readFileSync(file, 'utf8')).toBe(
        [
          'From: taskmaster-1 (taskmaster)',
          'To: worker-1 (worker)',
          `Time: ${sent?.line.time}`,
          `Question: ${QUESTION}`,
          '',
          '---',
          '',
          TEXT
        ].join('\n')
      )
      expectMode(file, 0o600)

      // The line goes in the next run, from the log, as every hand-off.
      await service.reconcile('p')
      expect(typed).toEqual([{ sessionId: worker, line: LINE }])
      expect(
        (await events('pair-1')).filter(
          (event) => event.line.type === 'handoff-delivered' && event.line['to'] === 'worker-1'
        )
      ).toMatchObject([{ line: { to: 'worker-1', text: LINE, message: FILE } }])

      runner.update(worker, { status: 'idle' })
      await service.reconcile('p')
      expect(typed).toHaveLength(1)
    })

    it('waits while the agent is busy or on a permission prompt: nothing is typed, and the file waits', async () => {
      const worker = await asked()
      await answer('worker-1')
      runner.update(worker, { status: 'busy' })
      await service.reconcile('p')
      await service.reconcile('p')
      runner.update(worker, { status: 'waiting', waitingFor: 'permission prompt' })
      await service.reconcile('p')
      expect(typed).toEqual([])
      expect(saved()).toEqual([FILE])

      runner.update(worker, { status: 'idle', waitingFor: null })
      await service.reconcile('p')
      expect(typed).toEqual([{ sessionId: worker, line: LINE }])
    })

    it('refuses each with its reason, once, and saves nothing', async () => {
      await led()
      await answer('worker-1')
      await answer('reviewer-2')
      await report('worker-1', 'needs-you', { question: QUESTION })
      await answer('reviewer-1', 'worker-1')
      await answer('taskmaster-1')
      await service.reconcile('p')
      await service.reconcile('p')

      expect((await answers()).map((given) => [given['type'], given['reason']])).toEqual([
        ['request-refused', 'worker-1 has no open question.'],
        ['request-refused', 'reviewer-2 is not an agent of this team.'],
        ['request-refused', 'Only the role that leads the issue can make a request.'],
        ['request-refused', 'An agent cannot answer its own question.']
      ])
      expect(saved()).toEqual([])
      // Only the line that tells the lead of the question (#213).
      expect(typed).toEqual([{ sessionId: 'aaaa0001', line: ASKED }])
    })

    it('saves no answer twice and types no line twice after the app restarts between saving and typing', async () => {
      const worker = await asked()
      runner.update(worker, { status: 'busy' })
      await answer('worker-1')
      await service.reconcile('p')
      const file = join(messages(), FILE)
      const before = readFileSync(file, 'utf8')
      const { mtimeMs } = statSync(file)

      // The app restarts before the line is typed: it is typed once, by the new run.
      runner.update(worker, { status: 'idle' })
      eventCache.clear()
      service = followed(new PairService(serviceOptions), eventCache)
      await service.reconcile('p')
      expect(typed).toEqual([{ sessionId: worker, line: LINE }])

      // And again: nothing more is saved, answered or typed.
      runner.update(worker, { status: 'idle' })
      eventCache.clear()
      service = followed(new PairService(serviceOptions), eventCache)
      await service.reconcile('p')
      await service.reconcile('p')
      expect(await answers()).toHaveLength(1)
      expect(saved()).toEqual([FILE])
      expect(readFileSync(file, 'utf8')).toBe(before)
      expect(statSync(file).mtimeMs).toBe(mtimeMs)
      expect(typed).toHaveLength(1)
    })

    it('numbers the next answer after the last, and never writes over a file', async () => {
      const worker = await asked()
      await answer('worker-1')
      await service.reconcile('p')
      await service.reconcile('p')
      expect(typed).toHaveLength(1)
      await report('worker-1', 'needs-you', { question: 'And the time helper?' })
      runner.update(worker, { status: 'idle' })
      await answer('worker-1')
      await service.reconcile('p')
      await service.reconcile('p')
      expect(saved()).toEqual([FILE, '002-taskmaster-1-to-worker-1.md'])
      expect(typed.at(-1)?.line).toBe(
        'The taskmaster answered your question. Read 002-taskmaster-1-to-worker-1.md in your messages folder and continue.'
      )
    })
  })

  describe('asking a librarian (#220)', () => {
    const FILE = '001-taskmaster-1-to-librarian-q1.md'
    const REPLY = '002-librarian-q1-to-taskmaster-1.md'
    const QUESTION = 'Why are archived rows kept?\nSince when?\n'
    const ANSWER = 'Since #41: the audit reads them.\n'
    const messages = () => paths.messagesDir('p', 'pair-1')
    const saved = () => (existsSync(messages()) ? readdirSync(messages()) : [])
    const askLibrarian = () =>
      report('taskmaster-1', 'request', { request: 'ask-librarian', text: QUESTION })

    beforeEach(() => {
      settings.rolesOn = { ...WORKER_AND_REVIEWER, planner: true, librarian: true }
    })

    /** The lead asked, and the app started the librarian: its session. */
    async function asked(): Promise<string> {
      await led()
      await askLibrarian()
      await service.reconcile('p')
      return sessionOf('librarian-q1')
    }

    it('saves the question as a message file and starts a librarian for it, in the base folder, read-only', async () => {
      const session = await asked()
      expect(await answers()).toMatchObject([
        {
          type: 'request-done',
          request: expect.stringMatching(/^taskmaster-1 request /),
          outcome: 'asked-librarian',
          agent: 'librarian-q1',
          fromRole: 'taskmaster',
          message: FILE,
          text: `asked librarian-q1 the question in ${FILE}.`
        }
      ])
      expect(saved()).toEqual([FILE])
      const sent = (await events('pair-1')).find((event) => event.line.type === 'request')
      expect(readFileSync(join(messages(), FILE), 'utf8')).toBe(
        [
          'From: taskmaster-1 (taskmaster)',
          'To: librarian-q1 (librarian)',
          `Time: ${sent?.line.time}`,
          '',
          '---',
          '',
          QUESTION
        ].join('\n')
      )

      const librarian = (await record())?.agents.find((agent) => agent.id === 'librarian-q1')
      expect(librarian).toMatchObject({
        role: 'librarian',
        sessionName: 'hecaton-p-3-librarian-q1',
        sessionId: session,
        question: FILE
      })
      expect(runner.started.at(-1)).toEqual(
        expect.objectContaining({
          name: 'hecaton-p-3-librarian-q1',
          cwd: repo.path,
          kickoff: `Answer the question in ${FILE} in your messages folder. Your brief says how.`,
          allowedTools: [`Bash(node ${SCRIPT} *)`, reads(), `Bash(node ${REQUEST} *)`, names()]
        })
      )
      const brief = readFileSync(paths.briefFile('p', 'pair-1', 'librarian-q1'), 'utf8')
      expect(brief).toContain('# You are the Librarian')
      expect(brief).toContain(
        'You were started by the app for one question of the team that works on issue o/app#3.'
      )
      expect(brief).toContain('You are here to answer questions. Change no files')
      expect(brief).toContain(`--agent librarian-q1 --role librarian --token ${librarian?.token}`)
      expect(brief).toContain(`answer --to taskmaster-1 <<'EOF'`)
      expect(brief).toContain(`Read the question: the file \`${FILE}\` in your messages folder`)
      // Nothing of the question is in the brief or the kickoff: it is in the file.
      expect(brief).not.toContain('archived rows')

      // One at a time.
      await askLibrarian()
      await service.reconcile('p')
      expect((await answers())[1]).toMatchObject({
        type: 'request-refused',
        reason: 'A Librarian is already at work on this issue.'
      })
    })

    it('saves its answer for the lead, types the lead the line once it is idle, and stops the librarian once', async () => {
      const session = await asked()
      runner.update(session, { status: 'busy' })
      await report('librarian-q1', 'request', {
        request: 'answer',
        to: 'taskmaster-1',
        text: ANSWER
      })
      await service.reconcile('p')
      expect((await answers())[1]).toMatchObject({
        type: 'request-done',
        outcome: 'answered',
        agent: 'taskmaster-1',
        fromRole: 'librarian',
        message: REPLY
      })
      expect(readFileSync(join(messages(), REPLY), 'utf8')).toContain(
        `To: taskmaster-1 (taskmaster)`
      )
      // Still at work on its turn: not stopped yet.
      expect(runner.sessions.find((candidate) => candidate.id === session)?.status).toBe('busy')

      runner.update(session, { status: 'idle' })
      await service.reconcile('p')
      await service.reconcile('p')
      expect(typed).toEqual([
        {
          sessionId: 'aaaa0001',
          line: `The librarian answered your question. Read ${REPLY} in your messages folder and continue.`
        }
      ])
      expect(runner.sessions.find((candidate) => candidate.id === session)?.status).toBeNull()
      const stops = (await events('pair-1')).filter((event) => event.line.type === 'agent-stopped')
      expect(stops).toMatchObject([
        { line: { agent: 'librarian-q1', source: expect.stringMatching(/^librarian-q1 request /) } }
      ])

      // Once: restarted by you, it runs on.
      runner.update(session, { status: 'idle' })
      await service.reconcile('p')
      expect(runner.sessions.find((candidate) => candidate.id === session)?.status).toBe('idle')
      // One more agent of the team, beside the librarian of the after step, never started yet.
      expect((await record())?.agents.map((agent) => [agent.id, agent.sessionId !== null])).toEqual(
        [
          ['taskmaster-1', true],
          ['worker-1', true],
          ['reviewer-1', false],
          ['librarian-1', false],
          ['librarian-q1', true]
        ]
      )
    })

    it('refuses any other request of it, and an answer to anyone else', async () => {
      await asked()
      await report('librarian-q1', 'request', { request: 'start-step', step: 'before' })
      await report('librarian-q1', 'request', { request: 'answer', to: 'worker-1', text: 'x' })
      await service.reconcile('p')
      expect((await answers()).slice(1).map((given) => given['reason'])).toEqual([
        'An agent started for a question can only answer it.',
        'An agent started for a question can only answer taskmaster-1, which asked it.'
      ])
    })

    it('stops a librarian that reported it failed, and wakes the lead', async () => {
      const session = await asked()
      // The app stamps its answer with the real time: the librarian reports after it.
      clock = Date.now() + 1000
      await report('librarian-q1', 'failed', { reason: 'Not in the history.' })
      runner.update(session, { status: 'idle' })
      await service.reconcile('p')
      await service.reconcile('p')
      expect(runner.sessions.find((candidate) => candidate.id === session)?.status).toBeNull()
      expect(typed).toEqual([
        {
          sessionId: 'aaaa0001',
          line: 'The librarian failed. Run the status command and decide what to do.'
        }
      ])
    })

    it('starts a removed librarian again with its question brief, and the first prompt for its file', async () => {
      const session = await asked()
      await runner.remove(session)
      clock += 60_000
      expect(await service.restart('p', 'pair-1', 'librarian-q1')).toEqual({
        restarted: true,
        how: 'started'
      })
      expect(runner.started.at(-1)).toMatchObject({
        name: 'hecaton-p-3-librarian-q1',
        cwd: repo.path,
        kickoff: `Answer the question in ${FILE} in your messages folder. Your brief says how.`
      })
      expect(readFileSync(paths.briefFile('p', 'pair-1', 'librarian-q1'), 'utf8')).toContain(
        `answer --to taskmaster-1 <<'EOF'`
      )
      expect(
        (await events('pair-1')).filter((event) => event.line.type === 'restarted')
      ).toMatchObject([{ line: { agent: 'librarian-q1' } }])
    })

    it('refuses the question when no role that answers questions is on', async () => {
      settings.rolesOn = { ...WORKER_AND_REVIEWER, planner: true }
      await led()
      await askLibrarian()
      await service.reconcile('p')
      expect(await answers()).toMatchObject([
        { type: 'request-refused', reason: 'This project has no librarian on.' }
      ])
      expect(saved()).toEqual([])
    })
  })
})

describe("PairService.agentsSource: a team's facts for the agents pane (#367)", () => {
  /** The team's view, as the window gets it, and its source as the pane and the status file get it. */
  async function source() {
    const [pair] = service.view('p').pairs
    if (!pair) throw new Error('No team.')
    return service.agentsSource('p', pair)
  }

  it('says who approves from the gates and the team as they are now, like the merge gates (#197)', async () => {
    await service.start('p', 'o/app#3')
    // The reviewer is in the team, and its approval counts.
    expect((await source()).approver).toBe('team')

    settings.gates = { ...settings.gates, approved: false }
    expect((await source()).approver).toBe('nobody')

    // The gate on again, and no role of the team gives approvals: your click is it.
    settings.gates = { ...settings.gates, approved: true }
    roles = roles.map((role) => ({ ...role, approvalCounts: false }))
    expect((await source()).approver).toBe('you')
  })

  it('says whether the project has a role at the before step on now, like a run of the reconciler (#207)', async () => {
    await service.start('p', 'o/app#3')
    expect((await source()).beforeStepOn).toBe(false)

    settings.rolesOn = { ...WORKER_AND_REVIEWER, planner: true }
    expect((await source()).beforeStepOn).toBe(true)
  })

  it('gives the question wait the app is started with, and none when it keeps the default (#213)', async () => {
    await service.start('p', 'o/app#3')
    expect(await source()).not.toHaveProperty('questionWaitMs')

    serviceOptions.stuckAfterMs = 60_000
    service = new PairService(serviceOptions)
    await service.records('p')
    expect((await source()).questionWaitMs).toBe(60_000)
  })

  it('gives the rest of what the pane shows: the team, its agents with their steps, its log and its limit', async () => {
    await service.start('p', 'o/app#3')
    const given = await source()
    expect(given).toMatchObject({
      pairId: 'pair-1',
      issueKey: 'o/app#3',
      status: 'running',
      maxRounds: 3,
      merge: null,
      autoMerge: false
    })
    expect(given.agents.map((agent) => [agent.role, agent.step])).toEqual([
      ['worker', 'build'],
      ['reviewer', 'review']
    ])
  })
})

describe("PairService: each team's status file (#210)", () => {
  const STATUS = '/code/hecaton/out/cli/status.cjs'
  /**
   * What happened, in order: the status files written, with the status of
   * each team then and whether its gates were read; a line typed; a change.
   */
  let order: string[]

  beforeEach(() => {
    order = []
    const { typer, onChange } = serviceOptions
    serviceOptions.typer = {
      typeWhenIdle: async (sessionId, line, cwd) => {
        const result = await typer.typeWhenIdle(sessionId, line, cwd)
        if (result === 'typed') order.push(`typed: ${line}`)
        return result
      }
    }
    serviceOptions.onChange = (projectId) => {
      onChange(projectId)
      order.push('change')
    }
    serviceOptions.writeStatus = async (projectId) => {
      const teams = (await service.records(projectId)).map(
        (record) =>
          `${record.status}${service.mergeView(projectId, record.id) ? ', gates read' : ''}`
      )
      order.push(`status: ${teams.join('; ')}`)
    }
    service = followed(new PairService(serviceOptions), eventCache)
  })

  it('is written before a hand-off is typed, in the same run, with what the run found, and at its end', async () => {
    const { worker } = await inReview()
    await report('reviewer-1', 'verdict', { verdict: 'request-changes', sha: 'aaa1111' })
    runner.update(worker, { status: 'idle', state: 'done', waitingFor: null })

    order = []
    await service.reconcile('p')
    expect(order.filter((entry) => entry !== 'change')).toEqual([
      'status: running, gates read',
      'typed: The reviewer posted a verdict on PR #12. Read it and continue.',
      'status: running, gates read'
    ])
  })

  it('is asked for in every run of a running team, last at its end, so the file is kept up to date', async () => {
    await service.start('p', 'o/app#3')
    // The run that started it goes on after Start answers: let it end.
    await service.reconcile('p')
    for (let run = 0; run < 2; run++) {
      order = []
      await service.reconcile('p')
      // Before any line could be typed, and at the end. The writer writes what changed.
      expect(order).toEqual(['status: running', 'status: running'])
    }
  })

  it('is written a last time when the team is stopped, before the change that lets go of its log', async () => {
    await service.start('p', 'o/app#3')
    order = []
    await service.stop('p', 'pair-1')
    const stopped = order.indexOf('status: stopped')
    expect(stopped).toBeGreaterThan(-1)
    expect(order[stopped + 1]).toBe('change')
  })

  it('is written a last time when a team that clarifies its issue is done', async () => {
    settings.rolesOn = { ...WORKER_AND_REVIEWER, planner: true }
    await service.clarify('p', 'o/app#3')
    await report('planner-1', 'planned')
    order = []
    await service.reconcile('p')
    const done = order.indexOf('status: done')
    expect(done).toBeGreaterThan(-1)
    expect(order[done + 1]).toBe('change')
  })

  it('gives every brief of a team the status command as {{status}}, allowed with no prompt when the brief has it', async () => {
    const withStatus = (role: LoadedRole): LoadedRole => ({
      ...role,
      brief: `${role.brief}\n\nWhere the issue stands: {{status}}`,
      placeholders: [...role.placeholders, 'status']
    })
    roles = roles.map((role) => (role.name === 'worker' ? withStatus(role) : role))
    await service.start('p', 'o/app#3')
    const line = `node ${STATUS} --file ${quote(paths.teamStatusFile('p', 'pair-1'))}`
    expect(readFileSync(paths.briefFile('p', 'pair-1', 'worker-1'), 'utf8')).toContain(
      `Where the issue stands: ${line}`
    )
    expect(runner.started[0]?.allowedTools).toEqual([
      `Bash(node ${SCRIPT} *)`,
      reads(),
      `Bash(node ${STATUS} *)`,
      names()
    ])

    // The reviewer's brief does not use it: no rule for it.
    openPullRequest((await service.records('p'))[0]?.branch ?? '')
    await report('worker-1', 'pr-opened', { pr: 12, sha: 'aaa1111' })
    await service.reconcile('p')
    expect(runner.started[1]).toMatchObject({
      name: 'hecaton-p-3-reviewer',
      allowedTools: [`Bash(node ${SCRIPT} *)`, reads(), names()]
    })
  })
})

describe('PairService: a team led by the taskmaster (#211)', () => {
  const REQUEST = '/code/hecaton/out/cli/request.cjs'
  const STATUS = '/code/hecaton/out/cli/status.cjs'
  const LEAD =
    'Lead issue o/app#3. Read it and decide whether it is planned first. Your brief has the steps.'

  beforeEach(() => {
    settings.rolesOn = { ...WORKER_AND_REVIEWER, taskmaster: true }
  })

  const record = async () => (await service.records('p'))[0]
  /** The app's answers to the team's requests, as the request command reads them. */
  const answers = async () =>
    (await events('pair-1'))
      .filter((event) => event.kind === 'app' && event.line.type.startsWith('request-'))
      .map((event) => event.line as Record<string, unknown>)
  const types = async () => (await events('pair-1')).map((event) => event.line.type)

  it('starts only the taskmaster, in the base folder, with the checkout prepared and its own first prompt', async () => {
    expect(await service.start('p', 'o/app#3')).toEqual({ started: true, pairId: 'pair-1' })
    const team = await record()
    expect(team).toMatchObject({
      status: 'running',
      branch: 'hecaton/3-issue-number-3',
      slot: { id: 'hecaton-1', kind: 'worktree' },
      assignment: {
        roles: [{ role: 'taskmaster' }, { role: 'worker' }, { role: 'reviewer' }],
        checkout: 'worktree'
      }
    })
    expect(team?.agents.map(({ id, sessionName }) => [id, sessionName])).toEqual([
      ['taskmaster-1', 'hecaton-p-3-taskmaster'],
      ['worker-1', 'hecaton-p-3-worker'],
      ['reviewer-1', 'hecaton-p-3-reviewer']
    ])
    expect(team?.agents.map((agent) => agent.sessionId !== null)).toEqual([true, false, false])
    expect(runner.started).toHaveLength(1)
    expect(runner.started[0]).toMatchObject({
      name: 'hecaton-p-3-taskmaster',
      cwd: repo.path,
      kickoff: LEAD,
      // Its report, request, status and naming commands, with no permission prompt.
      allowedTools: [
        `Bash(node ${SCRIPT} *)`,
        reads(),
        `Bash(node ${REQUEST} *)`,
        `Bash(node ${STATUS} *)`,
        names()
      ],
      skillsDir: SKILLS
    })
    const brief = readFileSync(runner.started[0]?.briefFile ?? '', 'utf8')
    expect(brief).toContain('# You are the taskmaster')
    const flags = `--log ${quote(paths.eventLog('p', 'pair-1'))} --agent taskmaster-1 --role taskmaster --token ${team?.agents[0]?.token}`
    expect(brief).toContain(`node ${SCRIPT} ${flags} needs-you`)
    expect(brief).toContain(`node ${REQUEST} ${flags} skip-step --step before`)
    expect(brief).toContain(`node ${STATUS} --file ${quote(paths.teamStatusFile('p', 'pair-1'))}`)
    // Nothing starts the worker while the taskmaster decides.
    await service.reconcile('p')
    await service.reconcile('p')
    expect(runner.started).toHaveLength(1)
  })

  it('starts the worker once the taskmaster skips the before step, as Start starts it without one', async () => {
    await service.start('p', 'o/app#3')
    await report('taskmaster-1', 'request', { request: 'skip-step', step: 'before' })
    await service.reconcile('p')
    expect(await answers()).toMatchObject([
      { type: 'request-done', step: 'before', outcome: 'skipped' }
    ])
    await service.reconcile('p')
    expect(runner.started.map((start) => start.name)).toEqual([
      'hecaton-p-3-taskmaster',
      'hecaton-p-3-worker'
    ])
    expect(runner.started[1]).toMatchObject({
      cwd: repo.path,
      kickoff: 'Start on issue o/app#3. Your brief has the steps.',
      allowedTools: [`Bash(node ${SCRIPT} *)`, reads(), names()]
    })
    const brief = readFileSync(runner.started[1]?.briefFile ?? '', 'utf8')
    expect(brief).toContain('# You are the worker')
    expect(brief).toContain(`\`${(await record())?.slot?.path}\``)
    expect(await types()).toContain('build-step-started')
    // Once.
    await service.reconcile('p')
    expect(runner.started).toHaveLength(2)
  })

  it('says so when the worker cannot be started after the skip, and tries again after a minute', async () => {
    await service.start('p', 'o/app#3')
    await report('taskmaster-1', 'request', { request: 'skip-step', step: 'before' })
    await service.reconcile('p')
    runner.untrusted.add(repo.path)
    await service.reconcile('p')
    expect((await record())?.attention).toEqual({
      kind: 'start-failed',
      message: `Could not start the build step: ${new WorkspaceNotTrustedError(repo.path).message}. Trying again in a minute.`
    })
    expect(await types()).not.toContain('build-step-started')

    runner.untrusted.clear()
    clock += 30_000
    await service.reconcile('p')
    expect(runner.started).toHaveLength(1)
    expect((await record())?.attention?.kind).toBe('start-failed')

    clock += 30_000
    await service.reconcile('p')
    expect(runner.started.map((start) => start.name)).toEqual([
      'hecaton-p-3-taskmaster',
      'hecaton-p-3-worker'
    ])
    expect(await types()).toContain('build-step-started')
    expect((await record())?.attention).toBeNull()
  })

  it('starts the worker after a skip in a project with the planner off, and refuses to start the before step there', async () => {
    await service.start('p', 'o/app#3')
    await report('taskmaster-1', 'request', { request: 'start-step', step: 'before' })
    await service.reconcile('p')
    expect(await answers()).toMatchObject([
      { type: 'request-refused', reason: 'This project has no role on at the before step.' }
    ])
    await service.reconcile('p')
    expect(runner.started.map((start) => start.name)).toEqual(['hecaton-p-3-taskmaster'])
    // It asks you, and once you answered, it skips.
    await report('taskmaster-1', 'needs-you', { question: 'Plan it?' })
    await report('taskmaster-1', 'request', { request: 'skip-step', step: 'before' })
    await service.reconcile('p')
    await service.reconcile('p')
    expect(runner.started.map((start) => start.name)).toEqual([
      'hecaton-p-3-taskmaster',
      'hecaton-p-3-worker'
    ])
  })

  it('starts the planner in the team when the taskmaster asks for the before step, and the worker once it has planned', async () => {
    settings.rolesOn = { ...WORKER_AND_REVIEWER, taskmaster: true, planner: true }
    await service.start('p', 'o/app#3')
    await report('taskmaster-1', 'request', { request: 'start-step', step: 'before' })
    await service.reconcile('p')
    expect((await record())?.agents.map((agent) => agent.id)).toEqual([
      'taskmaster-1',
      'worker-1',
      'reviewer-1',
      'planner-1'
    ])
    // As Clarify starts it: it asks you in its terminal.
    expect(runner.started.at(-1)).toMatchObject({
      name: 'hecaton-p-3-planner',
      kickoff: 'Clarify issue o/app#3 with the human. Your brief has the steps.'
    })
    await report('planner-1', 'planning')
    await service.reconcile('p')
    await service.reconcile('p')
    expect(runner.started.map((start) => start.name)).not.toContain('hecaton-p-3-worker')

    // The app stamps its answer with the real time: the planner reports after it.
    clock = Date.now() + 1000
    await report('planner-1', 'planned')
    await service.reconcile('p')
    expect(runner.started.at(-1)).toMatchObject({
      name: 'hecaton-p-3-worker',
      kickoff: 'Start on issue o/app#3. Your brief has the steps.'
    })
  })

  it('tells the worker to carry on when the branch had work at Start (#64)', async () => {
    await service.start('p', 'o/app#3')
    const checkout = (await record())?.slot?.path ?? ''
    writeFileSync(join(checkout, 'feature.txt'), 'work')
    git(checkout, 'add', 'feature.txt')
    git(checkout, 'commit', '--quiet', '-m', 'Work not pushed')
    await service.stop('p', 'pair-1')

    expect(await service.start('p', 'o/app#3')).toEqual({ started: true, pairId: 'pair-2' })
    // The taskmaster leads it all the same.
    expect(runner.started.at(-1)).toMatchObject({ name: 'hecaton-p-3-taskmaster', kickoff: LEAD })
    const lead = (await service.records('p')).find((pair) => pair.id === 'pair-2')?.agents[0]
    clock += 1000
    appendFileSync(
      paths.eventLog('p', 'pair-2'),
      `${JSON.stringify({ time: new Date(clock).toISOString(), agent: 'taskmaster-1', role: 'taskmaster', type: 'request', request: 'skip-step', step: 'before', token: lead?.token })}\n`
    )
    await service.reconcile('p')
    await service.reconcile('p')
    expect(runner.started.at(-1)?.kickoff).toBe(
      'Continue on issue o/app#3. Its branch hecaton/3-issue-number-3 already has work: read its commits and any open pull request from it, and carry on from there. If a pull request is open from it, continue that one and report pr-opened for it; do not open another. Your brief has the steps.'
    )
  })

  it('starts a removed taskmaster again with a first prompt of its own, and stops it with the team', async () => {
    await service.start('p', 'o/app#3')
    const session = (await record())?.agents[0]?.sessionId ?? ''
    await runner.remove(session)
    expect(await service.restart('p', 'pair-1', 'taskmaster-1')).toEqual({
      restarted: true,
      how: 'started'
    })
    expect(runner.started.at(-1)).toMatchObject({
      name: 'hecaton-p-3-taskmaster',
      kickoff:
        'You were started again. Run the status command and continue from what is there. Your brief has the steps.'
    })
    expect(await service.stop('p', 'pair-1')).toEqual({ stopped: true })
    const again = (await record())?.agents[0]?.sessionId
    expect(runner.sessions.find((candidate) => candidate.id === again)?.status).toBeNull()
  })

  // #212: woken when an agent failed, back to planning later on, and silent at its decision.
  describe('after its first decision (#212)', () => {
    const sessionOf = async (agentId: string) =>
      (await record())?.agents.find((agent) => agent.id === agentId)?.sessionId ?? ''
    /** The taskmaster skips the before step, and the worker starts. */
    async function building(): Promise<void> {
      await service.start('p', 'o/app#3')
      await report('taskmaster-1', 'request', { request: 'skip-step', step: 'before' })
      await service.reconcile('p')
      await service.reconcile('p')
      runner.update(await sessionOf('taskmaster-1'), { status: 'idle' })
    }

    it('types the failed line into the idle taskmaster once, and records it as a hand-off', async () => {
      await building()
      await report('worker-1', 'failed', { reason: 'The issue says both A and B.' })
      runner.update(await sessionOf('worker-1'), { status: 'idle' })
      await service.reconcile('p')
      await service.reconcile('p')
      expect(typed).toEqual([
        {
          sessionId: await sessionOf('taskmaster-1'),
          line: 'The worker failed. Run the status command and decide what to do.'
        }
      ])
      expect(
        (await events('pair-1')).filter(
          (event) => event.kind === 'app' && event.line.type === 'handoff-delivered'
        )
      ).toMatchObject([
        { line: { to: 'taskmaster-1', source: expect.stringMatching(/^worker-1 failed /) } }
      ])
    })

    it('sends the issue back to planning: the planner joins, and the worker reads the issue again once it planned', async () => {
      settings.rolesOn = { ...WORKER_AND_REVIEWER, taskmaster: true, planner: true }
      await building()
      await report('worker-1', 'failed', { reason: 'The issue says both A and B.' })
      await report('taskmaster-1', 'request', { request: 'start-step', step: 'before' })
      runner.update(await sessionOf('worker-1'), { status: 'idle' })
      await service.reconcile('p')
      expect(await answers()).toMatchObject([
        { type: 'request-done', step: 'before', outcome: 'skipped' },
        { type: 'request-done', step: 'before', outcome: 'started', agent: 'planner-1' }
      ])
      expect(runner.started.at(-1)).toMatchObject({
        name: 'hecaton-p-3-planner',
        kickoff: 'Clarify issue o/app#3 with the human. Your brief has the steps.'
      })

      // The app stamps its answer with the real time: the planner reports after it.
      clock = Date.now() + 1000
      await report('planner-1', 'planned')
      typed = []
      await service.reconcile('p')
      await service.reconcile('p')
      const worker = await sessionOf('worker-1')
      expect(typed.filter((line) => line.sessionId === worker)).toEqual([
        {
          sessionId: worker,
          line: 'The planner updated issue o/app#3. Read it again, and continue.'
        }
      ])
    })

    it('needs you when the taskmaster sits idle without deciding, types nothing into it, and stops once it decides', async () => {
      serviceOptions.stuckAfterMs = 60_000
      service = followed(new PairService(serviceOptions), eventCache)
      await service.start('p', 'o/app#3')
      runner.update(await sessionOf('taskmaster-1'), { status: 'idle' })
      clock += 30_000
      await service.reconcile('p')
      expect((await record())?.attention).toBeNull()

      clock += 31_000
      await service.reconcile('p')
      expect((await record())?.attention).toEqual({
        kind: 'lead-silent',
        message:
          'The taskmaster has not decided whether #3 is planned first. Ask it in its terminal, or stop the team.'
      })
      expect(typed).toEqual([])

      await report('taskmaster-1', 'request', { request: 'skip-step', step: 'before' })
      await service.reconcile('p')
      await service.reconcile('p')
      expect((await record())?.attention).toBeNull()
    })
  })
})

describe("PairService: the taskmaster's choice of a model and effort (#432)", () => {
  const REQUEST = '/code/hecaton/out/cli/request.cjs'

  beforeEach(() => {
    settings.rolesOn = { ...WORKER_AND_REVIEWER, taskmaster: true, planner: true }
    settings.leadChoosesModels = true
  })

  const record = async () => (await service.records('p'))[0]
  const agentOf = async (agentId: string) =>
    (await record())?.agents.find((agent) => agent.id === agentId)
  /** The app's answers to the team's requests, as the request command reads them. */
  const answers = async () =>
    (await events('pair-1'))
      .filter((event) => event.kind === 'app' && event.line.type.startsWith('request-'))
      .map((event) => event.line as Record<string, unknown>)
  const choose = (step: string, choice: { model?: string; effort?: string }) =>
    report('taskmaster-1', 'request', { request: 'choose', step, ...choice })
  const skipBefore = () =>
    report('taskmaster-1', 'request', { request: 'skip-step', step: 'before' })
  /** What the session of this name was started with, the last time. */
  const startOf = (name: string) => runner.started.filter((start) => start.name === name).at(-1)

  it('starts the worker on what the taskmaster chose for it, and keeps the choice in the assignment', async () => {
    await service.start('p', 'o/app#3')
    await choose('build', { model: 'sonnet', effort: 'high' })
    await skipBefore()
    await service.reconcile('p')
    expect(await answers()).toMatchObject([
      {
        type: 'request-done',
        request: expect.stringMatching(/^taskmaster-1 request /),
        step: 'build',
        outcome: 'chose',
        model: 'sonnet',
        effort: 'high',
        text: 'chose sonnet, high effort for the Worker.'
      },
      { type: 'request-done', step: 'before', outcome: 'skipped' }
    ])
    await service.reconcile('p')
    expect(startOf('hecaton-p-3-worker')).toMatchObject({ model: 'sonnet', effort: 'high' })
    expect(await agentOf('worker-1')).toMatchObject({ model: 'sonnet', effort: 'high' })
    expect((await record())?.assignment.roles).toEqual([
      { role: 'taskmaster', model: null, effort: null },
      {
        role: 'worker',
        model: 'sonnet',
        effort: 'high',
        chosen: { model: 'sonnet', effort: 'high' }
      },
      { role: 'reviewer', model: null, effort: null }
    ])
  })

  it('starts the reviewer on its choice once the pull request is reported, and the worker it chose nothing for on the defaults', async () => {
    await service.start('p', 'o/app#3')
    await choose('review', { effort: 'max' })
    await skipBefore()
    await service.reconcile('p')
    await service.reconcile('p')
    expect(startOf('hecaton-p-3-worker')).not.toHaveProperty('model')
    expect(startOf('hecaton-p-3-worker')).not.toHaveProperty('effort')
    openPullRequest((await record())?.branch ?? '')
    await report('worker-1', 'pr-opened', { pr: 12, sha: 'aaa1111' })
    await service.reconcile('p')
    expect(startOf('hecaton-p-3-reviewer')).toMatchObject({ effort: 'max' })
    expect(startOf('hecaton-p-3-reviewer')).not.toHaveProperty('model')
  })

  it('starts the planner the team adds at the before step on its choice', async () => {
    await service.start('p', 'o/app#3')
    await choose('before', { model: 'haiku' })
    await report('taskmaster-1', 'request', { request: 'start-step', step: 'before' })
    await service.reconcile('p')
    expect(await answers()).toMatchObject([
      { outcome: 'chose', step: 'before', text: 'chose haiku for the Planner.' },
      { outcome: 'started', step: 'before', agent: 'planner-1' }
    ])
    expect(startOf('hecaton-p-3-planner')).toMatchObject({ model: 'haiku' })
    expect(await agentOf('planner-1')).toMatchObject({ model: 'haiku', effort: null })
  })

  it('refuses every choice with the option off, and the worker runs on the defaults', async () => {
    settings.leadChoosesModels = false
    await service.start('p', 'o/app#3')
    await choose('build', { model: 'sonnet' })
    await skipBefore()
    await service.reconcile('p')
    await service.reconcile('p')
    expect(await answers()).toMatchObject([
      {
        type: 'request-refused',
        reason: 'This project does not let the Taskmaster choose models and effort.'
      },
      { type: 'request-done', outcome: 'skipped' }
    ])
    expect(startOf('hecaton-p-3-worker')).not.toHaveProperty('model')
    expect((await record())?.assignment.roles[1]).not.toHaveProperty('chosen')
  })

  it("refuses what the project sets for the role, and the worker keeps the project's setting", async () => {
    settings.roleModels = { worker: 'opus' }
    await service.start('p', 'o/app#3')
    await choose('build', { model: 'sonnet' })
    await choose('build', { effort: 'low' })
    await skipBefore()
    await service.reconcile('p')
    await service.reconcile('p')
    expect(await answers()).toMatchObject([
      { type: 'request-refused', reason: "The Worker's model is set in this project." },
      { type: 'request-done', outcome: 'chose', text: 'chose low effort for the Worker.' },
      { type: 'request-done', outcome: 'skipped' }
    ])
    expect(startOf('hecaton-p-3-worker')).toMatchObject({ model: 'opus', effort: 'low' })
  })

  it("lets the project's setting made after a choice win when the agent starts", async () => {
    await service.start('p', 'o/app#3')
    await choose('build', { model: 'sonnet', effort: 'high' })
    await service.reconcile('p')
    settings.roleModels = { worker: 'opus' }
    await skipBefore()
    await service.reconcile('p')
    await service.reconcile('p')
    expect(startOf('hecaton-p-3-worker')).toMatchObject({ model: 'opus', effort: 'high' })
    expect(await agentOf('worker-1')).toMatchObject({ model: 'opus', effort: 'high' })
  })

  it('refuses a choice once the agent at the step was started, and a restarted agent keeps what it ran on', async () => {
    await service.start('p', 'o/app#3')
    await choose('build', { model: 'sonnet', effort: 'high' })
    await skipBefore()
    await service.reconcile('p')
    await service.reconcile('p')
    await choose('build', { model: 'haiku' })
    await service.reconcile('p')
    expect((await answers()).at(-1)).toMatchObject({
      type: 'request-refused',
      reason: 'The Worker was already started. A choice counts only before its first start.'
    })

    // Removed, it starts again on what it ran on, even with a setting made since.
    settings.roleModels = { worker: 'opus' }
    await runner.remove((await agentOf('worker-1'))?.sessionId ?? '')
    expect(await service.restart('p', 'pair-1', 'worker-1')).toMatchObject({ how: 'started' })
    expect(runner.started.filter((start) => start.name === 'hecaton-p-3-worker')).toHaveLength(2)
    expect(startOf('hecaton-p-3-worker')).toMatchObject({ model: 'sonnet', effort: 'high' })
  })

  it("gives the taskmaster's brief the choose request only with the option on", async () => {
    await service.start('p', 'o/app#3')
    const on = readFileSync(paths.briefFile('p', 'pair-1', 'taskmaster-1'), 'utf8')
    const flags = `--log ${quote(paths.eventLog('p', 'pair-1'))} --agent taskmaster-1 --role taskmaster --token ${(await agentOf('taskmaster-1'))?.token}`
    expect(on).toContain(`node ${REQUEST} ${flags} choose --step <before|build|review|after>`)

    await service.stop('p', 'pair-1')
    settings.leadChoosesModels = false
    await service.start('p', 'o/app#3')
    const team = (await service.records('p')).find((pair) => pair.status === 'running')
    const off = readFileSync(paths.briefFile('p', team?.id ?? '', 'taskmaster-1'), 'utf8')
    expect(off).not.toContain(' choose --step')
    expect(off).toContain(
      "This project's settings choose the model and effort of every agent of your team."
    )
  })
})

describe('PairService: the taskmaster picks the role that runs a step (#222)', () => {
  /** A project role of the project, a variant of the built-in role at its step (#533). */
  function projectRole(name: string, title: string, step: 'before' | 'build' | 'review') {
    const base = roles.find((role) => role.source === 'built-in' && role.step === step)
    if (!base) throw new Error(`No built-in role at ${step}`)
    return variantRole(
      {
        name,
        title,
        description: `${title} of the project`,
        step,
        skills: [name],
        model: null,
        effort: null,
        brief: ''
      },
      base,
      { folder: 'work', file: `.hecaton/roles/${name}.md` }
    )
  }

  beforeEach(() => {
    settings.rolesOn = { ...WORKER_AND_REVIEWER, taskmaster: true, planner: true }
    roles = [
      ...roles,
      projectRole('gamedev', 'Game dev', 'build'),
      projectRole('tester', 'Game tester', 'review'),
      projectRole('designer', 'Game designer', 'before')
    ]
  })

  const record = async () => (await service.records('p'))[0]
  const agentOf = async (agentId: string) =>
    (await record())?.agents.find((agent) => agent.id === agentId)
  const answers = async () =>
    (await events('pair-1'))
      .filter((event) => event.kind === 'app' && event.line.type.startsWith('request-'))
      .map((event) => event.line as Record<string, unknown>)
  const pick = (step: string, name: string) =>
    report('taskmaster-1', 'request', { request: 'pick', step, name })
  const skipBefore = () =>
    report('taskmaster-1', 'request', { request: 'skip-step', step: 'before' })
  const startOf = (name: string) => runner.started.filter((start) => start.name === name).at(-1)
  const briefOf = (agentId: string) => readFileSync(paths.briefFile('p', 'pair-1', agentId), 'utf8')

  it("puts the picked role's agent at its step in place of the built-in role's, and starts it on that role's brief with its own skills", async () => {
    await service.start('p', 'o/app#3')
    await pick('build', 'gamedev')
    await skipBefore()
    await service.reconcile('p')
    expect(await answers()).toMatchObject([
      {
        type: 'request-done',
        request: expect.stringMatching(/^taskmaster-1 request /),
        step: 'build',
        outcome: 'picked',
        role: 'gamedev',
        text: 'picked Game dev for the build step.'
      },
      { type: 'request-done', step: 'before', outcome: 'skipped' }
    ])
    await service.reconcile('p')

    // Never two roles at one step: the worker's place is the game dev's.
    const team = await record()
    expect(team?.assignment.roles).toEqual([
      { role: 'taskmaster', model: null, effort: null },
      { role: 'gamedev', model: null, effort: null, picked: true },
      { role: 'reviewer', model: null, effort: null }
    ])
    expect(team?.agents.map(({ id, role, sessionName }) => ({ id, role, sessionName }))).toEqual([
      { id: 'taskmaster-1', role: 'taskmaster', sessionName: 'hecaton-p-3-taskmaster' },
      { id: 'gamedev-1', role: 'gamedev', sessionName: 'hecaton-p-3-gamedev' },
      { id: 'reviewer-1', role: 'reviewer', sessionName: 'hecaton-p-3-reviewer' }
    ])
    expect(runner.started.map((start) => start.name)).toEqual([
      'hecaton-p-3-taskmaster',
      'hecaton-p-3-gamedev'
    ])
    expect((await events('pair-1')).map((event) => event.line)).toContainEqual(
      expect.objectContaining({ type: 'build-step-started', agent: 'gamedev-1' })
    )
    const brief = briefOf('gamedev-1')
    expect(brief).toContain('# You are the worker')
    expect(brief).toContain(
      `--agent gamedev-1 --role gamedev --token ${(await agentOf('gamedev-1'))?.token}`
    )
    expect(brief).toContain(skillsParagraph(['hecaton:implementing', 'gamedev']))
  })

  it("gives the picked role its repo's own skills, from the repo's folder and never the team's checkout, at its start and on a restart (#538)", async () => {
    // A base folder of two repos: the game dev's, below it, with a skills folder, and another.
    mkdirSync(join(repo.path, '.claude', 'skills', 'gamedev'), { recursive: true })
    writeFileSync(join(repo.path, '.claude', 'skills', 'gamedev', 'SKILL.md'), '# Game dev\n')
    const other = { ...repo, name: 'web', folder: 'web', path: join(base.path, 'web') }
    service = followed(
      new PairService({
        ...serviceOptions,
        project: () => ({ baseFolder: base.path, repos: [repo, other], settings })
      }),
      eventCache
    )
    await service.start('p', 'o/app#3')
    await pick('build', 'gamedev')
    await skipBefore()
    await service.reconcile('p')
    await service.reconcile('p')
    const checkout = (await record())?.slot?.path
    expect(checkout).not.toBe(repo.path)
    // With two repos, a session's name has the repo's in it (#140).
    const plugin = repoSkillsPluginDir(paths.briefFile('p', 'pair-1', 'gamedev-1'))
    expect(startOf('hecaton-p-app-3-gamedev')).toMatchObject({
      cwd: base.path,
      skillsDir: SKILLS,
      repoSkillsDir: plugin
    })
    expect(readlinkSync(join(plugin, 'skills'))).toBe(join(repo.path, '.claude', 'skills'))
    // The taskmaster is a built-in role, with no repo of its own.
    expect(startOf('hecaton-p-app-3-taskmaster')).not.toHaveProperty('repoSkillsDir')

    // A restart on another model is a new start, and --resume keeps no plugin: given again.
    const gameDev = await agentOf('gamedev-1')
    runner.update(gameDev?.sessionId ?? '', { status: 'idle' })
    expect(
      await service.restartOnModel('p', 'pair-1', 'gamedev-1', { model: 'opus', effort: null })
    ).toMatchObject({ result: 'restarted' })
    expect(runner.started.at(-1)).toMatchObject({
      name: 'hecaton-p-app-3-gamedev',
      resume: `${gameDev?.sessionId}-uuid`,
      repoSkillsDir: plugin
    })
  })

  it('starts the picked role from a repo that is the base folder as before, with no repo of its own to add (#538)', async () => {
    mkdirSync(join(repo.path, '.claude', 'skills', 'gamedev'), { recursive: true })
    await service.start('p', 'o/app#3')
    await pick('build', 'gamedev')
    await skipBefore()
    await service.reconcile('p')
    await service.reconcile('p')
    expect(startOf('hecaton-p-3-gamedev')).toMatchObject({ cwd: repo.path, skillsDir: SKILLS })
    expect(startOf('hecaton-p-3-gamedev')).not.toHaveProperty('repoSkillsDir')
  })

  it('hands the picked role what its step gets: its pull request is reviewed, and a verdict comes back to it', async () => {
    await service.start('p', 'o/app#3')
    await pick('build', 'gamedev')
    await skipBefore()
    await service.reconcile('p')
    await service.reconcile('p')
    openPullRequest((await record())?.branch ?? '')
    await report('gamedev-1', 'pr-opened', { pr: 12, sha: 'aaa1111' })
    await report('gamedev-1', 'waiting')
    await service.reconcile('p')
    expect(startOf('hecaton-p-3-reviewer')).toBeDefined()
    await report('reviewer-1', 'verdict', { verdict: 'request-changes', sha: 'aaa1111' })
    runner.update((await agentOf('gamedev-1'))?.sessionId ?? '', { status: 'idle' })
    await service.reconcile('p')
    expect(typed).toEqual([
      {
        sessionId: (await agentOf('gamedev-1'))?.sessionId,
        line: 'The reviewer posted a verdict on PR #12. Read it and continue.'
      }
    ])
  })

  it("counts the approval of a reviewer's variant picked at review, as the reviewer's counts", async () => {
    roles = roles.map((role) =>
      role.name === 'reviewer' ? { ...role, approvalCounts: false } : role
    )
    roles = roles.map((role) => (role.name === 'tester' ? { ...role, approvalCounts: true } : role))
    await service.start('p', 'o/app#3')
    const [pair] = service.view('p').pairs
    if (!pair) throw new Error('No team.')
    // The reviewer's approval does not count here, so before the pick you approve.
    expect(service.agentsSource('p', pair).approver).toBe('you')
    await pick('review', 'tester')
    await service.reconcile('p')
    const [picked] = service.view('p').pairs
    if (!picked) throw new Error('No team.')
    expect(picked.agents.map((agent) => agent.id)).toEqual(['taskmaster-1', 'worker-1', 'tester-1'])
    expect(service.agentsSource('p', picked).approver).toBe('team')
    expect(service.agentsSource('p', picked).agents.map((agent) => agent.step)).toEqual([
      'lead',
      'build',
      'review'
    ])
  })

  it('runs the built-in role at a step it picked nothing for, and the built-in role it picked', async () => {
    await service.start('p', 'o/app#3')
    await pick('review', 'reviewer')
    await skipBefore()
    await service.reconcile('p')
    await service.reconcile('p')
    expect(await answers()).toMatchObject([
      { outcome: 'picked', text: 'picked Reviewer for the review step.' },
      { outcome: 'skipped' }
    ])
    expect((await record())?.agents.map((agent) => agent.id)).toEqual([
      'taskmaster-1',
      'worker-1',
      'reviewer-1'
    ])
    expect(runner.started.map((start) => start.name)).toEqual([
      'hecaton-p-3-taskmaster',
      'hecaton-p-3-worker'
    ])
  })

  it('adds the role picked at before when the step starts, and again at the round limit', async () => {
    settings.maxRounds = 1
    await service.start('p', 'o/app#3')
    await pick('before', 'designer')
    await report('taskmaster-1', 'request', { request: 'start-step', step: 'before' })
    await service.reconcile('p')
    expect(await answers()).toMatchObject([
      { outcome: 'picked', text: 'picked Game designer for the before step.' },
      { outcome: 'started', step: 'before', agent: 'designer-1' }
    ])
    expect(startOf('hecaton-p-3-designer')).toBeDefined()
    expect(briefOf('designer-1')).toContain('# You are the planner')
    expect(startOf('hecaton-p-3-planner')).toBeUndefined()

    // Its agent was started, so a second pick for the step is refused.
    await pick('before', 'planner')
    await service.reconcile('p')
    expect((await answers()).at(-1)).toMatchObject({
      type: 'request-refused',
      reason: 'The Game designer was already started. A pick counts only before its first start.'
    })
  })

  it('starts the role picked at before for a planning round at the round limit', async () => {
    settings.maxRounds = 1
    await service.start('p', 'o/app#3')
    await pick('before', 'designer')
    await skipBefore()
    await service.reconcile('p')
    await service.reconcile('p')
    openPullRequest((await record())?.branch ?? '')
    await report('worker-1', 'pr-opened', { pr: 12, sha: 'aaa1111' })
    await report('worker-1', 'waiting')
    await service.reconcile('p')
    await report('reviewer-1', 'verdict', { verdict: 'request-changes', sha: 'aaa1111' })
    await report('reviewer-1', 'waiting')
    runner.update((await agentOf('worker-1'))?.sessionId ?? '', { status: 'idle' })
    runner.update((await agentOf('reviewer-1'))?.sessionId ?? '', { status: 'idle' })
    await service.reconcile('p')
    expect((await record())?.agents.map((agent) => agent.id)).toEqual([
      'taskmaster-1',
      'worker-1',
      'reviewer-1',
      'designer-1'
    ])
    expect(startOf('hecaton-p-3-designer')).toBeDefined()
    expect(briefOf('designer-1')).toContain('## At the round limit')
    expect(
      (await events('pair-1')).filter((event) => event.line.type === 'planning-started')
    ).toMatchObject([{ line: { reason: 'round-limit', agent: 'designer-1' } }])
  })

  it('keeps the picked role across a Restart and a change of model', async () => {
    await service.start('p', 'o/app#3')
    await pick('build', 'gamedev')
    await skipBefore()
    await service.reconcile('p')
    await service.reconcile('p')
    const first = (await agentOf('gamedev-1'))?.sessionId ?? ''

    // Removed, it starts again as the game dev, on the worker's brief.
    await runner.remove(first)
    expect(await service.restart('p', 'pair-1', 'gamedev-1')).toMatchObject({ how: 'started' })
    expect(runner.started.filter((start) => start.name === 'hecaton-p-3-gamedev')).toHaveLength(2)
    expect(briefOf('gamedev-1')).toContain('# You are the worker')

    // Idle, it starts again on another model, as the game dev.
    const again = (await agentOf('gamedev-1'))?.sessionId ?? ''
    runner.update(again, { status: 'idle' })
    expect(
      await service.restartOnModel('p', 'pair-1', 'gamedev-1', { model: 'opus', effort: null })
    ).toMatchObject({ result: 'restarted' })
    expect(startOf('hecaton-p-3-gamedev')).toMatchObject({ model: 'opus' })
    expect(runner.started.some((start) => start.name === 'hecaton-p-3-worker')).toBe(false)
  })

  it("starts the picked role on the taskmaster's choice of model and effort, made before or after the pick", async () => {
    settings.leadChoosesModels = true
    await service.start('p', 'o/app#3')
    await report('taskmaster-1', 'request', { request: 'choose', step: 'build', model: 'sonnet' })
    await service.reconcile('p')
    await pick('build', 'gamedev')
    // In one run: a pick, then a choice for the step, which the picked role gets.
    await pick('review', 'tester')
    await report('taskmaster-1', 'request', { request: 'choose', step: 'review', effort: 'low' })
    await skipBefore()
    await service.reconcile('p')
    await service.reconcile('p')
    expect(startOf('hecaton-p-3-gamedev')).toMatchObject({ model: 'sonnet' })
    expect((await record())?.assignment.roles).toEqual([
      { role: 'taskmaster', model: null, effort: null },
      { role: 'gamedev', model: 'sonnet', effort: null, chosen: { model: 'sonnet' }, picked: true },
      { role: 'tester', model: null, effort: 'low', chosen: { effort: 'low' }, picked: true }
    ])
  })

  it('refuses a role that is off, at another step, or for a step whose agent has started', async () => {
    settings.rolesOn = { ...settings.rolesOn, gamedev: false }
    await service.start('p', 'o/app#3')
    await pick('build', 'gamedev')
    await pick('build', 'tester')
    await skipBefore()
    await service.reconcile('p')
    await service.reconcile('p')
    await pick('build', 'worker')
    await service.reconcile('p')
    expect(await answers()).toMatchObject([
      { type: 'request-refused', reason: 'The Game dev is off in this project.' },
      {
        type: 'request-refused',
        reason: 'The Game tester works at the review step, not the build step.'
      },
      { type: 'request-done', outcome: 'skipped' },
      {
        type: 'request-refused',
        reason: 'The Worker was already started. A pick counts only before its first start.'
      }
    ])
    expect(startOf('hecaton-p-3-worker')).toBeDefined()
  })

  it("lists the project's roles on at each step in the taskmaster's brief, with the pick request", async () => {
    settings.rolesOn = { ...settings.rolesOn, designer: false }
    await service.start('p', 'o/app#3')
    const brief = briefOf('taskmaster-1')
    const flags = `--log ${quote(paths.eventLog('p', 'pair-1'))} --agent taskmaster-1 --role taskmaster --token ${(await agentOf('taskmaster-1'))?.token}`
    expect(brief).toContain(
      `\`node /code/hecaton/out/cli/request.cjs ${flags} pick --step <step> --name <role>\``
    )
    expect(brief).toContain(
      'At the build step: `worker` (Worker, built in): Implements the issue and opens its pull request; `gamedev` (Game dev): Game dev of the project. At the review step: `reviewer` (Reviewer, built in): Reviews the pull request and gives a verdict; `tester` (Game tester): Game tester of the project.'
    )
    expect(brief).not.toContain('`designer`')
  })

  it('runs the built-in role at every step in a team with no taskmaster', async () => {
    settings.rolesOn = { ...WORKER_AND_REVIEWER }
    await service.start('p', 'o/app#3')
    expect((await record())?.agents.map((agent) => agent.id)).toEqual(['worker-1', 'reviewer-1'])
    expect(runner.started.map((start) => start.name)).toEqual(['hecaton-p-3-worker'])
  })
})

describe("PairService: keeping a team's agents in their checkout (#300)", () => {
  /** The guard's command line for an agent of pair-1, as the app writes it. */
  const guard = (agent: string, checkout: string | null): string =>
    guardCommandLine(
      { kind: 'node', script: SCRIPT },
      { log: paths.eventLog('p', 'pair-1'), agent, checkout }
    )

  it("starts every agent of a team with the guard for the team's checkout", async () => {
    await inReview()
    const checkout = (await service.records('p'))[0]?.slot?.path ?? null
    expect(checkout).toBe(join(repo.path, '.claude', 'worktrees', 'hecaton-1'))
    expect(runner.started.map((options) => [options.name, options.editGuard])).toEqual([
      ['hecaton-p-3-worker', guard('worker-1', checkout)],
      ['hecaton-p-3-reviewer', guard('reviewer-1', checkout)]
    ])
  })

  it('starts them exactly as before with the setting off', async () => {
    settings.keepInCheckout = false
    await inReview()
    expect(runner.started).toHaveLength(2)
    for (const options of runner.started) expect(Object.hasOwn(options, 'editGuard')).toBe(false)
  })

  it('guards a planner clarifying its issue, whose team has no checkout (#206)', async () => {
    settings.rolesOn = { ...WORKER_AND_REVIEWER, planner: true }
    await service.clarify('p', 'o/app#3')
    expect(runner.started[0]?.editGuard).toBe(guard('planner-1', null))
  })

  it('guards an agent started again after its session was removed, by the setting as it is then', async () => {
    const { reviewer } = await inReview()
    const checkout = (await service.records('p'))[0]?.slot?.path ?? null
    await runner.remove(reviewer)
    expect(await service.restart('p', 'pair-1', 'reviewer-1')).toMatchObject({ how: 'started' })
    expect(runner.started.at(-1)?.editGuard).toBe(guard('reviewer-1', checkout))

    // A change counts from the next start.
    settings.keepInCheckout = false
    await runner.remove((await service.records('p'))[0]?.agents[1]?.sessionId ?? '')
    expect(await service.restart('p', 'pair-1', 'reviewer-1')).toMatchObject({ how: 'started' })
    expect(Object.hasOwn(runner.started.at(-1) ?? {}, 'editGuard')).toBe(false)
  })
})

describe('PairService: an agent whose turn broke off before it reported (#518)', () => {
  const LINE =
    'Your turn ended before you reported. Continue where you left off. Your brief has the steps.'
  const WAIT = 60_000

  /** A team in review whose reviewer reported reviewing, with the wait shortened. */
  async function reviewing(usedUpUntil: () => number | null = () => null): Promise<string> {
    serviceOptions.stuckAfterMs = WAIT
    serviceOptions.usedUpUntil = usedUpUntil
    service = followed(new PairService(serviceOptions), eventCache)
    const { reviewer } = await inReview()
    await report('reviewer-1', 'reviewing')
    await service.reconcile('p')
    return reviewer
  }
  const continueLines = () => typed.filter((entry) => entry.line === LINE)

  it('types the line once the agent has sat idle the wait, counted from when it was last seen at work', async () => {
    const reviewer = await reviewing()
    const reported = (await events('pair-1')).at(-1)?.line.time
    // At work for longer than the wait: nothing yet.
    clock += 3 * WAIT
    await service.reconcile('p')
    expect(continueLines()).toEqual([])
    const atWork = clock

    runner.update(reviewer, { status: 'idle', state: 'done' })
    clock += 10_000
    await service.reconcile('p')
    clock = atWork + WAIT - 1
    await service.reconcile('p')
    expect(continueLines()).toEqual([])
    clock = atWork + WAIT
    await service.reconcile('p')
    expect(continueLines()).toEqual([{ sessionId: reviewer, line: LINE }])
    expect((await events('pair-1')).at(-1)?.line).toMatchObject({
      type: 'handoff-delivered',
      source: `app continue reviewer-1 ${reported}`,
      to: 'reviewer-1',
      text: LINE
    })
    expect((await service.records('p'))[0]?.attention).toBeNull()

    // Once: idle again with no report, it is not typed again, and the team
    // needs you. The app stamps the line with the real time, so the wait
    // after it counts from there.
    runner.update(reviewer, { status: 'idle', state: 'done' })
    await service.reconcile('p')
    clock = Date.now() + WAIT
    await service.reconcile('p')
    expect(continueLines()).toHaveLength(1)
    expect((await service.records('p'))[0]?.attention).toEqual({
      kind: 'did-not-continue',
      agent: 'reviewer-1',
      message:
        'The reviewer stopped before it reported, and did not go on after the app told it to continue. Look in its terminal.'
    })

    // It goes away once the agent reports again.
    await report('reviewer-1', 'verdict', { verdict: 'request-changes', sha: 'aaa1111' })
    await service.reconcile('p')
    expect((await service.records('p'))[0]?.attention).toBeNull()
  })

  it('types the line before the team counts as stuck, and the line counts as acting', async () => {
    greenChecks()
    const reviewer = await reviewing()
    const [worker] = (await service.records('p'))[0]?.agents ?? []
    runner.update(worker?.sessionId ?? '', { status: 'idle', state: 'done' })
    // Last seen at work now, and first seen idle in a later run.
    const atWork = clock
    runner.update(reviewer, { status: 'idle', state: 'done' })
    clock += 10_000
    await service.reconcile('p')
    clock = atWork + WAIT
    await service.reconcile('p')
    expect(continueLines()).toEqual([{ sessionId: reviewer, line: LINE }])
    expect(service.mergeView('p', 'pair-1')?.stuck).toBeUndefined()
  })

  it('waits while the usage is used up, and types the line once it resets', async () => {
    const resets = clock + 10 * WAIT
    const reviewer = await reviewing(() => resets)
    runner.update(reviewer, { status: 'idle', state: 'done' })
    await service.reconcile('p')
    clock = resets - 1
    await service.reconcile('p')
    expect(continueLines()).toEqual([])
    clock = resets
    await service.reconcile('p')
    expect(continueLines()).toEqual([{ sessionId: reviewer, line: LINE }])
  })
})
