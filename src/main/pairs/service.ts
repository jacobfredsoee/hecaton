// Carrying out the reconciler's decisions for pairs (docs/wiki/reconciler.md).
// Start, stop and remove requests are held per project and handled one run at
// a time: decide() says what to do, this does it. If a start fails at any
// step, nothing is left half-made: the slot is freed and the record is marked
// failed with the reason. Each run then moves every running team on, as
// decideTeam() says: starting the agents at the review step once the pull
// request is confirmed, the agents at the after step once it is approved and
// signed off (#217), unless the team's lead decides about them (#219), and
// delivering hand-offs, with the trial merge that says who a conflict goes to
// (#218). Last, queued pairs start while there are free places (#100), and
// pairs waiting for their blockers move on, or leave the queue, as those
// blockers close or lose their pair (#117). A team that clarifies its issue (#206) is one planner with no
// checkout: it starts at once, and ends when its planner reports `planned`.
// At the round limit, a team that builds brings its planner in for a planning
// round (#207), when the project has a role at the before step on. A team's
// requests (#208) are answered first in its run, as decideRequests() says:
// each is carried out or refused once, with its answer written to the log.
// An answer to another agent (#209) is saved as a message file in the team's
// folder, and its agent is told to read it with a hand-off. A team's lead
// that sits idle without deciding whether its issue is planned first needs
// you (#212). A question the lead asks a librarian (#220) is saved as a
// message file, and a read-only librarian joins the team for it, which the
// app stops once it has answered or failed.

import { whoApproves, type Approver } from '../../shared/approval'
import type { ModelAndEffort } from '../../shared/models'
import { whenToRestart, type ModelRestart, type PairAgentsSource } from '../sessions/agents'
import { access } from 'node:fs/promises'
import { dirname, join } from 'node:path'
import { REQUEST_STEPS, type AppEventType, type RequestStep } from '../../shared/events'
import type { BlockerView } from '../../shared/issues'
import type {
  ClarifyResult,
  MergeResult,
  MergeView,
  PairAttention,
  PairDescription,
  PairStuck,
  PairsView,
  PairView,
  RemoveResult,
  RestartResult,
  StartResult
} from '../../shared/pairs'
import {
  ALL_GATES_ON,
  type GateSwitches,
  type ProjectSettings,
  type Repo
} from '../../shared/projects'
import type { SlotManager, Slot } from '../checkouts/slots'
import type { TrialMerge } from '../checkouts/trial-merge'
import {
  folderReadRule,
  reportAllowRule,
  reportCommandLine,
  requestAllowRule,
  requestCommandLine,
  teamStatusAllowRule,
  teamStatusCommandLine,
  type ReportRuntime
} from '../events/command'
import { appendAppEvent, type TeamEvent } from '../events/log'
import type { Forge, Pipeline, PullRequestInfo } from '../forge/forge'
import { ensurePrivateDir, writePrivateFile } from '../platform/files'
import type { AppPaths } from '../platform/paths'
import {
  clarifyKickoff,
  clarifyRestartKickoff,
  continueKickoff,
  leadKickoff,
  leadRestartKickoff,
  leadValues,
  librarianKickoff,
  librarianValues,
  plannerValues,
  questionKickoff,
  restartKickoff,
  reviewerKickoff,
  reviewerValues,
  stepKickoff,
  workerKickoff,
  workerValues,
  writeBrief
} from '../roles/builtin'
import { questionBrief } from '../roles/bar-brief'
import type { Step } from '../roles/format'
import type { LoadedRole } from '../roles/loader'
import { chooseEffort, chooseModel, chooseSkills } from '../roles/model'
import { renderBrief } from '../roles/render'
import { chooseSignOff, type SignOff } from '../roles/sign-off'
import { roleStartOptions } from '../roles/skills'
import { findWikiIndexes, wikiFolderOf, wikiIndexPaths, type WikiIndex } from '../roles/wiki'
import type { SessionInfo, SessionRunner } from '../sessions/runner'
import {
  clarifyAssignment,
  clarifyRole,
  defaultAssignment,
  questionRole,
  startingRoles,
  stepRole,
  teamApprovers
} from './assignment'
import { decideClarify } from './clarify'
import {
  decide,
  queuePlaces,
  whenUnblockedRefusal,
  workedOn,
  type Action,
  type IssueFacts,
  type PairFacts,
  type ReconcileState
} from './decide'
import {
  agentStep,
  isActive,
  isClarify,
  newTeamAgent,
  newTeamRecord,
  PairStore,
  toPairView,
  type PairRecord
} from './record'
import { decideAutoMerge, NO_AUTO_MERGE, needsYouPhase } from './automerge'
import { decideCleanup, type SessionFact } from './cleanup'
import { describePair } from './describe'
import { computeGates } from './gates'
import { mergeHold } from './hold'
import { decideSilentLead } from './lead'
import { decideLibrarianStops, questionLibrarians } from './librarian'
import { messageFileText } from './messages'
import { decideRequests, requestDone, type RequestAnswer, type RequestDone } from './requests'
import { decideStuck } from './stuck'
import {
  checksFailedOnHead,
  decideTeam,
  type PullRequestFact,
  type PullRequestHead,
  type ReviewIdentity,
  type TeamAgentFacts,
  type TeamDecision,
  type TeamState
} from './team'

export interface PairIssue {
  key: string
  number: number
  title: string
  url: string
  /** `owner/name`. */
  repo: string
  facts: IssueFacts
  /** Its "Blocked by" issues, for the Blockers gate. */
  blockers: BlockerView[]
}

export interface PairServiceOptions {
  paths: AppPaths
  runner: SessionRunner
  slots(projectId: string): SlotManager
  /**
   * Which files a pull request's head conflicts in with the default branch
   * on origin (#218), worked out in the repo's own folder without touching a
   * checkout: `trialMerge` in checkouts/trial-merge.ts.
   */
  trialMerge(repoPath: string, defaultBranch: string, head: string): Promise<TrialMerge>
  roles(): LoadedRole[]
  project(
    projectId: string
  ): { name?: string; baseFolder: string; repos: Repo[]; settings: ProjectSettings } | null
  /** The issues the project's issue list knows, by key. */
  issues(projectId: string): Map<string, PairIssue>
  /**
   * Whether the project's issue list is loaded and settled, so a queued pair
   * can be checked against it when its turn comes (#100). Left out: always.
   */
  issuesKnown?(projectId: string): boolean
  /**
   * When the project's issue list was last read in full, or null (#117). A
   * blocker whose pair merged after it may have closed with the merge.
   */
  issuesListedAt?(projectId: string): number | null
  reportRuntime: ReportRuntime
  /**
   * The skills that ship with the app (decision 40): every start and restart
   * of a pair's agent loads them, with its brief (docs/wiki/sessions.md).
   */
  skillsDir?: string
  onChange(projectId: string): void
  now?: () => number
  forge: Pick<
    Forge,
    | 'findPullRequest'
    | 'getPullRequest'
    | 'getChecks'
    | 'listReviews'
    | 'getDefaultBranchPipeline'
    | 'merge'
  >
  /**
   * A pair's merge gates changed (docs/wiki/merge-gates.md), or with no new
   * line in its log, whether it is stuck (#88) or where its questions stand
   * (#213): the agents view is sent again.
   */
  onGates?(projectId: string): void
  /**
   * Writes the status files of the project's teams that are due (#210). A
   * run calls it before it types a line to a team, so an agent the line wakes
   * reads the state that woke it; right after a team ends, while its log is
   * still followed, so its last file says how it ended; and at its end. It
   * never throws.
   */
  writeStatus?(projectId: string): Promise<void>
  /** A repo's default branch went red or green again, or a merged pair was cleaned up. */
  onRepoHealth?(projectId: string): void
  /**
   * A pair merged: its issue, and so a blocker of a waiting pair, may have
   * closed. The issue list is fetched again at once (#117).
   */
  onMerged?(projectId: string): void
  /**
   * A team that clarified its issue is done (#206): the planner updated the
   * issue, so the issue list is fetched again at once.
   */
  onPlanned?(projectId: string): void
  /** Attaches to a stopped session, which resumes it (see docs/wiki/claude-code-sessions.md). */
  resume?(projectId: string, sessionId: string): Promise<void>
  /** The events read so far from a pair's log. */
  events(projectId: string, pairId: string): TeamEvent[]
  /** The sessions as last listed, or null until the list has loaded once. */
  sessions(): SessionInfo[] | null
  /**
   * Types a hand-off line into a session, only if it is idle
   * (docs/wiki/typing-into-sessions.md).
   */
  typer: {
    typeWhenIdle(
      sessionId: string,
      line: string,
      cwd: string
    ): Promise<'typed' | 'not-idle' | 'gone'>
  }
  fileExists?(path: string): Promise<boolean>
  /**
   * How long a closed gate may go with nobody acting before the pair is
   * stuck, and a lead may sit idle without deciding whether its issue is
   * planned first (#212) or after the line about a question (#213). Tests
   * shorten it.
   */
  stuckAfterMs?: number
}

/** How long to wait before asking GitHub again about the same pair's pull request. */
const PULL_REQUEST_RECHECK_MS = 15_000
/** How long to wait before trying again to start an agent that failed to start. */
const START_RETRY_MS = 60_000
/** How long the inputs of a pair's merge gates are kept before GitHub is asked again. */
const GATES_RECHECK_MS = 20_000
/** How long a repo's default branch pipeline is kept before GitHub is asked again. */
const PIPELINE_RECHECK_MS = 30_000
/** How long to wait before auto-merge tries again after GitHub refused. */
const AUTO_MERGE_RETRY_MS = 60_000
/** How long after a merge its repo's default branch is watched, unless it is red. */
const WATCH_AFTER_MERGE_MS = 60 * 60_000

type Pending =
  | {
      kind: 'start'
      issueKey: string
      force: boolean
      whenUnblocked: boolean
      done(result: StartResult): void
    }
  | { kind: 'clarify'; issueKey: string; done(result: ClarifyResult): void }
  | { kind: 'stop'; pairId: string; done(result: { stopped: boolean; reason?: string }): void }
  | { kind: 'remove'; pairId: string; done(result: RemoveResult): void }
  | { kind: 'merge'; pairId: string; done(result: MergeResult): void }
  | {
      kind: 'auto-merge'
      pairId: string
      on: boolean
      done(result: { changed: boolean; reason?: string }): void
    }
  | { kind: 'restart'; pairId: string; agentId: string; done(result: RestartResult): void }
  | {
      kind: 'model'
      pairId: string
      agentId: string
      choice: ModelAndEffort
      done(result: ModelRestart): void
    }

export class PairService {
  private readonly stores = new Map<string, PairStore>()
  private readonly queues = new Map<string, Pending[]>()
  private readonly runs = new Map<string, Promise<void>>()
  /** Per pair: the last answer from GitHub about its pull request, and when. */
  private readonly pullRequests = new Map<string, { at: number; fact: PullRequestFact }>()
  /** Per pair: when starting an agent last failed. */
  private readonly startFailedAt = new Map<string, number>()
  /** Hand-offs typed in this run of the app, in case writing their event failed. */
  private readonly typed = new Set<string>()
  /**
   * Per pair: its merge gates, when they were last gathered, and from which
   * events, with the pull request's head as they read it.
   */
  private readonly merges = new Map<
    string,
    { at: number; inputs: string; view: MergeView; head: PullRequestHead | null }
  >()
  /**
   * Per pair: since when each closed gate has been seen closed (#88), and the
   * after step's hold seen on (#217).
   */
  private readonly closedSince = new Map<string, Map<PairStuck['gate'], number>>()
  /** Per pair: when one of its agents was last seen at work, or handed something (#88). */
  private readonly activeAt = new Map<string, number>()
  /** Per pair: its pull request's head commit, and when the app first saw it. */
  private readonly headsSeen = new Map<string, { sha: string; at: number }>()
  /** Per pair: what the trial merge of a head commit found (#218), once per head commit. */
  private readonly trialMerges = new Map<string, NonNullable<TeamState['trialMerge']>>()
  /** Per pair: when auto-merge last tried and GitHub refused. */
  private readonly autoMergeFailedAt = new Map<string, number>()
  /** Per pair: where its questions stood in its last run (#213), to send the view again when that changes. */
  private readonly questionsSeen = new Map<string, string>()
  /** Per repo: its default branch pipeline, and when it was read. */
  private readonly pipelines = new Map<string, { at: number; pipeline: Pipeline | null }>()
  /** Per project: its repos whose default branch failed after a merge, by `owner/name`. */
  private readonly red = new Map<string, Map<string, PairRecord['repo']>>()

  constructor(private readonly options: PairServiceOptions) {}

  /** The project's pairs, oldest first. */
  async records(projectId: string): Promise<PairRecord[]> {
    return (await this.store(projectId)).all()
  }

  /** The project's repos whose default branch failed after a merge, as `owner/name`. */
  redRepos(projectId: string): string[] {
    return [...(this.red.get(projectId)?.keys() ?? [])].sort()
  }

  /** A pair's pull request and merge gates, once it has reported a pull request. */
  mergeView(projectId: string, pairId: string): MergeView | null {
    return this.merges.get(`${projectId} ${pairId}`)?.view ?? null
  }

  /** The project's pairs as the window shows them. Synchronous once the store is loaded. */
  view(projectId: string): PairsView {
    const records = this.stores.get(projectId)?.all() ?? []
    const places = queuePlaces(records)
    return {
      projectId,
      pairs: records.map((record) => toPairView(record, places.get(record.id) ?? null))
    }
  }

  /**
   * A team as the agents pane shows it, and as its status file holds it
   * (#210), from the team's view: its facts the reconciler also reads, as it
   * reads them now: who approves from the gates as they are (#197), whether the
   * project has a role at the before step on (#207) and how long the lead
   * waits on a question (#213).
   */
  agentsSource(projectId: string, pair: PairView): PairAgentsSource {
    const project = this.options.project(projectId)
    const roles = this.options.roles()
    const stepOf = (role: string): Step | null =>
      roles.find((candidate) => candidate.name === role)?.step ?? null
    return {
      pairId: pair.id,
      issueKey: pair.issueKey,
      clarify: pair.clarify,
      repo: pair.repo,
      issueNumber: pair.issueNumber,
      title: pair.title,
      branch: pair.branch,
      status: pair.status,
      agents: pair.agents.map((agent) => ({ ...agent, step: agentStep(agent, stepOf) })),
      createdAt: pair.createdAt,
      endedAt: pair.endedAt,
      events: this.options.events(projectId, pair.id),
      maxRounds: project?.settings.maxRounds ?? 3,
      beforeStepOn: project ? this.beforeStepOn(project.settings) : false,
      ...this.questionWait(),
      attention: pair.attention,
      merge: this.mergeView(projectId, pair.id),
      autoMerge: pair.autoMerge,
      approver: this.approver(project?.settings.gates ?? ALL_GATES_ON, pair)
    }
  }

  /**
   * Asks for a pair on an issue. `force` is "Start anyway" for a blocked
   * issue. When every place is taken, the issue is queued instead (#100).
   * `whenUnblocked` is "Start when unblocked" (#117): a blocked issue is
   * queued to wait for its open blockers, each of which a pair must work on.
   */
  start(
    projectId: string,
    issueKey: string,
    force = false,
    whenUnblocked = false
  ): Promise<StartResult> {
    return new Promise((done) =>
      this.enqueue(projectId, { kind: 'start', issueKey, force, whenUnblocked, done })
    )
  }

  /**
   * Clarify (#206): starts a team of one planner on the issue, the role at
   * the before step the project has on, with no checkout. It is never
   * queued, takes no place under the cap, and starts on a blocked issue too.
   * Refused when the issue is not in the list, or a team runs on it or is
   * queued for it.
   */
  clarify(projectId: string, issueKey: string): Promise<ClarifyResult> {
    return new Promise((done) => this.enqueue(projectId, { kind: 'clarify', issueKey, done }))
  }

  /**
   * Why "Start when unblocked" cannot queue the issue now, or null when it
   * can (#117). Synchronous once the store is loaded.
   */
  whenUnblockedRefusal(projectId: string, issueKey: string, openBlockers: string[]): string | null {
    const records = this.stores.get(projectId)?.all() ?? []
    const listedAt = this.options.issuesListedAt?.(projectId) ?? null
    return whenUnblockedRefusal(issueKey, openBlockers, workedOn(records.map(facts), listedAt))
  }

  /** Takes a queued pair out of the queue, or one that left it without starting (#100). */
  remove(projectId: string, pairId: string): Promise<RemoveResult> {
    return new Promise((done) => this.enqueue(projectId, { kind: 'remove', pairId, done }))
  }

  /**
   * Merges a pair's pull request, from the Merge button (docs/wiki/merging.md).
   * The gates are worked out again from fresh GitHub reads first, and nothing
   * is merged while one is closed.
   */
  merge(projectId: string, pairId: string): Promise<MergeResult> {
    return new Promise((done) => this.enqueue(projectId, { kind: 'merge', pairId, done }))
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
    const project = this.options.project(projectId)
    const store = await this.store(projectId)
    // A pair merged in this run is cleaned up from the next one on.
    const mergedBefore = new Set(
      store
        .all()
        .filter((record) => record.status === 'merged')
        .map((record) => record.id)
    )
    for (const request of pending) {
      if (request.kind !== 'auto-merge') continue
      const record = store.get(request.pairId)
      if (!record || record.autoMerge === request.on || !isActive(record)) {
        request.done({ changed: false })
        continue
      }
      // A team that clarifies its issue never merges (#206).
      if (isClarify(record)) {
        request.done({ changed: false, reason: 'A team that clarifies an issue never merges.' })
        continue
      }
      // Your click on Merge is the approval: the app never merges it by itself (#197).
      if (request.on && project && this.approver(project.settings.gates, record) === 'you') {
        request.done({ changed: false, reason: NO_AUTO_MERGE })
        continue
      }
      await store.put({ ...record, autoMerge: request.on })
      this.autoMergeFailedAt.delete(`${projectId} ${record.id}`)
      this.options.onChange(projectId)
      request.done({ changed: true })
    }
    for (const request of pending) {
      if (request.kind !== 'restart') continue
      request.done(
        project
          ? await this.restartAgent(
              projectId,
              project,
              request.pairId,
              request.agentId,
              store
            ).catch((error: unknown) => ({
              restarted: false as const,
              reason: error instanceof Error ? error.message : String(error)
            }))
          : { restarted: false, reason: 'No such project.' }
      )
    }
    for (const request of pending) {
      if (request.kind !== 'model') continue
      request.done(
        project
          ? await this.restartAgentOnModel(projectId, project, request, store).catch(
              (error: unknown) => ({
                result: 'refused' as const,
                reason: error instanceof Error ? error.message : String(error)
              })
            )
          : { result: 'refused', reason: 'No such project.' }
      )
    }
    const merges = pending.filter((request) => request.kind === 'merge')
    const others = pending.filter(
      (request) =>
        request.kind !== 'merge' &&
        request.kind !== 'auto-merge' &&
        request.kind !== 'restart' &&
        request.kind !== 'model'
    )
    if (others.length > 0) await this.handleRequests(projectId, project, store, others)
    for (const request of merges) {
      request.done(
        project
          ? await this.mergePair(projectId, project, request.pairId, store, 'button').catch(
              (error: unknown) => ({
                merged: false as const,
                reason: error instanceof Error ? error.message : String(error)
              })
            )
          : { merged: false, reason: 'No such project.' }
      )
    }
    if (!project) return
    for (const record of store.all()) {
      if (record.status === 'running' && isClarify(record)) {
        await this.advanceClarify(projectId, project, record, store).catch((error: unknown) => {
          console.error(`Reconciling ${record.id} failed:`, error)
        })
      } else if (record.status === 'running') {
        await this.advance(projectId, project, record, store).catch((error: unknown) => {
          console.error(`Reconciling ${record.id} failed:`, error)
        })
      } else if (record.status === 'merged') {
        // Its log is read until it is cleaned up: a request to it is refused (#208).
        await this.answerRequests(projectId, project, record, store, null).catch(
          (error: unknown) => {
            console.error(`Answering the requests of ${record.id} failed:`, error)
          }
        )
        if (!mergedBefore.has(record.id)) continue
        await this.cleanUp(projectId, record, store).catch((error: unknown) => {
          console.error(`Cleaning up ${record.id} failed:`, error)
        })
      }
    }
    // A merge, a clean-up or a start that failed in this run may have freed a place.
    await this.advanceQueue(projectId, project, store).catch((error: unknown) => {
      console.error(`Starting the next queued pair of ${projectId} failed:`, error)
    })
    await this.watchDefaultBranches(projectId, store.all())
    await this.options.writeStatus?.(projectId)
  }

  private async handleRequests(
    projectId: string,
    project: ReturnType<PairServiceOptions['project']>,
    store: PairStore,
    pending: Pending[]
  ): Promise<void> {
    // A project that is gone starts and queues nothing.
    if (!project) {
      for (const request of pending) {
        if (request.kind === 'start' || request.kind === 'clarify') {
          request.done({ started: false, reason: 'No such project.' })
        }
      }
    }
    const requests = new Map(
      pending
        .filter((request) => project || (request.kind !== 'start' && request.kind !== 'clarify'))
        .map((request, index) => [String(index), request])
    )
    const of = <K extends Pending['kind']>(kind: K) =>
      [...requests].flatMap(([requestId, request]) =>
        request.kind === kind
          ? [{ requestId, request: request as Extract<Pending, { kind: K }> }]
          : []
      )
    const { state, issues } = this.queueState(projectId, project, store)
    const actions = decide({
      ...state,
      // Starts and Clarify (#206) in the order they came, so of two clicks on one issue the first wins.
      starts: [...requests].flatMap(([requestId, request]): ReconcileState['starts'] =>
        request.kind === 'start'
          ? [
              {
                requestId,
                issueKey: request.issueKey,
                force: request.force,
                whenUnblocked: request.whenUnblocked
              }
            ]
          : request.kind === 'clarify'
            ? [{ requestId, issueKey: request.issueKey, force: false, clarify: true }]
            : []
      ),
      stops: of('stop').map(({ requestId, request }) => ({ requestId, pairId: request.pairId })),
      removes: of('remove').map(({ requestId, request }) => ({ requestId, pairId: request.pairId }))
    })
    await this.carryOut(projectId, project, store, issues, actions, requests)
  }

  /** What decide() needs about the project's pairs, cap and issues, besides the requests. */
  private queueState(
    projectId: string,
    project: ReturnType<PairServiceOptions['project']>,
    store: PairStore
  ): {
    state: Omit<ReconcileState, 'starts' | 'stops' | 'removes'>
    issues: Map<string, PairIssue>
  } {
    const issues = this.options.issues(projectId)
    return {
      issues,
      state: {
        cap: project?.settings.pairsAtOnce ?? 0,
        pairs: store.all().map(facts),
        issues: new Map([...issues].map(([key, issue]) => [key, issue.facts])),
        issuesKnown: project !== null && (this.options.issuesKnown?.(projectId) ?? true),
        listedAt: this.options.issuesListedAt?.(projectId) ?? null
      }
    }
  }

  /** Carries out decide()'s actions in order, answering the requests they are for. */
  private async carryOut(
    projectId: string,
    project: ReturnType<PairServiceOptions['project']>,
    store: PairStore,
    issues: Map<string, PairIssue>,
    actions: Action[],
    requests: ReadonlyMap<string, Pending>
  ): Promise<void> {
    const notListed = (key: string): { started: false; reason: string } => ({
      started: false,
      reason: `${key} is not in the issue list.`
    })
    for (const action of actions) {
      const request = 'requestId' in action ? requests.get(action.requestId) : undefined
      if (
        action.type === 'refuse-start' &&
        (request?.kind === 'start' || request?.kind === 'clarify')
      ) {
        request.done({ started: false, reason: action.reason })
      } else if (action.type === 'start-clarify' && request?.kind === 'clarify') {
        const issue = issues.get(action.issueKey)
        request.done(
          project && issue
            ? await this.startClarify(projectId, project, issue, store)
            : notListed(action.issueKey)
        )
      } else if (action.type === 'refuse-stop' && request?.kind === 'stop') {
        request.done({ stopped: false, reason: action.reason })
      } else if (action.type === 'refuse-remove' && request?.kind === 'remove') {
        request.done({ removed: false, reason: action.reason })
      } else if (action.type === 'start-pair' && request?.kind === 'start') {
        const issue = issues.get(action.issueKey)
        request.done(
          project && issue
            ? await this.startPair(projectId, project, issue, store)
            : notListed(action.issueKey)
        )
      } else if (action.type === 'queue-pair' && request?.kind === 'start') {
        const issue = issues.get(action.issueKey)
        request.done(
          project && issue
            ? await this.queuePair(projectId, project, issue, { force: action.force }, store)
            : notListed(action.issueKey)
        )
      } else if (action.type === 'wait-pair' && request?.kind === 'start') {
        const issue = issues.get(action.issueKey)
        request.done(
          project && issue
            ? await this.queuePair(projectId, project, issue, { waitsFor: action.waitsFor }, store)
            : notListed(action.issueKey)
        )
      } else if (action.type === 'stop-pair' && request?.kind === 'stop') {
        request.done(await this.stopPair(projectId, action.pairId, store))
      } else if (action.type === 'remove-pair' && request?.kind === 'remove') {
        await store.remove(action.pairId)
        this.options.onChange(projectId)
        request.done({ removed: true })
      } else if (action.type === 'start-queued') {
        const record = store.get(action.pairId)
        const issue = issues.get(action.issueKey)
        if (project && issue && record?.status === 'queued') {
          await this.startQueued(projectId, project, issue, record, store)
        }
      } else if (action.type === 'leave-queue') {
        await this.leaveQueue(projectId, action.pairId, action.reason, store)
      } else if (action.type === 'keep-waiting' || action.type === 'move-on') {
        // Its open blockers changed, or all closed and it joins the line (#117).
        const record = store.get(action.pairId)
        if (record?.status !== 'queued' || record.waitsFor === null) continue
        await store.put({
          ...record,
          waitsFor: action.type === 'keep-waiting' ? action.waitsFor : null
        })
        this.options.onChange(projectId)
      }
    }
  }

  /**
   * Starts queued pairs while places are free (#100): after a stop, a merge,
   * a start that failed, or a raised cap. Moves waiting pairs on, or sends
   * them away, as their blockers close or lose their pair (#117), link by link
   * along a chain. Each pass moves every pair it acts on a step, from waiting
   * to in line to started or gone, so it ends.
   */
  private async advanceQueue(
    projectId: string,
    project: NonNullable<ReturnType<PairServiceOptions['project']>>,
    store: PairStore
  ): Promise<void> {
    const queued = store.all().filter((record) => record.status === 'queued').length
    for (let pass = 3 * queued; pass > 0; pass--) {
      const { state, issues } = this.queueState(projectId, project, store)
      const actions = decide({ ...state, starts: [], stops: [], removes: [] })
      if (actions.length === 0) return
      await this.carryOut(projectId, project, store, issues, actions, new Map())
    }
  }

  /**
   * Every place is taken: the issue waits its turn (#100). Or it waits for
   * its open blockers, with no place in line, from "Start when unblocked"
   * (#117). The record has no slot, branch or agents until it starts; those
   * are made then.
   */
  private async queuePair(
    projectId: string,
    project: NonNullable<ReturnType<PairServiceOptions['project']>>,
    issue: PairIssue,
    how: { force: boolean } | { waitsFor: string[] },
    store: PairStore
  ): Promise<StartResult> {
    const repo = repoOf(project, issue)
    if (!repo) {
      return { started: false, reason: `${issue.repo} is not one of this project's repos.` }
    }
    const now = (this.options.now ?? Date.now)()
    const pairId = store.nextId()
    await store.put({
      ...newTeamRecord({ id: pairId, issue, repo, createdAt: now }),
      // Worked out again when it starts, from what is running then.
      assignment: this.assignment(project, repo, store),
      agents: [],
      autoMerge: project.settings.autoMerge,
      status: 'queued',
      queuedAt: now,
      startAnyway: 'force' in how && how.force,
      waitsFor: 'waitsFor' in how ? how.waitsFor : null
    })
    this.options.onChange(projectId)
    if ('waitsFor' in how) {
      return { started: false, queued: true, pairId, place: null, waitsFor: how.waitsFor }
    }
    return {
      started: false,
      queued: true,
      pairId,
      place: queuePlaces(store.all()).get(pairId) ?? 1
    }
  }

  /** A queued pair's turn (#100). One that cannot start leaves the queue, with why. */
  private async startQueued(
    projectId: string,
    project: NonNullable<ReturnType<PairServiceOptions['project']>>,
    issue: PairIssue,
    queued: PairRecord,
    store: PairStore
  ): Promise<void> {
    const result = await this.startPair(projectId, project, issue, store, queued)
    // Refused before anything was made, it is still queued: it leaves the queue all the same.
    if (!result.started && store.get(queued.id)?.status === 'queued') {
      await this.leaveQueue(projectId, queued.id, result.reason, store)
    }
  }

  /** A queued pair that cannot start leaves the queue: failed, with the reason, and it needs you. */
  private async leaveQueue(
    projectId: string,
    pairId: string,
    reason: string,
    store: PairStore
  ): Promise<void> {
    const record = store.get(pairId)
    if (record?.status !== 'queued') return
    const now = (this.options.now ?? Date.now)()
    await store.put({ ...record, status: 'failed', error: reason, endedAt: now, waitsFor: null })
    this.options.onChange(projectId)
  }

  /**
   * The team's make-up for an issue in this repo, from the project's settings
   * and what runs: the roles it has on as they are now (#198). A running team
   * keeps the roles it started with.
   */
  private assignment(
    project: NonNullable<ReturnType<PairServiceOptions['project']>>,
    repo: Repo,
    store: PairStore
  ): ReturnType<typeof defaultAssignment> {
    return defaultAssignment({
      roles: this.options.roles(),
      rolesOn: project.settings.rolesOn,
      firstPairUsesMainCheckout: project.settings.firstPairUsesMainCheckout,
      roleModels: project.settings.roleModels,
      roleEfforts: project.settings.roleEfforts,
      mainCheckoutInUse: store
        .all()
        .some(
          (pair) => isActive(pair) && pair.slot?.kind === 'main' && pair.repo.path === repo.path
        )
    })
  }

  /**
   * Step 1: makes the pair and starts its roles at build, or in a team led
   * by a role at the lead step, only that role (#211): its roles at build
   * start once it has settled the before step. The checkout is prepared
   * either way. A queued pair (#100) keeps its id, and gets the team of the
   * moment it starts (#198); everything else is made now, as for a pair
   * started at once.
   */
  private async startPair(
    projectId: string,
    project: NonNullable<ReturnType<PairServiceOptions['project']>>,
    issue: PairIssue,
    store: PairStore,
    queued?: PairRecord
  ): Promise<{ started: true; pairId: string } | { started: false; reason: string }> {
    const now = this.options.now ?? Date.now
    const repo = repoOf(project, issue)
    if (!repo)
      return { started: false, reason: `${issue.repo} is not one of this project's repos.` }

    const roles = this.options.roles()
    const role = (name: string): LoadedRole | undefined =>
      roles.find((candidate) => candidate.name === name)
    const assignment = this.assignment(project, repo, store)
    const starting = startingRoles(assignment, role)
    // Who reviews, from the team and not from a name (#198).
    const reviewed = assignment.roles.some(({ role: name }) => role(name)?.step === 'review')
    // Who gets a question, from the team and not from a name (#213).
    const leadRole =
      assignment.roles.find(({ role: name }) => role(name)?.step === 'lead')?.role ?? null
    if (starting.length === 0) {
      return {
        started: false,
        reason: 'The built-in roles are not loaded, so there is no one to start.'
      }
    }

    const pairId = queued?.id ?? store.nextId()
    const repos = project.repos.map((candidate) => candidate.name)
    let record: PairRecord = {
      ...newTeamRecord({ id: pairId, issue, repo, createdAt: now() }),
      assignment,
      agents: assignment.roles.map((role) =>
        newTeamAgent({ projectId, repoName: repo.name, repos, issueNumber: issue.number, role })
      ),
      autoMerge: project.settings.autoMerge,
      status: 'starting',
      queuedAt: queued?.queuedAt ?? null,
      startAnyway: queued?.startAnyway ?? false,
      waitsFor: null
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
      const { branch, continued } = await slots.prepare(slot, repo, {
        number: issue.number,
        title: issue.title
      })
      await save({ branch })

      const log = this.options.paths.eventLog(projectId, pairId)
      await ensurePrivateDir(dirname(log))
      // The team's own folder (#208), with its messages folder (#209), readable
      // by you only. It stays when the team ends.
      await ensurePrivateDir(this.options.paths.teamDir(projectId, pairId))
      await ensurePrivateDir(this.options.paths.messagesDir(projectId, pairId))
      await appendAppEvent(log, 'started', {
        issue: issue.key,
        agents: record.agents.map((agent) => agent.id),
        // So the roles at build of a led team, started later, carry on from it (#64, #211).
        ...(continued ? { continued: true } : {})
      })

      const wiki = await this.wikiIndexes(project, { repoPath: repo.path, path: slot.path })
      const agents = structuredClone(record.agents)
      for (const name of starting) {
        const agent = agents.find((candidate) => candidate.role === name)
        const roleFile = role(name)
        if (!agent || !roleFile) throw new Error(`The role ${name} is not loaded.`)
        const { report, request } = this.commandLines(projectId, pairId, agent)
        const facts = { key: issue.key, number: issue.number, title: issue.title, url: issue.url }
        // The role that leads the issue has its own values and first prompt (#211).
        const lead = roleFile.step === 'lead'
        await this.writeAgentBrief(
          projectId,
          project,
          pairId,
          agent.id,
          roleFile,
          lead
            ? leadValues({
                issue: facts,
                repo: { owner: repo.owner, name: repo.name },
                report,
                request,
                messages: this.options.paths.messagesDir(projectId, pairId)
              })
            : workerValues({
                issue: facts,
                repo: { owner: repo.owner, name: repo.name, defaultBranch: repo.defaultBranch },
                checkout: slot.path,
                branch,
                report,
                messages: this.options.paths.messagesDir(projectId, pairId),
                maxRounds: project.settings.maxRounds,
                planning: clarifyRole(roles, project.settings.rolesOn) !== null,
                lead: leadRole,
                reviewed
              }),
          wiki,
          this.signOff(
            roleFile,
            assignment.roles.map((member) => member.role),
            { repo, report },
            wikiFolderOf(project.settings)
          )
        )
        agent.sessionId = await this.startAgentSession(
          projectId,
          project,
          pairId,
          agent,
          roleFile,
          {
            // An existing branch is continued, and the worker is told so (#64).
            kickoff: lead
              ? leadKickoff(issue.key)
              : continued
                ? continueKickoff(issue.key, branch)
                : workerKickoff(issue.key)
          }
        )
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

  /**
   * Clarify (#206): makes a team of one planner on the issue and starts it,
   * in the project's base folder, with its brief for an issue. No slot and no
   * branch: it reads the repo's own folder and changes no files. If the start
   * fails, the record is marked failed with the reason.
   */
  private async startClarify(
    projectId: string,
    project: NonNullable<ReturnType<PairServiceOptions['project']>>,
    issue: PairIssue,
    store: PairStore
  ): Promise<ClarifyResult> {
    const now = this.options.now ?? Date.now
    const repo = repoOf(project, issue)
    if (!repo) {
      return { started: false, reason: `${issue.repo} is not one of this project's repos.` }
    }
    const roles = this.options.roles()
    const assignment = clarifyAssignment({
      roles,
      rolesOn: project.settings.rolesOn,
      roleModels: project.settings.roleModels,
      roleEfforts: project.settings.roleEfforts
    })
    const planner = assignment?.roles[0]
    const roleFile = roles.find((candidate) => candidate.name === planner?.role)
    if (!assignment || !planner || !roleFile) {
      return {
        started: false,
        reason: 'No role in this project clarifies issues. Switch the Planner on in Settings.'
      }
    }

    const pairId = store.nextId()
    let record: PairRecord = {
      ...newTeamRecord({ id: pairId, issue, repo, createdAt: now() }),
      assignment,
      agents: [
        newTeamAgent({
          projectId,
          repoName: repo.name,
          repos: project.repos.map((candidate) => candidate.name),
          issueNumber: issue.number,
          role: planner
        })
      ],
      // It never merges.
      autoMerge: false,
      status: 'starting',
      queuedAt: null,
      startAnyway: false,
      waitsFor: null
    }
    const save = async (change: Partial<PairRecord>): Promise<void> => {
      record = { ...record, ...change }
      await store.put(record)
      this.options.onChange(projectId)
    }
    await save({})

    try {
      const [agent] = structuredClone(record.agents)
      if (!agent) throw new Error('The team has no agent.')
      const log = this.options.paths.eventLog(projectId, pairId)
      await ensurePrivateDir(dirname(log))
      await ensurePrivateDir(this.options.paths.teamDir(projectId, pairId))
      await ensurePrivateDir(this.options.paths.messagesDir(projectId, pairId))
      await appendAppEvent(log, 'started', { issue: issue.key, agents: [agent.id] })
      await this.writeAgentBrief(
        projectId,
        project,
        pairId,
        agent.id,
        roleFile,
        plannerValues({
          issue: { key: issue.key, number: issue.number, title: issue.title, url: issue.url },
          repo: { owner: repo.owner, name: repo.name },
          folder: repo.path,
          report: this.commandLines(projectId, pairId, agent).report
        }),
        // It reads the repo's own folder: it has no checkout.
        await this.wikiIndexes(project, { repoPath: repo.path, path: repo.path })
      )
      agent.sessionId = await this.startAgentSession(projectId, project, pairId, agent, roleFile, {
        kickoff: clarifyKickoff(issue.key)
      })
      agent.startedAt = now()
      await save({ agents: [agent], status: 'running' })
      return { started: true, pairId, sessionId: agent.sessionId }
    } catch (error) {
      const reason = error instanceof Error ? error.message : String(error)
      await save({ status: 'failed', error: reason, endedAt: now() })
      return { started: false, reason }
    }
  }

  /**
   * Moves a team that clarifies its issue on (#206): once its planner
   * reports `planned`, stops its session, keeping the conversation, marks the
   * team done and has the issue list fetched again. Until then there is
   * nothing to hand off: you answer the planner in its terminal. It has no
   * agent that leads, so each request to it is refused (#208).
   */
  private async advanceClarify(
    projectId: string,
    project: NonNullable<ReturnType<PairServiceOptions['project']>>,
    record: PairRecord,
    store: PairStore
  ): Promise<void> {
    await this.answerRequests(projectId, project, record, store, null)
    const sessions = this.options.sessions()
    const steps = decideClarify({
      events: this.options.events(projectId, record.id),
      sessions: record.agents.flatMap((agent) => {
        if (!agent.sessionId) return []
        const session = sessions?.find((candidate) => candidate.id === agent.sessionId)
        const state: SessionFact =
          sessions === null
            ? 'unknown'
            : !session
              ? 'gone'
              : session.status === null
                ? 'stopped'
                : 'running'
        return [{ sessionId: agent.sessionId, state }]
      })
    })
    for (const step of steps) {
      if (step.type === 'stop-sessions') {
        for (const sessionId of step.sessionIds) await this.options.runner.stop(sessionId)
      } else {
        const latest = store.get(record.id) ?? record
        await store.put({
          ...latest,
          status: 'done',
          attention: null,
          endedAt: (this.options.now ?? Date.now)()
        })
        // Its last status file, before its log is let go (#210).
        await this.options.writeStatus?.(projectId)
        this.options.onChange(projectId)
        this.options.onPlanned?.(projectId)
      }
    }
  }

  /** Moves a running team on: steps 2 to 6 of the reconciler (docs/wiki/reconciler.md). */
  private async advance(
    projectId: string,
    project: NonNullable<ReturnType<PairServiceOptions['project']>>,
    record: PairRecord,
    store: PairStore
  ): Promise<void> {
    if (!record.branch || !record.slot) return
    const now = (this.options.now ?? Date.now)()
    const cached = this.pullRequests.get(record.id)
    let state = await this.teamState(projectId, project, record, record.branch, now)
    let decision = decideTeam(state)
    // Requests first (#208), before GitHub is asked anything, so the request
    // command's wait is short. A start changes the team: it is read again.
    if (await this.answerRequests(projectId, project, record, store, { state, decision })) {
      const latest = store.get(record.id) ?? record
      state = await this.teamState(projectId, project, latest, record.branch, now)
      decision = decideTeam(state)
    }
    if (decision.lookUpPullRequest && (!cached || now - cached.at >= PULL_REQUEST_RECHECK_MS)) {
      const answer: PullRequestFact = await this.options.forge
        .findPullRequest({ owner: record.repo.owner, name: record.repo.name }, record.branch)
        .then(
          (pr) => (pr ? { number: pr.number, open: pr.state === 'open' } : null),
          () => 'unavailable' as const
        )
      // A failed look keeps the last answer, so its alert does not come and go.
      const fact = answer === 'unavailable' && cached ? cached.fact : answer
      this.pullRequests.set(record.id, { at: now, fact })
      state = { ...state, pullRequest: fact }
      decision = decideTeam(state)
    }

    // Step 5 comes first: a hand-off to fix the head (#88) reads the pull
    // request as GitHub shows it after the team's latest report.
    await this.updateGates(projectId, record, decision.reported, state, now)
    const head = this.merges.get(`${projectId} ${record.id}`)?.head ?? null
    if (head !== state.head) {
      state = { ...state, head }
      decision = decideTeam(state)
    }
    // Who a conflict goes to (#218): the trial merge of the head, once per head commit.
    if (decision.lookUpConflict && head) {
      const key = `${projectId} ${record.id}`
      const result = await this.options
        .trialMerge(record.repo.path, record.repo.defaultBranch, head.sha)
        .catch((error: unknown) => ({
          error: error instanceof Error ? error.message : String(error)
        }))
      this.trialMerges.set(key, { sha: head.sha, ...result })
      state = { ...state, trialMerge: this.trialMerges.get(key) ?? null }
      decision = decideTeam(state)
    }

    let attention = decision.attention
    const log = this.options.paths.eventLog(projectId, record.id)
    // The build step of a led team, once its lead has settled the before step
    // (#211), with the worker's first prompt: to carry on from the issue's
    // branch when it had work at Start (#64).
    if (decision.build) {
      const { agentIds, continued } = decision.build
      const kickoff = continued
        ? continueKickoff(record.issueKey, record.branch)
        : workerKickoff(record.issueKey)
      attention =
        (await this.retryStart(`${record.id} build`, 'build step', now, record, store, () =>
          this.startStepAgents(projectId, project, record, store, state, {
            agentIds,
            pr: null,
            kickoff,
            event: { type: 'build-step-started', fields: {} }
          })
        )) ?? attention
    }
    // The review step, on the confirmed pull request (#198).
    if (decision.start) {
      const { agentIds, pr } = decision.start
      const kickoff = reviewerKickoff(pr, record.issueKey)
      attention =
        (await this.retryStart(record.id, 'review', now, record, store, async () => {
          await this.startStepAgents(projectId, project, record, store, state, {
            agentIds,
            pr,
            kickoff,
            event: { type: 'reviewer-started', fields: { pr } }
          })
          this.pullRequests.delete(record.id)
        })) ?? attention
    }
    // The after step (#217), on the approved, signed-off pull request. Started
    // because the lead of a led team did not decide whether it runs (#219),
    // its event names that lead's role, so the timeline says so.
    if (decision.after) {
      const { agentIds, pr, undecided } = decision.after
      // Whether its pull request is approved: from the team.
      const approved = state.agents.some((agent) => agent.approvalCounts)
      const kickoff = librarianKickoff(record.issueKey, pr, approved)
      attention =
        (await this.retryStart(`${record.id} after`, 'after step', now, record, store, () =>
          this.startStepAgents(projectId, project, record, store, state, {
            agentIds,
            pr,
            kickoff,
            event: {
              type: 'after-step-started',
              fields: { pr, ...(undecided ? { undecided } : {}) }
            }
          })
        )) ?? attention
    }

    // The team's status file says what this run found before any line is
    // typed, so an agent the line wakes reads the state that woke it (#210).
    await this.options.writeStatus?.(projectId)

    // A planning round at the round limit (#207). A start that fails is
    // tried again after a minute, as for the agents at review.
    if (decision.plan) {
      const plan = decision.plan
      const key = `${record.id} planning`
      // A line to type goes ahead at once, whenever a start last failed.
      if (plan.type === 'type') this.startFailedAt.delete(key)
      attention =
        (await this.retryStart(key, 'planning round', now, record, store, () =>
          this.startPlanning(projectId, project, record, store, plan)
        )) ?? attention
    }

    for (const handoff of decision.deliver) {
      const key = `${record.id} ${handoff.source}>${handoff.to}`
      if (this.typed.has(key)) continue
      const result = await this.options.typer.typeWhenIdle(
        handoff.sessionId,
        handoff.line,
        project.baseFolder
      )
      if (result !== 'typed') continue
      this.typed.add(key)
      this.activeAt.set(`${projectId} ${record.id}`, now)
      // Why the files of a conflict could not be worked out goes to the app's log (#218).
      if (handoff.why) {
        console.warn(
          `${record.issueKey}: ${handoff.why} ${handoff.to} was told with the usual line.`
        )
      }
      await appendAppEvent(log, 'handoff-delivered', {
        source: handoff.source,
        to: handoff.to,
        text: handoff.line,
        ...(handoff.conflict ? { conflict: handoff.conflict } : {}),
        ...(handoff.why ? { why: handoff.why } : {}),
        ...(handoff.message ? { message: handoff.message } : {})
      })
    }

    // A librarian started for a question, once it has answered or failed and
    // finished its turn (#220): its session is stopped, which keeps its
    // conversation, and it stays listed with the team. Once, by the log.
    for (const stop of decideLibrarianStops({ agents: state.agents, events: state.events })) {
      const key = `${record.id} ${stop.source}>stop`
      if (this.typed.has(key)) continue
      const stopped = await this.options.runner.stop(stop.sessionId).then(
        () => true,
        (error: unknown) => {
          console.warn(`${record.issueKey}: could not stop ${stop.agentId}:`, error)
          return false
        }
      )
      if (!stopped) continue
      this.typed.add(key)
      await appendAppEvent(log, 'agent-stopped', { agent: stop.agentId, source: stop.source })
    }

    // A lead that stays silent at its decision needs you (#212), when nothing
    // else about the team does. Nothing is typed into it for this.
    attention ??= decideSilentLead({
      agents: state.agents,
      events: state.events,
      issueKey: record.issueKey,
      sessionsKnown: state.sessionsKnown,
      now,
      ...(this.options.stuckAfterMs !== undefined
        ? { silentAfterMs: this.options.stuckAfterMs }
        : {})
    })

    const current = store.get(record.id)
    if (current && !sameAttention(current.attention, attention)) {
      await store.put({ ...current, attention })
      this.options.onChange(projectId)
    }

    this.updateStuck(projectId, store.get(record.id) ?? record, state, now)
    this.noteQuestions(projectId, record.id, state, now)
    await this.autoMerge(projectId, project, record.id, store, state, now)
  }

  /**
   * Sends the agents view again when a question's standing changed with no
   * new line in the log (#213): a lead that sat idle the wait after its line,
   * or that stopped or is gone, lets the question come to you.
   */
  private noteQuestions(projectId: string, pairId: string, state: TeamState, now: number): void {
    const key = `${projectId} ${pairId}`
    const standing = JSON.stringify(
      this.describe(state, now).questions.map((question) => question.state)
    )
    const seen = this.questionsSeen.get(key)
    this.questionsSeen.set(key, standing)
    if (seen !== undefined && seen !== standing) this.options.onGates?.(projectId)
  }

  /**
   * Whether the pair is stuck (#88): every agent idle, the pull request open,
   * and a gate closed with nobody acting on it for a few minutes. Kept with
   * the merge view, which the window and what needs you both read.
   */
  private updateStuck(projectId: string, record: PairRecord, state: TeamState, now: number): void {
    const key = `${projectId} ${record.id}`
    const atWork = state.agents.some(
      (agent) =>
        agent.session !== null &&
        agent.session !== 'unlisted' &&
        agent.session.status !== null &&
        agent.session.status !== 'idle'
    )
    if (atWork) this.activeAt.set(key, now)
    const entry = this.merges.get(key)
    if (!entry) return
    // An agent never started is not at work: the agent at the after step
    // waits for its start (#217), and the pair may be stuck on its hold. A
    // librarian started for a question (#220) is stopped once it is done.
    const started = state.agents.filter((agent) => agent.session !== null && !agent.forQuestion)
    const allIdle =
      state.sessionsKnown &&
      started.length > 0 &&
      started.every((agent) => agent.session !== 'unlisted' && agent.session?.status === 'idle')
    const lastEvent = Math.max(
      ...state.events
        .filter((event) => event.kind === 'app' || event.rejected === null)
        .map((event) => Date.parse(event.line.time))
        .filter((time) => !Number.isNaN(time))
    )
    const closed = this.closedSince.get(key)
    const stuck = decideStuck({
      allIdle,
      needsYou: record.attention !== null || needsYouPhase(this.describe(state, now).phase),
      pullRequestOpen: entry.head?.open ?? false,
      gates: entry.view.gates.map((gate) => ({
        gate,
        closedSince: closed?.get(gate.name) ?? null
      })),
      hold: entry.view.hold
        ? { hold: entry.view.hold, since: closed?.get('after-step') ?? null }
        : null,
      lastActivityAt: Math.max(record.createdAt, lastEvent, this.activeAt.get(key) ?? 0),
      now,
      ...(this.options.stuckAfterMs !== undefined
        ? { stuckAfterMs: this.options.stuckAfterMs }
        : {})
    })
    if (JSON.stringify(stuck ?? undefined) === JSON.stringify(entry.view.stuck)) return
    const view: MergeView = { ...entry.view }
    if (stuck) view.stuck = stuck
    else delete view.stuck
    entry.view = view
    this.options.onGates?.(projectId)
  }

  /**
   * Step 6: merges a pair with auto-merge on once every gate is open
   * (docs/wiki/merging.md).
   */
  private async autoMerge(
    projectId: string,
    project: NonNullable<ReturnType<PairServiceOptions['project']>>,
    pairId: string,
    store: PairStore,
    state: TeamState,
    now: number
  ): Promise<void> {
    const record = store.get(pairId)
    if (!record) return
    const key = `${projectId} ${pairId}`
    const merge = this.merges.get(key)
    const decision = decideAutoMerge({
      autoMerge: record.autoMerge,
      approver: this.approver(state.gateSwitches, record),
      status: record.status,
      attention: record.attention,
      description: this.describe(state, now),
      gates: merge?.view.gates ?? null,
      hold: merge?.view.hold ?? null
    })
    if (!decision.merge) return
    const failedAt = this.autoMergeFailedAt.get(key)
    if (failedAt !== undefined && now - failedAt < AUTO_MERGE_RETRY_MS) return
    // The same path as the button: gates from fresh reads, then the merge pinned to the head.
    const result = await this.mergePair(projectId, project, pairId, store, 'auto')
    if (result.merged) {
      this.autoMergeFailedAt.delete(key)
      return
    }
    this.autoMergeFailedAt.set(key, now)
    const latest = this.merges.get(key)
    if (latest) {
      latest.view = { ...latest.view, autoMergeProblem: result.reason }
      this.options.onGates?.(projectId)
    }
  }

  /** Where a pair stands, as the strip shows it, for the rules that hold auto-merge back. */
  private describe(state: TeamState, now: number): PairDescription {
    const sessions = this.options.sessions()
    return describePair({
      agents: state.agents.map((agent) => {
        const session = sessions?.find((candidate) => candidate.id === agent.sessionId)
        return {
          id: agent.id,
          role: agent.role,
          step: agent.step,
          startedAt: agent.startedAt,
          session: agent.sessionId
            ? session
              ? { status: session.status, waitingFor: session.waitingFor }
              : sessions === null
                ? ('unknown' as const)
                : ('unlisted' as const)
            : null
        }
      }),
      events: state.events,
      maxRounds: state.maxRounds,
      now,
      beforeStepOn: state.beforeStepOn,
      // The wait for the lead on a question, as the window has it (#213).
      ...this.questionWait()
    })
  }

  /**
   * Answers a team's requests (#208): decideRequests says what, this carries
   * out what it accepts and writes every answer to the log, `request-done`
   * or `request-refused`, so each request is answered once, also across a
   * restart of the app. A team that builds its issue gives `path`, what
   * decideTeam says of it at the start of its run. A team that clarifies its
   * issue, or a merged one, gives none: it has no agent that leads, or does
   * not run, so each request to it is refused. Returns whether the team's
   * record changed.
   */
  private async answerRequests(
    projectId: string,
    project: NonNullable<ReturnType<PairServiceOptions['project']>>,
    record: PairRecord,
    store: PairStore,
    path: { state: TeamState; decision: TeamDecision } | null
  ): Promise<boolean> {
    const events = path?.state.events ?? this.options.events(projectId, record.id)
    if (!events.some((event) => event.kind === 'agent' && event.line.type === 'request')) {
      return false
    }
    const roles = this.options.roles()
    const title = (name: string): string =>
      roles.find((candidate) => candidate.name === name)?.title ?? name
    const stepRoles: Partial<Record<RequestStep, string>> = {}
    for (const step of REQUEST_STEPS) {
      const role = stepRole(roles, project.settings.rolesOn, step)
      if (role) stepRoles[step] = role.title
    }
    // The role a question is asked of (#220), by its facts.
    const asked = questionRole(roles, project.settings.rolesOn)
    const answers = decideRequests({
      running: record.status === 'running',
      agents: (path?.state.agents ?? this.agentFacts(record)).map((agent) => ({
        ...agent,
        title: title(agent.role)
      })),
      events,
      stepRoles,
      questionRole: asked ? { name: asked.name, title: asked.title } : null,
      reached: path?.decision.reached ?? { review: false, after: false },
      sessionsKnown: this.options.sessions() !== null,
      now: (this.options.now ?? Date.now)()
    })
    const log = this.options.paths.eventLog(projectId, record.id)
    let changed = false
    for (const answer of answers) {
      // In case writing the answer fails: in this run of the app, never twice.
      const key = `${record.id} ${answer.source}>answer`
      if (this.typed.has(key)) continue
      let result: { done: RequestDone } | { refused: string }
      if (answer.type === 'refuse') {
        result = { refused: answer.reason }
      } else if (!path) {
        // Only a team that builds its issue has an agent that leads it (#211).
        continue
      } else {
        result = await this.carryOutRequest(projectId, project, record, store, answer, path).catch(
          (error: unknown) => {
            const why = error instanceof Error ? error.message : String(error)
            return {
              refused:
                answer.type === 'answer'
                  ? `Could not save the answer: ${why}`
                  : answer.type === 'ask-librarian'
                    ? `Could not ask a librarian: ${why}`
                    : `Could not start the ${answer.step} step: ${why}`
            }
          }
        )
      }
      this.typed.add(key)
      if (answer.type === 'start' || answer.type === 'ask-librarian') changed = true
      if ('refused' in result) {
        await appendAppEvent(log, 'request-refused', {
          request: answer.source,
          reason: result.refused
        })
      } else {
        await appendAppEvent(log, 'request-done', { ...result.done })
      }
    }
    if (changed) this.options.onChange(projectId)
    return changed
  }

  /**
   * Carries out a request decideRequests accepted (#208). A start adds the
   * role the project has on at the step to the team when it has no agent
   * there, then starts the agent with its brief and the step's first prompt,
   * on the project's model, effort and checkout. Bringing an agent back
   * resumes its session if it is stopped; the line that tells it so is a
   * hand-off of decideTeam. A skip is only recorded. An answer is saved as
   * its message file (#209), readable by you only; the line that tells its
   * agent to read it is a hand-off of decideTeam too. A question for a
   * librarian starts one (#220).
   */
  private async carryOutRequest(
    projectId: string,
    project: NonNullable<ReturnType<PairServiceOptions['project']>>,
    record: PairRecord,
    store: PairStore,
    answer: Exclude<RequestAnswer, { type: 'refuse' }>,
    path: { state: TeamState; decision: TeamDecision }
  ): Promise<{ done: RequestDone } | { refused: string }> {
    if (answer.type === 'skip') return { done: requestDone(answer, null) }
    if (answer.type === 'answer') {
      // Its number comes from the log, so a run that stopped before writing
      // its answer saves the same file again, never a second one.
      const folder = this.options.paths.messagesDir(projectId, record.id)
      await writePrivateFile(join(folder, answer.message.name), messageFileText(answer.message))
      return { done: requestDone(answer, null) }
    }
    if (answer.type === 'ask-librarian') {
      return this.askLibrarian(projectId, project, record, store, answer)
    }
    if (answer.type === 'bring-back') {
      if (answer.stopped && this.options.resume) {
        // If it does not resume, the hand-off says the session is stopped.
        await this.options.resume(projectId, answer.sessionId).catch(() => {})
      }
      return { done: requestDone(answer, null) }
    }
    const { state, decision } = path
    let current = store.get(record.id) ?? record
    let agent = current.agents.find((candidate) => candidate.id === answer.agentId)
    if (!agent) {
      ;({ current, agent } = await this.addStepAgent(
        projectId,
        project,
        current,
        store,
        answer.step
      ))
    }
    const name = agent.role
    const roleFile = this.options.roles().find((candidate) => candidate.name === name)
    if (!roleFile) return { refused: `The role ${name} is not loaded.` }
    const kickoff = stepKickoff(
      answer.step,
      record.issueKey,
      decision.reported,
      state.agents.some((candidate) => candidate.approvalCounts)
    )
    if (kickoff === null) return { refused: `The turn of the ${answer.step} step has not come.` }
    const started = await this.startFromBrief(
      projectId,
      project,
      current,
      agent,
      roleFile,
      store,
      state,
      decision.reported,
      kickoff
    )
    if ('refused' in started) return started
    return { done: requestDone(answer, { id: agent.id, title: roleFile.title }) }
  }

  /**
   * Carries out a question for a librarian (#220): saves it as its message
   * file, readable by you only, adds an agent of the role a question is asked
   * of to the team as `<role>-q<n>`, with the file on it, on the model and
   * effort the project gives the role, and starts it. Saved before its
   * session starts, so its one answer is checked against its token. The file
   * is saved first: its number comes from the log, so a run that stopped
   * before its answer saves the same file again.
   */
  private async askLibrarian(
    projectId: string,
    project: NonNullable<ReturnType<PairServiceOptions['project']>>,
    record: PairRecord,
    store: PairStore,
    answer: Extract<RequestAnswer, { type: 'ask-librarian' }>
  ): Promise<{ done: RequestDone } | { refused: string }> {
    const roleFile = this.options.roles().find((candidate) => candidate.name === answer.role)
    if (!roleFile) return { refused: `The role ${answer.role} is not loaded.` }
    const { message } = answer
    const folder = this.options.paths.messagesDir(projectId, record.id)
    await writePrivateFile(join(folder, message.name), messageFileText(message))
    const { settings } = project
    const made = newTeamAgent({
      projectId,
      repoName: record.repo.name,
      repos: project.repos.map((candidate) => candidate.name),
      issueNumber: record.issueNumber,
      role: {
        role: roleFile.name,
        model: chooseModel({
          project: settings.roleModels[roleFile.name],
          roleFile: roleFile.model
        }),
        effort: chooseEffort({
          project: settings.roleEfforts[roleFile.name],
          roleFile: roleFile.effort
        })
      }
    })
    // Its own id, and a session name that ends in it: `...-librarian-q1`.
    const agent = {
      ...made,
      id: answer.agentId,
      sessionName: `${made.sessionName}${answer.agentId.slice(roleFile.name.length)}`,
      question: message.name
    }
    const latest = store.get(record.id) ?? record
    const current = { ...latest, agents: [...latest.agents, agent] }
    await store.put(current)
    this.options.onChange(projectId)
    await this.startQuestionLibrarian(projectId, project, current, agent, roleFile, store, {
      agent: message.from.agent,
      role: message.from.role
    })
    return { done: requestDone(answer, null) }
  }

  /**
   * Starts the session of a librarian started for a question (#220), read-only,
   * in the project's base folder: its brief is the one an agent of its role
   * started from the agent bar gets, said for the question, with the team's
   * messages folder, the file and its report and request command lines. Its
   * first prompt is the fixed line that names the file. Keeps the session on
   * the agent in the team's record.
   */
  private async startQuestionLibrarian(
    projectId: string,
    project: NonNullable<ReturnType<PairServiceOptions['project']>>,
    record: PairRecord,
    agent: PairRecord['agents'][number],
    roleFile: LoadedRole,
    store: PairStore,
    askedBy: { agent: string; role: string }
  ): Promise<string> {
    const file = agent.question
    if (file === undefined) throw new Error(`${agent.id} was not started for a question.`)
    const { report, request } = this.commandLines(projectId, record.id, agent)
    const repos = project.repos.map((repo) => `${repo.owner}/${repo.name} at ${repo.path}`)
    await writeBrief(
      this.options.paths.briefFile(projectId, record.id, agent.id),
      questionBrief(
        roleFile,
        {
          project: project.name ?? projectId,
          baseFolder: project.baseFolder,
          repos: repos.length > 0 ? repos.join('; ') : 'none'
        },
        {
          skills: chooseSkills(roleFile, project.settings),
          // Read-only in the base folder: each repo's wiki in its own folder (#214).
          wiki: await this.wikiIndexes(project, {
            repoPath: record.repo.path,
            path: record.repo.path
          })
        },
        {
          issue: record.issueKey,
          messages: this.options.paths.messagesDir(projectId, record.id),
          file,
          askedBy,
          report,
          request
        }
      )
    )
    return this.launch(projectId, project, record, agent, roleFile, store, questionKickoff(file))
  }

  /**
   * Restarts an agent whose session stopped or is gone (docs/wiki/stuck.md): a
   * stopped session is attached to, which resumes it with its conversation; a
   * removed one is started fresh with the same brief and a kickoff that tells
   * it to read where things stand and continue.
   */
  restart(projectId: string, pairId: string, agentId: string): Promise<RestartResult> {
    return new Promise((done) =>
      this.enqueue(projectId, { kind: 'restart', pairId, agentId, done })
    )
  }

  private async restartAgent(
    projectId: string,
    project: NonNullable<ReturnType<PairServiceOptions['project']>>,
    pairId: string,
    agentId: string,
    store: PairStore
  ): Promise<RestartResult> {
    const refuse = (reason: string): RestartResult => ({ restarted: false, reason })
    const record = store.get(pairId)
    // A team that clarifies its issue has no branch or slot (#206).
    if (
      !record ||
      record.status !== 'running' ||
      (!isClarify(record) && (!record.branch || !record.slot))
    ) {
      return refuse('This team is not running.')
    }
    const agent = record.agents.find((candidate) => candidate.id === agentId)
    if (!agent?.sessionId) return refuse('This agent has not been started yet.')
    // A fresh look: only a session this pair names is ever touched.
    const session = (await this.options.runner.list()).find(
      (candidate) => candidate.id === agent.sessionId
    )
    if (session && session.status !== null) return refuse('Its session is running.')
    if (session) {
      if (!this.options.resume) return refuse('Resuming a session is not available.')
      await this.options.resume(projectId, session.id)
      return { restarted: true, how: 'resumed' }
    }

    // Removed: start it again with the same brief.
    const roleFile = this.options.roles().find((candidate) => candidate.name === agent.role)
    if (!roleFile) return refuse(`The role ${agent.role} is not loaded.`)
    // A librarian started for a question starts on it again (#220).
    if (agent.question !== undefined) {
      const by = questionLibrarians(this.options.events(projectId, record.id)).get(agent.id)?.by
      const asker = record.agents.find((candidate) => candidate.id === by)
      if (!asker) return refuse("The question it was started for is not in the team's log.")
      const sessionId = await this.startQuestionLibrarian(
        projectId,
        project,
        record,
        agent,
        roleFile,
        store,
        { agent: asker.id, role: asker.role }
      )
      const log = this.options.paths.eventLog(projectId, record.id)
      await appendAppEvent(log, 'restarted', { agent: agent.id, sessionId }).catch(() => {})
      this.options.onChange(projectId)
      return { restarted: true, how: 'started' }
    }
    // A planner alone on its issue has no checkout or pull request (#206).
    if (isClarify(record) || !record.branch || !record.slot) {
      return this.restartPlanner(projectId, project, record, agent, roleFile, store)
    }
    const now = (this.options.now ?? Date.now)()
    const state = await this.teamState(projectId, project, record, record.branch, now)
    const pr = decideTeam(state).reported
    const started = await this.startFromBrief(
      projectId,
      project,
      record,
      agent,
      roleFile,
      store,
      state,
      pr,
      // The role that leads the issue reads where it stands with the status command (#211).
      roleFile.step === 'lead' ? leadRestartKickoff() : restartKickoff(record.issueKey, pr)
    )
    if ('refused' in started) return refuse(started.refused)
    const log = this.options.paths.eventLog(projectId, record.id)
    await appendAppEvent(log, 'restarted', { agent: agent.id, sessionId: started.sessionId }).catch(
      () => {}
    )
    this.options.onChange(projectId)
    return { restarted: true, how: 'started' }
  }

  /**
   * Starts the session of an agent of a team that builds its issue, with its
   * brief as filled in now and this first prompt, and keeps the session on
   * the agent in the team's record. For Restart of an agent whose session was
   * removed, for a step a request of the team's lead starts (#208), and, from
   * `advance` through `startStepAgents`, for the agents at build of a led
   * team (#211), review and after when their step comes (#283). By
   * step (#198): an agent at before gets its brief for an issue and reads the
   * repo's own folder (#207), an agent at review the reviewer's values, an
   * agent at after the librarian's (#217), an agent at lead its own with
   * the request command (#208, #211), every other the worker's, told who
   * reviews from its own team. Refused for review or after with no pull
   * request.
   */
  private async startFromBrief(
    projectId: string,
    project: NonNullable<ReturnType<PairServiceOptions['project']>>,
    record: PairRecord,
    agent: PairRecord['agents'][number],
    roleFile: LoadedRole,
    store: PairStore,
    state: TeamState,
    pr: number | null,
    kickoff: string
  ): Promise<{ sessionId: string } | { refused: string }> {
    if (roleFile.step === 'before') {
      const sessionId = await this.startPlannerSession(
        projectId,
        project,
        record,
        agent,
        roleFile,
        store,
        kickoff
      )
      return { sessionId }
    }
    if (!record.branch || !record.slot) return { refused: 'This team has no checkout.' }
    const { report, request } = this.commandLines(projectId, record.id, agent)
    const context = {
      issue: {
        key: record.issueKey,
        number: record.issueNumber,
        title: record.issueTitle,
        url: record.issueUrl
      },
      repo: {
        owner: record.repo.owner,
        name: record.repo.name,
        defaultBranch: record.repo.defaultBranch
      },
      checkout: record.slot.path,
      branch: record.branch,
      report,
      messages: this.options.paths.messagesDir(projectId, record.id),
      maxRounds: project.settings.maxRounds,
      planning: state.beforeStepOn,
      // Who gets a question, from the team and not from a name (#213).
      lead: state.agents.find((candidate) => candidate.step === 'lead')?.role ?? null
    }
    const reviewed = state.agents.some((candidate) => candidate.step === 'review')
    let values: Record<string, string>
    if (roleFile.step === 'after') {
      if (pr === null) return { refused: 'No pull request has been reported for it to file in.' }
      values = librarianValues({
        ...context,
        pr,
        reviewed,
        log: this.options.paths.eventLog(projectId, record.id),
        wikiFolder: join(record.slot.path, wikiFolderOf(project.settings))
      })
    } else if (roleFile.step === 'review') {
      if (pr === null) return { refused: 'No pull request has been reported for it to review.' }
      const review = state.review
      values = reviewerValues({
        ...context,
        pr,
        verdict:
          review.kind === 'review-account'
            ? { kind: 'review-account', account: review.account, tokenFile: review.tokenFile }
            : { kind: 'comment' }
      })
    } else if (roleFile.step === 'lead') {
      values = leadValues({ ...context, request })
    } else {
      values = workerValues({ ...context, reviewed })
    }
    // The wikis (#214).
    const wiki = await this.wikiIndexes(project, {
      repoPath: record.repo.path,
      path: record.slot.path
    })
    // Sign-offs as the team's roles are (#215). A librarian started for a
    // question (#220) is not at the after step.
    const signOff = this.signOff(
      roleFile,
      record.agents.filter((member) => member.question === undefined).map((member) => member.role),
      context,
      wikiFolderOf(project.settings)
    )
    await this.writeAgentBrief(
      projectId,
      project,
      record.id,
      agent.id,
      roleFile,
      values,
      wiki,
      signOff
    )
    return {
      sessionId: await this.launch(projectId, project, record, agent, roleFile, store, kickoff)
    }
  }

  /**
   * Starts the agents of a step that have no session yet, when the step's
   * turn comes in `advance` (#318): each with `startFromBrief`, the step's
   * pull request and first prompt, then writes the step's app event with the
   * agent's id, and its role next to `undecided` (#219), and tells the window.
   * A role that is not loaded, or a refusal, is thrown, so it becomes the
   * step's `start-failed` attention in `retryStart`. A team with no branch or
   * slot is skipped quietly.
   */
  private async startStepAgents(
    projectId: string,
    project: NonNullable<ReturnType<PairServiceOptions['project']>>,
    record: PairRecord,
    store: PairStore,
    state: TeamState,
    start: {
      agentIds: readonly string[]
      pr: number | null
      kickoff: string
      event: { type: AppEventType; fields: { pr?: number; undecided?: string } }
    }
  ): Promise<void> {
    const log = this.options.paths.eventLog(projectId, record.id)
    const { fields } = start.event
    for (const agentId of start.agentIds) {
      const current = store.get(record.id)
      const agent = current?.agents.find((candidate) => candidate.id === agentId)
      if (!current || !agent || agent.sessionId || !record.branch || !record.slot) continue
      const roleFile = this.options.roles().find((candidate) => candidate.name === agent.role)
      if (!roleFile) throw new Error(`the role ${agent.role} is not loaded`)
      const started = await this.startFromBrief(
        projectId,
        project,
        current,
        agent,
        roleFile,
        store,
        state,
        start.pr,
        start.kickoff
      )
      if ('refused' in started) throw new Error(started.refused)
      await appendAppEvent(log, start.event.type, {
        agent: agent.id,
        ...fields,
        ...(fields.undecided ? { role: agent.role } : {})
      })
      this.options.onChange(projectId)
    }
  }

  /**
   * A start in `advance`, tried again a minute after it failed (#318), by
   * `key`: the team's id for the review, `<pair> build`, `<pair> after` or
   * `<pair> planning`. Returns the attention to show: `start-failed` with the
   * error when it fails, the team's own while it waits to try again, and null
   * when it started.
   */
  private async retryStart(
    key: string,
    what: string,
    now: number,
    record: PairRecord,
    store: PairStore,
    start: () => Promise<void>
  ): Promise<PairAttention | null> {
    const failedAt = this.startFailedAt.get(key)
    if (failedAt !== undefined && now - failedAt < START_RETRY_MS) {
      return store.get(record.id)?.attention ?? null
    }
    try {
      await start()
      this.startFailedAt.delete(key)
      return null
    } catch (error) {
      this.startFailedAt.set(key, now)
      return {
        kind: 'start-failed',
        message: `Could not start the ${what}: ${error instanceof Error ? error.message : String(error)}. Trying again in a minute.`
      }
    }
  }

  /**
   * Starts a removed planner of a team that clarifies its issue (#206) again,
   * with a kickoff to go on clarifying it. One brought into a team that
   * builds its issue (#207) is started again by `startFromBrief`.
   */
  private async restartPlanner(
    projectId: string,
    project: NonNullable<ReturnType<PairServiceOptions['project']>>,
    record: PairRecord,
    agent: PairRecord['agents'][number],
    roleFile: LoadedRole,
    store: PairStore
  ): Promise<RestartResult> {
    const sessionId = await this.startPlannerSession(
      projectId,
      project,
      record,
      agent,
      roleFile,
      store,
      clarifyRestartKickoff(record.issueKey)
    )
    const log = this.options.paths.eventLog(projectId, record.id)
    await appendAppEvent(log, 'restarted', { agent: agent.id, sessionId }).catch(() => {})
    this.options.onChange(projectId)
    return { restarted: true, how: 'started' }
  }

  /**
   * Starts the session of a team's agent at the before step, with this first
   * prompt (#206, #207): its brief for the issue, as filled in now, in the
   * project's base folder. It reads the repo's own folder, never a checkout.
   * Keeps the session on the agent in the team's record.
   */
  private async startPlannerSession(
    projectId: string,
    project: NonNullable<ReturnType<PairServiceOptions['project']>>,
    record: PairRecord,
    agent: PairRecord['agents'][number],
    roleFile: LoadedRole,
    store: PairStore,
    kickoff: string
  ): Promise<string> {
    await this.writeAgentBrief(
      projectId,
      project,
      record.id,
      agent.id,
      roleFile,
      plannerValues({
        issue: {
          key: record.issueKey,
          number: record.issueNumber,
          title: record.issueTitle,
          url: record.issueUrl
        },
        repo: { owner: record.repo.owner, name: record.repo.name },
        folder: record.repo.path,
        report: this.commandLines(projectId, record.id, agent).report
      }),
      await this.wikiIndexes(project, { repoPath: record.repo.path, path: record.repo.path })
    )
    return this.launch(projectId, project, record, agent, roleFile, store, kickoff)
  }

  /**
   * Begins a planning round in a running team (#207), as decidePlanning
   * says: starts the team's agent at the before step with the reason's first
   * prompt, adding the role at before the project has on to the team when it
   * has none, or types the reason's line into the idle one it has. Then
   * writes `planning-started`, so the round begins once, also across a
   * restart of the app. The event is stamped with the time before the start
   * or the line, so every report of the round comes after it.
   */
  private async startPlanning(
    projectId: string,
    project: NonNullable<ReturnType<PairServiceOptions['project']>>,
    record: PairRecord,
    store: PairStore,
    plan: NonNullable<TeamDecision['plan']>
  ): Promise<void> {
    // In case writing the event fails: in this run of the app, never twice.
    const key = `${record.id} ${plan.source}>planning`
    if (this.typed.has(key)) return
    const log = this.options.paths.eventLog(projectId, record.id)
    const details = {
      reason: plan.reason.kind,
      source: plan.source,
      pr: plan.reason.pr,
      rounds: plan.reason.rounds
    }
    const begun = new Date((this.options.now ?? Date.now)())
    if (plan.type === 'type') {
      const result = await this.options.typer.typeWhenIdle(
        plan.sessionId,
        plan.line,
        project.baseFolder
      )
      if (result !== 'typed') return
      this.typed.add(key)
      await appendAppEvent(
        log,
        'planning-started',
        { ...details, agent: plan.agentId },
        () => begun
      )
      this.options.onChange(projectId)
      return
    }

    const roles = this.options.roles()
    let current = store.get(record.id) ?? record
    let agent = current.agents.find((candidate) => candidate.id === plan.agentId)
    if (!agent)
      ({ current, agent } = await this.addStepAgent(projectId, project, record, store, 'before'))
    const name = agent.role
    const roleFile = roles.find((candidate) => candidate.name === name)
    if (!roleFile) throw new Error(`the role ${name} is not loaded`)
    await this.startPlannerSession(
      projectId,
      project,
      current,
      agent,
      roleFile,
      store,
      plan.kickoff
    )
    this.typed.add(key)
    await appendAppEvent(log, 'planning-started', { ...details, agent: agent.id }, () => begun)
    this.options.onChange(projectId)
  }

  /**
   * Adds the role the project has on at a step to a running team, as one
   * more agent (#207, #208): `<role>-1`, with a fresh token, on the model and
   * effort the project or its role file gives. Saved before its session
   * starts, so its reports are checked against it.
   */
  private async addStepAgent(
    projectId: string,
    project: NonNullable<ReturnType<PairServiceOptions['project']>>,
    record: PairRecord,
    store: PairStore,
    step: RequestStep
  ): Promise<{ current: PairRecord; agent: PairRecord['agents'][number] }> {
    const { settings } = project
    const role = stepRole(this.options.roles(), settings.rolesOn, step)
    if (!role) throw new Error(`no role in this project is on at the ${step} step`)
    const agent = newTeamAgent({
      projectId,
      repoName: record.repo.name,
      repos: project.repos.map((candidate) => candidate.name),
      issueNumber: record.issueNumber,
      role: {
        role: role.name,
        model: chooseModel({ project: settings.roleModels[role.name], roleFile: role.model }),
        effort: chooseEffort({ project: settings.roleEfforts[role.name], roleFile: role.effort })
      }
    })
    const latest = store.get(record.id) ?? record
    const current = { ...latest, agents: [...latest.agents, agent] }
    await store.put(current)
    this.options.onChange(projectId)
    return { current, agent }
  }

  /**
   * Restarts a running pair's agent on another model or effort (#39, #103),
   * in the pair's own run: its session is stopped and started again on the
   * same conversation, with the same brief and the new --model and --effort.
   * Only when the session is idle or stopped by a fresh look; otherwise the
   * answer is `not-idle`. Null is your Claude Code default. The model and
   * effort are kept on the agent in the team's record, so a later restart
   * uses them too.
   */
  restartOnModel(
    projectId: string,
    pairId: string,
    agentId: string,
    choice: ModelAndEffort
  ): Promise<ModelRestart> {
    return new Promise((done) =>
      this.enqueue(projectId, { kind: 'model', pairId, agentId, choice, done })
    )
  }

  private async restartAgentOnModel(
    projectId: string,
    project: NonNullable<ReturnType<PairServiceOptions['project']>>,
    request: { pairId: string; agentId: string; choice: ModelAndEffort },
    store: PairStore
  ): Promise<ModelRestart> {
    const refuse = (reason: string): ModelRestart => ({ result: 'refused', reason })
    const record = store.get(request.pairId)
    if (!record || record.status !== 'running') return refuse('This team is not running.')
    const agent = record.agents.find((candidate) => candidate.id === request.agentId)
    if (!agent?.sessionId) return refuse('This agent has not been started yet.')
    // A fresh look: never while it works, and never while it waits for an answer.
    const session = (await this.options.runner.list()).find(
      (candidate) => candidate.id === agent.sessionId
    )
    const when = whenToRestart(session)
    if (when === 'gone' || !session) return refuse('Its session is gone. Restart it first.')
    if (when === 'pending') return { result: 'not-idle' }
    if (!session.sessionId) return refuse('Claude Code did not say which conversation it holds.')
    // The brief is not part of the conversation, so it is given again.
    const briefFile = this.options.paths.briefFile(projectId, record.id, agent.id)
    if (!(await (this.options.fileExists ?? defaultFileExists)(briefFile))) {
      return refuse('Its brief is missing.')
    }
    if (session.status !== null) await this.options.runner.stop(session.id)
    const choice = { model: request.choice.model, effort: request.choice.effort }
    const sessionId = await this.startAgentSession(
      projectId,
      project,
      record.id,
      { ...agent, ...choice },
      this.options.roles().find((candidate) => candidate.name === agent.role),
      { resume: session.sessionId }
    )
    const now = (this.options.now ?? Date.now)()
    await this.saveAgentSession(store, record, agent.id, { sessionId, ...choice, startedAt: now })
    // The old session would list under the same name. Its conversation is kept by Claude Code.
    await this.options.runner.remove(session.id).catch(() => {})
    await appendAppEvent(this.options.paths.eventLog(projectId, record.id), 'model-changed', {
      agent: agent.id,
      sessionId,
      model: request.choice.model,
      effort: request.choice.effort
    }).catch(() => {})
    this.options.onChange(projectId)
    return { result: 'restarted', sessionId }
  }

  /**
   * Turns a pair's auto-merge on or off. On, with every gate open, it merges on
   * the next run. Turning it on is refused for a team whose approval is your
   * click on Merge (#197).
   */
  setAutoMerge(
    projectId: string,
    pairId: string,
    on: boolean
  ): Promise<{ changed: boolean; reason?: string }> {
    return new Promise((done) => this.enqueue(projectId, { kind: 'auto-merge', pairId, on, done }))
  }

  /**
   * Step 5: gathers what the merge gates need and computes them again
   * (docs/wiki/merge-gates.md). GitHub is asked again when the team reported
   * something new, and otherwise every 20 seconds.
   */
  private async updateGates(
    projectId: string,
    record: PairRecord,
    reported: number | null,
    state: TeamState,
    now: number
  ): Promise<void> {
    const key = `${projectId} ${record.id}`
    const cached = this.merges.get(key)
    if (reported === null) {
      if (cached) {
        this.merges.delete(key)
        this.options.onGates?.(projectId)
      }
      return
    }
    const inputs = this.gateInputs(projectId, record, state)
    if (cached && cached.inputs === inputs && now - cached.at < GATES_RECHECK_MS) return
    const gathered = await this.gatherGates(projectId, record, reported, state, now, false)
    // Whether it is stuck is worked out again right after, from these gates.
    const view = cached?.view.stuck ? { ...gathered.view, stuck: cached.view.stuck } : gathered.view
    this.merges.set(key, { at: now, inputs, view, head: gathered.head })
    if (JSON.stringify(cached?.view) !== JSON.stringify(view)) this.options.onGates?.(projectId)
  }

  /**
   * What the app itself knows that can change a gate: the agents' reports (not
   * the app's own events), the issue's blockers and the project's gate
   * switches (#197), and the after step's hold, which a skip the app carried
   * out lets go (#219). When it changes, the gates are gathered again at once.
   */
  private gateInputs(projectId: string, record: PairRecord, state: TeamState): string {
    const reports = state.events.filter((event) => event.kind === 'agent').length
    const blockers = this.options.issues(projectId).get(record.issueKey)?.blockers ?? null
    const hold = mergeHold(state.agents, state.events)
    return JSON.stringify([reports, blockers, state.gateSwitches, hold])
  }

  /** Reads what the gates need from GitHub and works them out. `fresh` reads the pipeline again too. */
  private async gatherGates(
    projectId: string,
    record: PairRecord,
    reported: number,
    state: TeamState,
    now: number,
    fresh: boolean
  ): Promise<{
    view: MergeView
    pullRequest: PullRequestInfo | null
    head: PullRequestHead | null
  }> {
    const repo = { owner: record.repo.owner, name: record.repo.name }
    // What a gate that is off needs is not read (#197).
    const switches = state.gateSwitches
    const pullRequest = await this.options.forge.getPullRequest(repo, reported).catch(() => null)
    const readable = pullRequest ?? { number: reported, unreadable: true as const }
    const checks =
      pullRequest && switches.checks
        ? await this.options.forge.getChecks(repo, reported).catch(() => null)
        : null
    const reviews =
      state.review.kind === 'review-account' && this.approver(switches, record) === 'team'
        ? await this.options.forge.listReviews(repo, reported).catch(() => null)
        : null
    const pipeline = switches.mainHealthy ? await this.pipeline(record.repo, now, fresh) : null
    const seenKey = `${projectId} ${record.id}`
    if (pullRequest) {
      const seen = this.headsSeen.get(seenKey)
      if (!seen || seen.sha !== pullRequest.headSha) {
        this.headsSeen.set(seenKey, { sha: pullRequest.headSha, at: now })
      }
    }
    const issue = this.options.issues(projectId).get(record.issueKey)
    // A planner on a blocker closes nothing (#206): it is not a pair working on it.
    const activeIssues = new Set(
      (this.stores.get(projectId)?.all() ?? [])
        .filter((pair) => isActive(pair) && !isClarify(pair) && pair.id !== record.id)
        .map((pair) => pair.issueKey)
    )
    const gates = computeGates({
      pullRequest: readable,
      checks,
      reviews,
      events: state.events,
      agents: state.agents,
      review:
        state.review.kind === 'review-account'
          ? { kind: 'review-account', account: state.review.account }
          : { kind: 'comment' },
      blockers: issue ? issue.blockers : null,
      pipeline,
      headSeenAt: this.headsSeen.get(seenKey)?.at ?? null,
      now,
      defaultBranch: record.repo.defaultBranch,
      activeIssues,
      repo: `${record.repo.owner}/${record.repo.name}`,
      switches
    })
    // The merge waits for the after step (#217), for the button and auto-merge alike.
    const hold = mergeHold(state.agents, state.events)
    // Since when each closed gate has been closed, and the hold on, for the
    // stuck rule (#88). A gate switched off is forgotten, so it starts afresh
    // if switched on again.
    const before = this.closedSince.get(seenKey)
    const closedSince = new Map<PairStuck['gate'], number>()
    for (const gate of gates) {
      if (!gate.open) closedSince.set(gate.name, before?.get(gate.name) ?? now)
    }
    if (hold) closedSince.set('after-step', before?.get('after-step') ?? now)
    this.closedSince.set(seenKey, closedSince)
    const view: MergeView = {
      pullRequest: {
        number: reported,
        url: pullRequest?.url ?? `https://github.com/${repo.owner}/${repo.name}/pull/${reported}`,
        ...(switches.checks ? { checks: checks?.summary ?? 'unknown' } : {}),
        conflicts: pullRequest?.conflicts ?? 'unknown'
      },
      gates,
      ...(hold ? { hold } : {})
    }
    const head: PullRequestHead | null = pullRequest
      ? {
          number: pullRequest.number,
          open: pullRequest.state === 'open',
          sha: pullRequest.headSha,
          checksFailed: checksFailedOnHead(checks),
          conflicting: pullRequest.conflicts === 'conflicting'
        }
      : null
    return { view, pullRequest, head }
  }

  /** The default branch's latest pipeline, read at most every 30 seconds per repo. */
  private async pipeline(
    repo: PairRecord['repo'],
    now: number,
    fresh = false
  ): Promise<Pipeline | null> {
    const key = `${repo.owner}/${repo.name}`
    const cached = this.pipelines.get(key)
    if (!fresh && cached && now - cached.at < PIPELINE_RECHECK_MS) return cached.pipeline
    const pipeline = await this.options.forge
      .getDefaultBranchPipeline({
        owner: repo.owner,
        name: repo.name,
        defaultBranch: repo.defaultBranch
      })
      .catch(() => null)
    this.pipelines.set(key, { at: now, pipeline })
    return pipeline
  }

  /** What decideTeam and the gates need to know about a team. */
  private async teamState(
    projectId: string,
    project: NonNullable<ReturnType<PairServiceOptions['project']>>,
    record: PairRecord,
    branch: string,
    now: number
  ): Promise<TeamState> {
    const sessions = this.options.sessions()
    const cached = this.pullRequests.get(record.id)
    return {
      branch,
      agents: this.agentFacts(record),
      events: this.options.events(projectId, record.id),
      maxRounds: project.settings.maxRounds,
      review: await this.reviewIdentity(project.settings),
      // The last answer stands, with its alert, until the next look replaces it.
      pullRequest: cached ? cached.fact : 'unavailable',
      sessionsKnown: sessions !== null,
      now,
      defaultBranch: record.repo.defaultBranch,
      head: this.merges.get(`${projectId} ${record.id}`)?.head ?? null,
      // Read on every run, so a switch applies at once, also to a running pair (#197).
      gateSwitches: project.settings.gates,
      wikiFolder: wikiFolderOf(project.settings),
      trialMerge: this.trialMerges.get(`${projectId} ${record.id}`) ?? null,
      issueKey: record.issueKey,
      // As the project has it now: switching it on at the round limit starts the round (#207).
      beforeStepOn: this.beforeStepOn(project.settings)
    }
  }

  /** What decideTeam and the requests (#208) read about a team's agents. */
  private agentFacts(record: PairRecord): TeamAgentFacts[] {
    const roles = this.options.roles()
    const sessions = this.options.sessions()
    return record.agents.map((agent) => {
      const session = sessions?.find((candidate) => candidate.id === agent.sessionId)
      // Facts are read by name on every run, so a team keeps its roles (#198).
      const facts = roles.find((candidate) => candidate.name === agent.role)
      // A librarian started for a question is kept out of the turns and out of
      // `allIdle` (#220); `agentStep` puts it at no step of the path.
      const forQuestion = agent.question !== undefined
      return {
        id: agent.id,
        role: agent.role,
        step: agentStep(agent, () => facts?.step ?? null),
        ...(forQuestion ? { forQuestion } : {}),
        approvalCounts: facts?.approvalCounts ?? false,
        sessionId: agent.sessionId,
        startedAt: agent.startedAt ?? (agent.sessionId ? record.createdAt : null),
        session: agent.sessionId ? (session ? { status: session.status } : 'unlisted') : null
      }
    })
  }

  /**
   * Who approves a pair's pull request (#197): `whoApproves`, from the
   * project's gates and the team's roles as they are now.
   */
  private approver(gates: GateSwitches, team: { agents: { role: string }[] }): Approver {
    return whoApproves({
      approvedGate: gates.approved,
      approvers: teamApprovers(
        this.options.roles(),
        team.agents.map((agent) => agent.role)
      )
    })
  }

  /**
   * Whether the project has a role at the before step on (#207), as it has it
   * now: switching it on at the round limit starts the round.
   */
  private beforeStepOn(settings: ProjectSettings): boolean {
    return clarifyRole(this.options.roles(), settings.rolesOn) !== null
  }

  /** How long the lead may sit idle after a question, when shortened (#213). */
  private questionWait(): { questionWaitMs?: number } {
    return this.options.stuckAfterMs !== undefined
      ? { questionWaitMs: this.options.stuckAfterMs }
      : {}
  }

  /** Merges through the button: fresh gates, then `gh pr merge --match-head-commit`. */
  private async mergePair(
    projectId: string,
    project: NonNullable<ReturnType<PairServiceOptions['project']>>,
    pairId: string,
    store: PairStore,
    via: 'button' | 'auto'
  ): Promise<MergeResult> {
    const refuse = (reason: string): MergeResult => ({ merged: false, reason })
    const record = store.get(pairId)
    if (!record || record.status !== 'running' || !record.branch) {
      return refuse('This team is not running.')
    }
    const now = (this.options.now ?? Date.now)()
    const state = await this.teamState(projectId, project, record, record.branch, now)
    const reported = decideTeam(state).reported
    if (reported === null) return refuse('No pull request has been reported yet.')
    // With the settings as they are now: a team you approve is never merged by itself (#197).
    if (via === 'auto' && this.approver(state.gateSwitches, record) === 'you') {
      return refuse(NO_AUTO_MERGE)
    }

    // From fresh reads, never from what was gathered before.
    const { view, pullRequest, head } = await this.gatherGates(
      projectId,
      record,
      reported,
      state,
      now,
      true
    )
    const key = `${projectId} ${record.id}`
    const entry = { at: now, inputs: this.gateInputs(projectId, record, state), view, head }
    this.merges.set(key, entry)
    this.options.onGates?.(projectId)
    const closed = view.gates.filter((candidate) => !candidate.open)
    if (closed.length > 0 || !pullRequest) {
      const first = closed[0]
      return refuse(
        first
          ? `Not ready to merge. ${first.label}: ${first.reason}`
          : 'The pull request could not be read.'
      )
    }
    // Not before the agent at the after step has reported (#217).
    if (view.hold) return refuse(`Not ready to merge. ${view.hold.reason}`)

    // The badges say "merging" while GitHub merges it (#89).
    const merging = (on: boolean, tell = true): void => {
      const latest: MergeView = { ...entry.view }
      if (on) latest.merging = true
      else delete latest.merging
      entry.view = latest
      if (tell) this.options.onGates?.(projectId)
    }
    merging(true)
    const method = project.settings.mergeMethod
    try {
      await this.options.forge.merge(
        { owner: record.repo.owner, name: record.repo.name },
        reported,
        { method, headSha: pullRequest.headSha }
      )
    } catch (error) {
      merging(false)
      // The head moved since the gates were checked, or gh failed: nothing changes.
      return refuse(
        `GitHub did not merge PR #${reported}: ${error instanceof Error ? error.message : String(error)}`
      )
    }
    await appendAppEvent(this.options.paths.eventLog(projectId, record.id), 'merged', {
      pr: reported,
      sha: pullRequest.headSha,
      method,
      via
    }).catch(() => {})
    const latest = store.get(record.id) ?? record
    await store.put({
      ...latest,
      status: 'merged',
      attention: null,
      mergedHead: pullRequest.headSha,
      // When GitHub merged it, after the fresh reads: the time its issue has
      // to close counts from here (#117).
      endedAt: (this.options.now ?? Date.now)()
    })
    // Only once it is marked merged, so it is never shown as ready to merge again.
    merging(false, false)
    this.options.onChange(projectId)
    // Its issue closed with it, maybe a blocker of a waiting pair (#117).
    this.options.onMerged?.(projectId)
    return { merged: true }
  }

  /**
   * Step 7: after a merge, stops the team's sessions (kept, not removed),
   * releases the slot, writes `cleaned` and marks the pair done. Each step is
   * skipped when it is done already, so a clean-up cut off halfway resumes.
   */
  private async cleanUp(projectId: string, record: PairRecord, store: PairStore): Promise<void> {
    const sessions = this.options.sessions()
    const events = this.options.events(projectId, record.id)
    const appEvent = (type: string) =>
      events.find((event) => event.kind === 'app' && event.line.type === type)?.line
    const repo = { ...record.repo, folder: record.repo.name }
    const slots = this.options.slots(projectId)
    const slotHeld = record.slot
      ? (await slots.slots(repo)).some(
          (slot) => slot.id === record.slot?.id && slot.heldBy === record.id
        )
      : false
    const steps = decideCleanup({
      sessions: record.agents.flatMap((agent) => {
        if (!agent.sessionId) return []
        const session = sessions?.find((candidate) => candidate.id === agent.sessionId)
        const state: SessionFact =
          sessions === null
            ? 'unknown'
            : !session
              ? 'gone'
              : session.status === null
                ? 'stopped'
                : 'running'
        return [{ sessionId: agent.sessionId, state }]
      }),
      slotHeld,
      cleaned: appEvent('cleaned') !== undefined
    })
    const log = this.options.paths.eventLog(projectId, record.id)
    let released: { branch: string | null; deleted: boolean } | null = null
    try {
      for (const step of steps) {
        if (step.type === 'stop-sessions') {
          for (const sessionId of step.sessionIds) await this.options.runner.stop(sessionId)
        } else if (step.type === 'release-slot' && record.slot) {
          released = await slots.release(
            { ...record.slot, heldBy: record.id, branch: record.branch },
            repo,
            { mergedHead: record.mergedHead }
          )
        } else if (step.type === 'write-cleaned') {
          await appendAppEvent(log, 'cleaned', {
            branch: released?.branch ?? record.branch,
            // Kept when it had work the merged pull request did not have.
            branchDeleted: released?.deleted ?? null
          })
        } else if (step.type === 'mark-done') {
          const latest = store.get(record.id) ?? record
          await store.put({ ...latest, status: 'done', attention: null })
          // Its last status file, before its log is let go (#210).
          await this.options.writeStatus?.(projectId)
          this.options.onChange(projectId)
          this.options.onRepoHealth?.(projectId)
        }
      }
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error)
      const attention: PairAttention = {
        kind: 'cleanup-failed',
        message: `Cleaning up after the merge failed: ${message} Fix it, and the app tries again.`
      }
      const latest = store.get(record.id) ?? record
      if (!sameAttention(latest.attention, attention)) {
        await store.put({ ...latest, attention })
        this.options.onChange(projectId)
      }
    }
  }

  /**
   * Watches the default branch of each repo with a merge in the last hour. A
   * failed run marks the repo red until a later run passes
   * (docs/wiki/merging.md).
   */
  private async watchDefaultBranches(projectId: string, records: PairRecord[]): Promise<void> {
    const now = (this.options.now ?? Date.now)()
    const red = this.red.get(projectId) ?? new Map<string, PairRecord['repo']>()
    const watched = new Map(red)
    for (const record of records) {
      // A done team that clarified its issue merged nothing (#206).
      const recent =
        (record.status === 'merged' || record.status === 'done') &&
        !isClarify(record) &&
        record.endedAt !== null &&
        now - record.endedAt < WATCH_AFTER_MERGE_MS
      if (recent) watched.set(`${record.repo.owner}/${record.repo.name}`, record.repo)
    }
    let changed = false
    for (const [slug, repo] of watched) {
      const pipeline = await this.pipeline(repo, now)
      if (pipeline?.status === 'failed' && !red.has(slug)) {
        red.set(slug, repo)
        changed = true
      } else if (pipeline?.status === 'passed' && red.has(slug)) {
        red.delete(slug)
        changed = true
      }
    }
    this.red.set(projectId, red)
    if (changed) this.options.onRepoHealth?.(projectId)
  }

  /**
   * Writes the brief of a team's agent where its session reads it (#250):
   * its role's brief with these values and the team's own (#210), the skills
   * the role uses in this project as they are now (#196), the wikis (#214)
   * and the sign-off it asks for (#215).
   */
  private async writeAgentBrief(
    projectId: string,
    project: NonNullable<ReturnType<PairServiceOptions['project']>>,
    pairId: string,
    agentId: string,
    roleFile: LoadedRole,
    values: Record<string, string>,
    wiki: readonly WikiIndex[],
    signOff: SignOff | null = null
  ): Promise<void> {
    await writeBrief(
      this.options.paths.briefFile(projectId, pairId, agentId),
      renderBrief(
        roleFile,
        { ...this.teamValues(projectId, pairId), ...values },
        chooseSkills(roleFile, project.settings),
        wiki,
        signOff
      )
    )
  }

  /**
   * Starts the session of a team's agent (#250), named for it, in the
   * project's base folder, with the brief `writeAgentBrief` wrote, its model
   * and effort, and the tools it runs with no prompt. `start` is the first
   * prompt of a new conversation, or the conversation to resume. Returns the
   * new session's id.
   */
  private startAgentSession(
    projectId: string,
    project: NonNullable<ReturnType<PairServiceOptions['project']>>,
    pairId: string,
    agent: PairRecord['agents'][number],
    roleFile: Pick<LoadedRole, 'step' | 'placeholders'> | undefined,
    start: { kickoff: string } | { resume: string }
  ): Promise<string> {
    return this.options.runner.start({
      name: agent.sessionName,
      cwd: project.baseFolder,
      ...start,
      ...roleStartOptions({
        briefFile: this.options.paths.briefFile(projectId, pairId, agent.id),
        skillsDir: this.options.skillsDir,
        model: agent.model,
        effort: agent.effort
      }),
      allowedTools: this.allowedTools(roleFile, agent, projectId, pairId)
    })
  }

  /**
   * Keeps a new session on its agent in the team's record (#250), with the
   * model and effort it runs on when they changed. Saved on the record as it
   * is now, so nothing saved while the session started is lost.
   */
  private async saveAgentSession(
    store: PairStore,
    record: PairRecord,
    agentId: string,
    session: { sessionId: string; startedAt: number } & Partial<ModelAndEffort>
  ): Promise<void> {
    const latest = store.get(record.id) ?? record
    await store.put({
      ...latest,
      agents: latest.agents.map((candidate) =>
        candidate.id === agentId ? { ...candidate, ...session } : candidate
      )
    })
  }

  /**
   * Starts a new conversation for a team's agent whose brief is written
   * (#366): starts its session with this first prompt and keeps it on the
   * agent, with the time taken before the start. Returns the new session's id.
   */
  private async launch(
    projectId: string,
    project: NonNullable<ReturnType<PairServiceOptions['project']>>,
    record: PairRecord,
    agent: PairRecord['agents'][number],
    roleFile: LoadedRole,
    store: PairStore,
    kickoff: string
  ): Promise<string> {
    const now = (this.options.now ?? Date.now)()
    const sessionId = await this.startAgentSession(projectId, project, record.id, agent, roleFile, {
      kickoff
    })
    await this.saveAgentSession(store, record, agent.id, { sessionId, startedAt: now })
    return sessionId
  }

  /**
   * The tools a team's agent runs with no permission prompt: the report
   * command, reading its team's message files (#209), for a role at the
   * lead step and a librarian started for a question (#220) the request
   * command too (#208), and for a role whose brief has the status command,
   * that one (#210).
   */
  private allowedTools(
    role: Pick<LoadedRole, 'step' | 'placeholders'> | undefined,
    agent: Pick<PairRecord['agents'][number], 'question'>,
    projectId: string,
    pairId: string
  ): string[] {
    const runtime = this.options.reportRuntime
    const requests = role?.step === 'lead' || agent.question !== undefined
    return [
      reportAllowRule(runtime),
      folderReadRule(this.options.paths.messagesDir(projectId, pairId)),
      ...(requests ? [requestAllowRule(runtime)] : []),
      ...(role?.placeholders.includes('status') ? [teamStatusAllowRule(runtime)] : [])
    ]
  }

  /**
   * What every brief of a team's agent may use besides its role's own values
   * (#210): `{{status}}`, the status command line with the team's status
   * file, as `{{report}}` is the report command line.
   */
  private teamValues(projectId: string, pairId: string): { status: string } {
    return {
      status: teamStatusCommandLine(
        this.options.reportRuntime,
        this.options.paths.teamStatusFile(projectId, pairId)
      )
    }
  }

  /**
   * A team agent's report and request command lines (#366), with its one
   * identity: its team's event log, its id, its role and its token. A brief
   * uses the request line only for a role at the lead step and a librarian
   * started for a question (#208, #220).
   */
  private commandLines(
    projectId: string,
    pairId: string,
    agent: Pick<PairRecord['agents'][number], 'id' | 'role' | 'token'>
  ): { report: string; request: string } {
    const identity = {
      log: this.options.paths.eventLog(projectId, pairId),
      agent: agent.id,
      role: agent.role,
      token: agent.token
    }
    return {
      report: reportCommandLine(this.options.reportRuntime, identity),
      request: requestCommandLine(this.options.reportRuntime, identity)
    }
  }

  /**
   * The wiki indexes for a brief of a team's agent (#214): the issue's repo
   * in the team's checkout, the project's other repos in their own folders.
   */
  private async wikiIndexes(
    project: NonNullable<ReturnType<PairServiceOptions['project']>>,
    checkout: { repoPath: string; path: string }
  ): Promise<WikiIndex[]> {
    return findWikiIndexes(
      wikiIndexPaths({
        repos: project.repos,
        wikiFolder: wikiFolderOf(project.settings),
        checkout
      }),
      this.options.fileExists ?? defaultFileExists
    )
  }

  /**
   * The sign-off an agent's brief asks for (#215): only in a team with a role
   * at the after step, which the project had on when the team started
   * (#217), and by the agent's step. The role at build signs off on the
   * approval, or right after it reports the pull request in a team where no
   * agent's approval counts.
   */
  private signOff(
    role: LoadedRole,
    team: readonly string[],
    context: { repo: { owner: string; name: string; defaultBranch: string }; report: string },
    wikiFolder: string
  ): SignOff | null {
    const roles = this.options.roles()
    const facts = (name: string) => roles.find((candidate) => candidate.name === name)
    return chooseSignOff({
      role,
      librarian: team.some((name) => facts(name)?.step === 'after'),
      approval: teamApprovers(roles, team) > 0,
      repo: `${context.repo.owner}/${context.repo.name}`,
      report: context.report,
      defaultBranch: context.repo.defaultBranch,
      wikiFolder
    })
  }

  /**
   * The project's review identity, and whether its token file is there
   * (docs/wiki/approval.md).
   */
  private async reviewIdentity(settings: ProjectSettings): Promise<ReviewIdentity> {
    const { reviewAccount: account, reviewTokenFile: tokenFile } = settings
    if (!account || !tokenFile) return { kind: 'comment' }
    const exists = this.options.fileExists ?? defaultFileExists
    return { kind: 'review-account', account, tokenFile, tokenFileExists: await exists(tokenFile) }
  }

  private async stopPair(
    projectId: string,
    pairId: string,
    store: PairStore
  ): Promise<{ stopped: boolean; reason?: string }> {
    const record = store.get(pairId)
    if (!record) return { stopped: false, reason: 'No such team.' }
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
    // Its last status file, before its log is let go (#210).
    await this.options.writeStatus?.(projectId)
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

/** What decide() reads of a team's record. */
function facts(record: PairRecord): PairFacts {
  const { id, issueKey, status, queuedAt, startAnyway, waitsFor, endedAt } = record
  return {
    id,
    issueKey,
    status,
    queuedAt,
    startAnyway,
    waitsFor,
    endedAt,
    clarify: isClarify(record)
  }
}

/** The project's repo an issue belongs to. */
function repoOf(
  project: NonNullable<ReturnType<PairServiceOptions['project']>>,
  issue: PairIssue
): Repo | undefined {
  return project.repos.find((candidate) => `${candidate.owner}/${candidate.name}` === issue.repo)
}

function sameAttention(a: PairAttention | null, b: PairAttention | null): boolean {
  return a?.kind === b?.kind && a?.message === b?.message
}

async function defaultFileExists(path: string): Promise<boolean> {
  return access(path).then(
    () => true,
    () => false
  )
}
