// Carrying out the reconciler's decisions for pairs (design section 11, step 1,
// and stopping). Start requests and stop requests are queued per project and
// handled one run at a time: decide() says what to do, this does it. If a
// start fails at any step, nothing is left half-made: the slot is freed and
// the record is marked failed with the reason.

import { dirname } from 'node:path'
import type { PairsView, StartResult } from '../../shared/pairs'
import type { ProjectSettings, Repo } from '../../shared/projects'
import type { SlotManager, Slot } from '../checkouts/slots'
import { reportAllowRule, reportCommandLine, type ReportRuntime } from '../events/command'
import { appendAppEvent } from '../events/log'
import { newToken } from '../events/tokens'
import { ensurePrivateDir } from '../platform/files'
import type { AppPaths } from '../platform/paths'
import { workerKickoff, workerValues, writeBrief } from '../roles/builtin'
import type { LoadedRole } from '../roles/loader'
import { renderBrief } from '../roles/render'
import type { SessionRunner } from '../sessions/runner'
import { defaultAssignment, startingRoles } from './assignment'
import { decide, type IssueFacts } from './decide'
import { agentId, pairSessionName } from './naming'
import { isActive, PairStore, toPairView, type PairRecord } from './record'

export interface PairIssue {
  key: string
  number: number
  title: string
  url: string
  /** `owner/name`. */
  repo: string
  facts: IssueFacts
}

export interface PairServiceOptions {
  paths: AppPaths
  runner: SessionRunner
  slots(projectId: string): SlotManager
  roles(): LoadedRole[]
  project(
    projectId: string
  ): { baseFolder: string; repos: Repo[]; settings: ProjectSettings } | null
  /** The issues the project's issue list knows, by key. */
  issues(projectId: string): Map<string, PairIssue>
  reportRuntime: ReportRuntime
  onChange(projectId: string): void
  now?: () => number
}

type Pending =
  | { kind: 'start'; issueKey: string; force: boolean; done(result: StartResult): void }
  | { kind: 'stop'; pairId: string; done(result: { stopped: boolean; reason?: string }): void }

export class PairService {
  private readonly stores = new Map<string, PairStore>()
  private readonly queues = new Map<string, Pending[]>()
  private readonly runs = new Map<string, Promise<void>>()

  constructor(private readonly options: PairServiceOptions) {}

  /** The project's pairs, oldest first. */
  async records(projectId: string): Promise<PairRecord[]> {
    return (await this.store(projectId)).all()
  }

  /** The project's pairs as the window shows them. Synchronous once the store is loaded. */
  view(projectId: string): PairsView {
    return { projectId, pairs: (this.stores.get(projectId)?.all() ?? []).map(toPairView) }
  }

  /** Asks for a pair on an issue. `force` is "Start anyway" for a blocked issue. */
  start(projectId: string, issueKey: string, force = false): Promise<StartResult> {
    return new Promise((done) => this.enqueue(projectId, { kind: 'start', issueKey, force, done }))
  }

  /** Stops a pair. Its branch, checkout files and pull request are left as they are. */
  stop(projectId: string, pairId: string): Promise<{ stopped: boolean; reason?: string }> {
    return new Promise((done) => this.enqueue(projectId, { kind: 'stop', pairId, done }))
  }

  private enqueue(projectId: string, request: Pending): void {
    const queue = this.queues.get(projectId) ?? []
    queue.push(request)
    this.queues.set(projectId, queue)
    void this.reconcile(projectId)
  }

  /** One reconciler run for a project. Runs never overlap. */
  reconcile(projectId: string): Promise<void> {
    const previous = this.runs.get(projectId) ?? Promise.resolve()
    const run = previous.then(() => this.runOnce(projectId)).catch(() => {})
    this.runs.set(projectId, run)
    return run
  }

  private async runOnce(projectId: string): Promise<void> {
    const pending = this.queues.get(projectId) ?? []
    this.queues.set(projectId, [])
    if (pending.length === 0) return
    const project = this.options.project(projectId)
    const store = await this.store(projectId)
    const issues = this.options.issues(projectId)
    const requests = new Map(pending.map((request, index) => [String(index), request]))
    const actions = decide({
      cap: project?.settings.pairsAtOnce ?? 0,
      pairs: store.all().map(({ id, issueKey, status }) => ({ id, issueKey, status })),
      issues: new Map([...issues].map(([key, issue]) => [key, issue.facts])),
      starts: [...requests]
        .filter(([, request]) => request.kind === 'start')
        .map(([requestId, request]) => ({
          requestId,
          issueKey: (request as { issueKey: string }).issueKey,
          force: (request as { force: boolean }).force
        })),
      stops: [...requests]
        .filter(([, request]) => request.kind === 'stop')
        .map(([requestId, request]) => ({
          requestId,
          pairId: (request as { pairId: string }).pairId
        }))
    })

    for (const action of actions) {
      const request = requests.get(action.requestId)
      if (!request) continue
      if (action.type === 'refuse-start' && request.kind === 'start') {
        request.done({ started: false, reason: action.reason })
      } else if (action.type === 'refuse-stop' && request.kind === 'stop') {
        request.done({ stopped: false, reason: action.reason })
      } else if (action.type === 'start-pair' && request.kind === 'start') {
        const issue = issues.get(action.issueKey)
        request.done(
          project && issue
            ? await this.startPair(projectId, project, issue, store)
            : { started: false, reason: `${action.issueKey} is not in the issue list.` }
        )
      } else if (action.type === 'stop-pair' && request.kind === 'stop') {
        request.done(await this.stopPair(projectId, action.pairId, store))
      }
    }
  }

  private async startPair(
    projectId: string,
    project: NonNullable<ReturnType<PairServiceOptions['project']>>,
    issue: PairIssue,
    store: PairStore
  ): Promise<StartResult> {
    const now = this.options.now ?? Date.now
    const repo = project.repos.find(
      (candidate) => `${candidate.owner}/${candidate.name}` === issue.repo
    )
    if (!repo)
      return { started: false, reason: `${issue.repo} is not one of this project's repos.` }

    const roles = this.options.roles()
    const role = (name: string): LoadedRole | undefined =>
      roles.find((candidate) => candidate.name === name)
    const assignment = defaultAssignment({
      roles,
      firstPairUsesMainCheckout: project.settings.firstPairUsesMainCheckout,
      mainCheckoutInUse: store
        .all()
        .some(
          (pair) => isActive(pair) && pair.slot?.kind === 'main' && pair.repo.path === repo.path
        )
    })
    const starting = startingRoles(assignment, role)
    if (starting.length === 0) {
      return {
        started: false,
        reason: 'The built-in roles are not loaded, so there is no one to start.'
      }
    }

    const pairId = store.nextId()
    let record: PairRecord = {
      id: pairId,
      issueKey: issue.key,
      issueNumber: issue.number,
      issueTitle: issue.title,
      issueUrl: issue.url,
      repo: {
        owner: repo.owner,
        name: repo.name,
        path: repo.path,
        defaultBranch: repo.defaultBranch
      },
      assignment,
      slot: null,
      branch: null,
      agents: assignment.roles.map(({ role: name, model }) => ({
        id: agentId(name, 1),
        role: name,
        model,
        sessionName: pairSessionName(projectId, repo.name, issue.number, name),
        sessionId: null,
        startedAt: null,
        token: newToken()
      })),
      autoMerge: project.settings.autoMerge,
      status: 'starting',
      error: null,
      createdAt: now(),
      endedAt: null
    }
    const save = async (change: Partial<PairRecord>): Promise<void> => {
      record = { ...record, ...change }
      await store.put(record)
      this.options.onChange(projectId)
    }
    await save({})

    const slots = this.options.slots(projectId)
    let slot: Slot | null = null
    try {
      slot = await slots.acquire({
        repo,
        team: pairId,
        kind: assignment.checkout,
        limit: project.settings.pairsAtOnce,
        isTeamAlive: (team) => {
          const pair = store.get(team)
          return pair !== undefined && isActive(pair)
        }
      })
      await save({ slot: { id: slot.id, kind: slot.kind, path: slot.path } })
      const branch = await slots.prepare(slot, repo, { number: issue.number, title: issue.title })
      await save({ branch })

      const log = this.options.paths.eventLog(projectId, pairId)
      await ensurePrivateDir(dirname(log))
      await appendAppEvent(log, 'started', {
        issue: issue.key,
        agents: record.agents.map((agent) => agent.id)
      })

      const agents = structuredClone(record.agents)
      for (const name of starting) {
        const agent = agents.find((candidate) => candidate.role === name)
        const roleFile = role(name)
        if (!agent || !roleFile) throw new Error(`The role ${name} is not loaded.`)
        const report = reportCommandLine(this.options.reportRuntime, {
          log,
          agent: agent.id,
          role: name,
          token: agent.token
        })
        const brief = renderBrief(
          roleFile,
          workerValues({
            issue: { key: issue.key, number: issue.number, title: issue.title, url: issue.url },
            repo: { owner: repo.owner, name: repo.name, defaultBranch: repo.defaultBranch },
            checkout: slot.path,
            branch,
            report,
            maxRounds: project.settings.maxRounds
          })
        )
        const briefFile = this.options.paths.briefFile(projectId, pairId, agent.id)
        await writeBrief(briefFile, brief)
        agent.sessionId = await this.options.runner.start({
          name: agent.sessionName,
          cwd: project.baseFolder,
          kickoff: workerKickoff(issue.key),
          briefFile,
          allowedTools: [reportAllowRule(this.options.reportRuntime)]
        })
        agent.startedAt = now()
        await save({ agents: structuredClone(agents) })
      }
      await save({ status: 'running' })
      return { started: true, pairId }
    } catch (error) {
      const reason = error instanceof Error ? error.message : String(error)
      if (slot) await slots.free(slot, repo).catch(() => {})
      await save({ status: 'failed', error: reason, endedAt: now() })
      return { started: false, reason }
    }
  }

  private async stopPair(
    projectId: string,
    pairId: string,
    store: PairStore
  ): Promise<{ stopped: boolean; reason?: string }> {
    const record = store.get(pairId)
    if (!record) return { stopped: false, reason: 'No such pair.' }
    const problems: string[] = []
    for (const agent of record.agents) {
      if (!agent.sessionId) continue
      await this.options.runner.stop(agent.sessionId).catch((error: unknown) => {
        problems.push(`${agent.id}: ${error instanceof Error ? error.message : String(error)}`)
      })
    }
    if (record.slot) {
      const slot: Slot = { ...record.slot, heldBy: pairId, branch: record.branch }
      await this.options
        .slots(projectId)
        .free(slot, { ...record.repo, folder: record.repo.name })
        .catch(() => {})
    }
    const log = this.options.paths.eventLog(projectId, pairId)
    await appendAppEvent(log, 'stopped', {}).catch(() => {})
    await store.put({ ...record, status: 'stopped', endedAt: (this.options.now ?? Date.now)() })
    this.options.onChange(projectId)
    return problems.length > 0
      ? { stopped: true, reason: `Some sessions did not stop: ${problems.join('; ')}` }
      : { stopped: true }
  }

  private async store(projectId: string): Promise<PairStore> {
    let store = this.stores.get(projectId)
    if (!store) {
      store = new PairStore(this.options.paths.pairsFile(projectId))
      this.stores.set(projectId, store)
    }
    await store.load()
    return store
  }
}
