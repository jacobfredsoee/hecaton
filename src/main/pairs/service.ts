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
import { rm } from 'node:fs/promises'
import { dirname, join } from 'node:path'
import { REQUEST_STEPS, type AppEventType, type RequestStep } from '../../shared/events'
import { pullRequestUrl, type BlockerView } from '../../shared/issues'
import {
  isActive,
  type ClarifyResult,
  type MergeResult,
  type MergeView,
  type PairAttention,
  type PairDescription,
  type PairStuck,
  type PairsView,
  type PairView,
  type RemoveResult,
  type RestartResult,
  type StartResult
} from '../../shared/pairs'
import {
  ALL_GATES_ON,
  roleSetting,
  type GateSwitches,
  type ProjectSettings,
  type Repo
} from '../../shared/projects'
import { errorMessage } from '../../shared/errors'
import type { FolderUpdate, SlotManager, Slot } from '../checkouts/slots'
import type { TrialMerge } from '../checkouts/trial-merge'
import type { ReportRuntime } from '../events/command'
import { appendAppEvent, type TeamEvent } from '../events/log'
import type { Forge, Pipeline, PullRequestInfo } from '../forge/forge'
import { ensurePrivateDir, fileExists, writePrivateFile } from '../platform/files'
import type { AppPaths } from '../platform/paths'
import {
  clarifyKickoff,
  clarifyRestartKickoff,
  continueKickoff,
  leadKickoff,
  leadRestartKickoff,
  librarianKickoff,
  restartKickoff,
  reviewerKickoff,
  stepKickoff,
  workerKickoff
} from '../roles/builtin'
import type { Step } from '../roles/format'
import { roleIsOn } from '../projects/roles'
import { roleStep, type LoadedRole } from '../roles/loader'
import { chooseModel } from '../roles/model'
import { wikiFolderOf } from '../roles/wiki'
import type { SessionInfo, SessionRunner } from '../sessions/runner'
import type { TrustWaiting } from '../sessions/trust'
import {
  clarifyAssignment,
  clarifyRole,
  defaultAssignment,
  pickedFor,
  questionRole,
  roleAssignment,
  startingRoles,
  teamApprovers,
  teamStepRole,
  withChoice,
  withPick
} from './assignment'
import { agentTeam, TeamAgentStarts } from './agent-start'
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
  isClarify,
  newTeamAgent,
  newTeamRecord,
  PairStore,
  toPairView,
  withOwnNames,
  type PairRecord
} from './record'
import { decideAutoMerge, NO_AUTO_MERGE, needsYouPhase } from './automerge'
import { decideBusyHandoff } from './busy'
import { decideCleanup, type SessionFact } from './cleanup'
import { describePair } from './describe'
import { computeGates } from './gates'
import { mergeHold } from './hold'
import { decideSilentLead } from './lead'
import { decideLibrarianStops, questionLibrarians } from './librarian'
import { messageFileText } from './messages'
import {
  decideRequests,
  requestDone,
  type RequestAnswer,
  type RequestDone,
  type RequestState
} from './requests'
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
  /**
   * The roles a project has: the library's, then its own project roles
   * (#533). A team reads its agents' roles here by name, so a project role
   * the lead picked for a step (#222) is found like any other.
   */
  roles(projectId: string): LoadedRole[]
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
   * Starts a team's agent when Start, Clarify or the queue starts its team,
   * asking to trust the project's base folder when Claude Code does not, as a
   * chat's start does (#618, docs/wiki/sessions.md): the agents' service
   * keeps the trust terminal. Left out: the agent just starts.
   */
  trust?: {
    startTeamAgent<T>(
      projectId: string,
      waiting: TrustWaiting,
      promptForTrust: boolean,
      start: () => Promise<T>
    ): Promise<T>
  }
  /**
   * How long a closed gate may go with nobody acting before the pair is
   * stuck, a lead may sit idle without deciding whether its issue is planned
   * first (#212) or after the line about a question (#213), and an agent may
   * sit idle owing a report before it is told to continue (#518), and in
   * place of the ten minutes a hand-off may wait on a busy session (#517).
   * Tests shorten it.
   */
  stuckAfterMs?: number
  /**
   * While a window of the subscription is used up, when it resets, in
   * milliseconds, from the usage snapshots; else null (#518). The line that
   * tells an agent to continue waits for it.
   */
  usedUpUntil?(): number | null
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

/** A start as it was asked for: what a new Start with the same request takes (#618). */
interface StartAsked {
  issueKey: string
  force: boolean
  whenUnblocked: boolean
  /** From auto queue (#430), not from you. */
  auto: boolean
  /**
   * Whether a start that Claude Code refuses, as it does not trust the
   * project's base folder, asks to trust it (#618): false for the start
   * tried again from that prompt.
   */
  promptForTrust: boolean
}

/** The answer to a start or Clarify whose project or issue is gone. */
const notListed = (key: string): { started: false; reason: string } => ({
  started: false,
  reason: `${key} is not in the issue list.`
})

type Pending =
  | ({ kind: 'start'; done(result: StartResult): void } & StartAsked)
  | {
      kind: 'clarify'
      issueKey: string
      /** False for Clarify tried again from the trust prompt it met (#618). */
      promptForTrust: boolean
      done(result: ClarifyResult): void
    }
  | { kind: 'stop'; pairId: string; done(result: { stopped: boolean; reason?: string }): void }
  | {
      kind: 'remove'
      pairId: string
      /** You removed it, so auto queue does not queue its issue again (#430). */
      byYou: boolean
      done(result: RemoveResult): void
    }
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
  | { kind: 'names'; names: ReadonlyMap<string, string>; done(): void }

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
  /**
   * Per session: when the app last saw it at work, or else first saw it in
   * this run of the app (#518). An agent that owes a report is told to
   * continue once it has sat idle the wait since.
   */
  private readonly idleSince = new Map<string, number>()
  /**
   * Per pair: since when a hand-off has waited for each agent whose session
   * was listed as busy on every run since (#517).
   */
  private readonly busySince = new Map<string, Map<string, number>>()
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

  private readonly starts: TeamAgentStarts

  constructor(private readonly options: PairServiceOptions) {
    this.starts = new TeamAgentStarts(options)
  }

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
    const stepOf = this.stepOf(projectId)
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
      beforeStepOn: project ? this.beforeStepOn(projectId, project.settings) : false,
      ...this.questionWait(),
      attention: pair.attention,
      merge: this.mergeView(projectId, pair.id),
      autoMerge: pair.autoMerge,
      approver: this.approver(projectId, project?.settings.gates ?? ALL_GATES_ON, pair)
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
    return this.ask(projectId, {
      issueKey,
      force,
      whenUnblocked,
      auto: false,
      promptForTrust: true
    })
  }

  /**
   * Auto queue (#430) asks for a pair on an issue, as Start does, or for a
   * blocked one as Start when unblocked does. Its team is marked as auto
   * queue's, and a start by auto queue brings back no issue you took out.
   */
  autoQueue(projectId: string, issueKey: string, whenUnblocked: boolean): Promise<StartResult> {
    return this.ask(projectId, {
      issueKey,
      force: false,
      whenUnblocked,
      auto: true,
      promptForTrust: true
    })
  }

  /** Asks for a pair on an issue, as `asked` says. */
  private ask(
    projectId: string,
    { issueKey, force, whenUnblocked, auto, promptForTrust }: StartAsked
  ): Promise<StartResult> {
    return new Promise((done) =>
      this.enqueue(projectId, {
        kind: 'start',
        issueKey,
        force,
        whenUnblocked,
        auto,
        promptForTrust,
        done
      })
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
    return this.askClarify(projectId, issueKey, true)
  }

  /** Asks for Clarify on an issue, as `promptForTrust` says (#618). */
  private askClarify(
    projectId: string,
    issueKey: string,
    promptForTrust: boolean
  ): Promise<ClarifyResult> {
    return new Promise((done) =>
      this.enqueue(projectId, { kind: 'clarify', issueKey, promptForTrust, done })
    )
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

  /**
   * Takes a queued pair out of the queue, or one that left it without
   * starting (#100). Auto queue does not queue its issue again (#430).
   */
  remove(projectId: string, pairId: string): Promise<RemoveResult> {
    return new Promise((done) =>
      this.enqueue(projectId, { kind: 'remove', pairId, byYou: true, done })
    )
  }

  /**
   * Takes a pair auto queue queued out of the queue, as its issue got a label
   * auto queue leaves alone (#430). Unlike Remove, the issue is not taken out
   * of auto queue: without the label, it can be queued again.
   */
  leaveAlone(projectId: string, pairId: string): Promise<RemoveResult> {
    return new Promise((done) =>
      this.enqueue(projectId, { kind: 'remove', pairId, byYou: false, done })
    )
  }

  /** The issues you took out of auto queue (#430), by key. */
  async takenOut(projectId: string): Promise<string[]> {
    return (await this.store(projectId)).takenOut()
  }

  /** Forgets issues you took out of auto queue (#430), once they are closed. */
  async forgetTakenOut(projectId: string, keys: readonly string[]): Promise<void> {
    await (await this.store(projectId)).setTakenOut(keys, false)
  }

  /**
   * Merges a pair's pull request, from the Merge button (docs/wiki/merging.md).
   * The gates are worked out again from fresh GitHub reads first, and nothing
   * is merged while one is closed.
   */
  merge(projectId: string, pairId: string): Promise<MergeResult> {
    return new Promise((done) => this.enqueue(projectId, { kind: 'merge', pairId, done }))
  }

  /**
   * The names the agents of teams gave themselves (#532), by the key of each
   * agent's name file, as last read. A name that is new is kept on its agent
   * in the team's record, in a run of the reconciler, so no other change to
   * the record is lost. Only a project whose loaded records have a new name
   * is run, since the names are read again every few seconds.
   */
  async namesRead(names: ReadonlyMap<string, string>): Promise<void> {
    const projects = [...this.stores]
      .filter(([, store]) => store.all().some((record) => withOwnNames(record, names) !== null))
      .map(([projectId]) => projectId)
    await Promise.all(
      projects.map(
        (projectId) =>
          new Promise<void>((done) => this.enqueue(projectId, { kind: 'names', names, done }))
      )
    )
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
      if (request.kind !== 'names') continue
      let named = false
      for (const record of store.all()) {
        const latest = withOwnNames(record, request.names)
        if (!latest) continue
        await store.put(latest)
        named = true
      }
      if (named) this.options.onChange(projectId)
      request.done()
    }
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
      if (
        request.on &&
        project &&
        this.approver(projectId, project.settings.gates, record) === 'you'
      ) {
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
              reason: errorMessage(error)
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
                reason: errorMessage(error)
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
        request.kind !== 'model' &&
        request.kind !== 'names'
    )
    if (others.length > 0) await this.handleRequests(projectId, project, store, others)
    for (const request of merges) {
      request.done(
        project
          ? await this.mergePair(projectId, project, request.pairId, store, 'button').catch(
              (error: unknown) => ({
                merged: false as const,
                reason: errorMessage(error)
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
            ? await this.startClarify(projectId, project, issue, store, request.promptForTrust)
            : notListed(action.issueKey)
        )
      } else if (action.type === 'refuse-stop' && request?.kind === 'stop') {
        request.done({ stopped: false, reason: action.reason })
      } else if (action.type === 'refuse-remove' && request?.kind === 'remove') {
        request.done({ removed: false, reason: action.reason })
      } else if (action.type === 'start-pair' && request?.kind === 'start') {
        await this.acceptStart(request, action.issueKey, project, issues, store, (project, issue) =>
          this.startPair(projectId, project, issue, store, request)
        )
      } else if (action.type === 'queue-pair' && request?.kind === 'start') {
        await this.acceptStart(request, action.issueKey, project, issues, store, (project, issue) =>
          this.queuePair(
            projectId,
            project,
            issue,
            { force: action.force, auto: request.auto },
            store
          )
        )
      } else if (action.type === 'wait-pair' && request?.kind === 'start') {
        await this.acceptStart(request, action.issueKey, project, issues, store, (project, issue) =>
          this.queuePair(
            projectId,
            project,
            issue,
            { waitsFor: action.waitsFor, auto: request.auto },
            store
          )
        )
      } else if (action.type === 'stop-pair' && request?.kind === 'stop') {
        request.done(await this.stopPair(projectId, action.pairId, store))
      } else if (action.type === 'remove-pair' && request?.kind === 'remove') {
        const removed = store.get(action.pairId)
        await store.remove(action.pairId)
        // Auto queue does not queue an issue you removed again (#430).
        if (request.byYou && removed) await store.setTakenOut([removed.issueKey], true)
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
   * Carries out a start decide() accepted, starting or queueing the pair with
   * `start`, and answers the request. A Start by hand brings back an issue you
   * took out of auto queue (#430).
   */
  private async acceptStart(
    request: Extract<Pending, { kind: 'start' }>,
    issueKey: string,
    project: ReturnType<PairServiceOptions['project']>,
    issues: Map<string, PairIssue>,
    store: PairStore,
    start: (
      project: NonNullable<ReturnType<PairServiceOptions['project']>>,
      issue: PairIssue
    ) => Promise<StartResult>
  ): Promise<void> {
    const issue = issues.get(issueKey)
    if (!request.auto) await store.setTakenOut([issueKey], false)
    request.done(project && issue ? await start(project, issue) : notListed(issueKey))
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
   * are made then. `auto` marks it as auto queue's (#430).
   */
  private async queuePair(
    projectId: string,
    project: NonNullable<ReturnType<PairServiceOptions['project']>>,
    issue: PairIssue,
    how: ({ force: boolean } | { waitsFor: string[] }) & { auto: boolean },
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
      assignment: this.assignment(projectId, project, repo, store),
      agents: [],
      autoMerge: project.settings.autoMerge,
      status: 'queued',
      queuedAt: now,
      startAnyway: 'force' in how && how.force,
      waitsFor: 'waitsFor' in how ? how.waitsFor : null,
      autoQueued: how.auto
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
    // Tried again from the trust prompt, it is a new Start with the same request (#618).
    const asked = {
      issueKey: issue.key,
      force: queued.startAnyway,
      whenUnblocked: false,
      auto: queued.autoQueued,
      promptForTrust: true
    }
    const result = await this.startPair(projectId, project, issue, store, asked, queued)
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
    projectId: string,
    project: NonNullable<ReturnType<PairServiceOptions['project']>>,
    repo: Repo,
    store: PairStore
  ): ReturnType<typeof defaultAssignment> {
    return defaultAssignment({
      roles: this.options.roles(projectId),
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
   * started at once. `asked.auto` is a pair auto queue started at once
   * (#430); a queued one keeps whose it was. When Claude Code does not trust
   * the base folder, the start asks to trust it (#618), and a new Start with
   * `asked` is tried from there.
   */
  private async startPair(
    projectId: string,
    project: NonNullable<ReturnType<PairServiceOptions['project']>>,
    issue: PairIssue,
    store: PairStore,
    asked: StartAsked,
    queued?: PairRecord
  ): Promise<
    { started: true; pairId: string } | { started: false; reason: string; pairId?: string }
  > {
    const now = this.options.now ?? Date.now
    const repo = repoOf(project, issue)
    if (!repo)
      return { started: false, reason: `${issue.repo} is not one of this project's repos.` }

    const roles = this.options.roles(projectId)
    const role = (name: string): LoadedRole | undefined =>
      roles.find((candidate) => candidate.name === name)
    const assignment = this.assignment(projectId, project, repo, store)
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
      waitsFor: null,
      autoQueued: queued?.autoQueued ?? asked.auto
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
      // Its timeline says auto queue put it there (#430), before it started.
      if (record.autoQueued) await appendAppEvent(log, 'auto-queued', { issue: issue.key })
      await appendAppEvent(log, 'started', {
        issue: issue.key,
        agents: record.agents.map((agent) => agent.id),
        // So the roles at build of a led team, started later, carry on from it (#64, #211).
        ...(continued ? { continued: true } : {})
      })

      for (const name of starting) {
        const agent = record.agents.find((candidate) => candidate.role === name)
        const roleFile = role(name)
        if (!agent || !roleFile) throw new Error(`The role ${name} is not loaded.`)
        // The role that leads the issue has its own first prompt (#211), and
        // an existing branch is continued, which the worker is told (#64).
        const kickoff =
          roleFile.step === 'lead'
            ? leadKickoff(issue.key)
            : continued
              ? continueKickoff(issue.key, branch)
              : workerKickoff(issue.key)
        const started = await this.startTeamAgent(
          projectId,
          this.teamWaiting(issue.key, 'Start', async () => {
            const again = await this.ask(projectId, { ...asked, promptForTrust: false })
            return again.started ? this.firstSession(projectId, again.pairId) : null
          }),
          asked.promptForTrust,
          () =>
            this.starts.fromBrief(
              projectId,
              project,
              record,
              agent,
              roleFile,
              store,
              // Start never starts a reviewer, so it has no review identity to give.
              {
                planning: this.beforeStepOn(projectId, project.settings),
                lead: leadRole,
                reviewed,
                review: { kind: 'comment' }
              },
              null,
              kickoff
            )
        )
        if ('refused' in started) throw new Error(started.refused)
        await save({ agents: (store.get(pairId) ?? record).agents })
      }
      await save({ status: 'running' })
      return { started: true, pairId }
    } catch (error) {
      const reason = errorMessage(error)
      if (slot) await slots.free(slot, repo).catch(() => {})
      await save({ status: 'failed', error: reason, endedAt: now() })
      return { started: false, reason, pairId }
    }
  }

  /**
   * Clarify (#206): makes a team of one planner on the issue and starts it,
   * in the project's base folder, with its brief for an issue. No slot and no
   * branch: it reads the repo's own folder and changes no files. If the start
   * fails, the record is marked failed with the reason. When Claude Code does
   * not trust the base folder, the start asks to trust it (#618), and Clarify
   * is tried again from there.
   */
  private async startClarify(
    projectId: string,
    project: NonNullable<ReturnType<PairServiceOptions['project']>>,
    issue: PairIssue,
    store: PairStore,
    promptForTrust: boolean
  ): Promise<ClarifyResult> {
    const now = this.options.now ?? Date.now
    const repo = repoOf(project, issue)
    if (!repo) {
      return { started: false, reason: `${issue.repo} is not one of this project's repos.` }
    }
    const roles = this.options.roles(projectId)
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
      waitsFor: null,
      autoQueued: false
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
      const sessionId = await this.startTeamAgent(
        projectId,
        this.teamWaiting(issue.key, 'Clarify', async () => {
          const again = await this.askClarify(projectId, issue.key, false)
          return again.started ? again.sessionId : null
        }),
        promptForTrust,
        () =>
          this.starts.planner(
            projectId,
            project,
            record,
            agent,
            roleFile,
            store,
            clarifyKickoff(issue.key)
          )
      )
      await save({ agents: (store.get(pairId) ?? record).agents, status: 'running' })
      return { started: true, pairId, sessionId }
    } catch (error) {
      const reason = errorMessage(error)
      await save({ status: 'failed', error: reason, endedAt: now() })
      return { started: false, reason, pairId }
    }
  }

  /**
   * Starts the first agents of a team on an issue, from Start, Clarify or the
   * queue, through the agents' service, which asks to trust the project's
   * base folder when Claude Code does not (#618). With none, it just starts.
   */
  private startTeamAgent<T>(
    projectId: string,
    waiting: TrustWaiting,
    promptForTrust: boolean,
    start: () => Promise<T>
  ): Promise<T> {
    const trust = this.options.trust
    return trust ? trust.startTeamAgent(projectId, waiting, promptForTrust, start) : start()
  }

  /**
   * What waits for the project's base folder to be trusted when a team's
   * start on the issue met the prompt (#618): the same request once more,
   * which asks no second time, from `again`, which gives the session of the
   * new team's first agent, if it started. `button` is the issue's button
   * that asks again: Start or Clarify.
   */
  private teamWaiting(
    issueKey: string,
    button: 'Start' | 'Clarify',
    again: () => Promise<string | null>
  ): TrustWaiting {
    return {
      what: 'team',
      view: { talk: null, role: null, team: issueKey },
      askAgain: `Press ${button} on the issue`,
      retry: async () => ({ sessionId: await again(), trustTerminalId: null })
    }
  }

  /** The session of a pair's first agent that has one, or null. */
  private firstSession(projectId: string, pairId: string): string | null {
    const record = this.stores.get(projectId)?.get(pairId)
    return record?.agents.find((agent) => agent.sessionId)?.sessionId ?? null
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
        await this.endTeam(projectId, store, record, {
          status: 'done',
          attention: null,
          endedAt: (this.options.now ?? Date.now)()
        })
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
    this.noteIdle(record, now)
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
          error: errorMessage(error)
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

    // A hand-off that waits on a session that stays busy after its agent said
    // it rests needs you (#517), when nothing else does. Nothing is typed.
    // Its wait is timed on every run, also one that needs you for another
    // reason, so only the attention is chosen here.
    const busy = this.busyHandoff(projectId, record.id, state, decision.busy, now)
    attention ??= busy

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
   * Times the hand-offs that wait on a busy session (#517): an agent's wait
   * starts on the first run that finds it so, and ends on the first that
   * does not. Returns what needs you about one that waited too long.
   */
  private busyHandoff(
    projectId: string,
    pairId: string,
    state: TeamState,
    busy: readonly string[],
    now: number
  ): PairAttention | null {
    const key = `${projectId} ${pairId}`
    const before = this.busySince.get(key)
    const waitingSince = new Map(busy.map((agent) => [agent, before?.get(agent) ?? now]))
    this.busySince.set(key, waitingSince)
    return decideBusyHandoff({
      agents: state.agents,
      events: state.events,
      waitingSince,
      now,
      ...(this.options.stuckAfterMs !== undefined ? { waitMs: this.options.stuckAfterMs } : {})
    })
  }

  /**
   * Notes since when each of a team's sessions has been idle, at the
   * earliest (#518): the last run that saw it at work, or else the first run
   * of the app that saw it. The wait before an agent that owes a report is
   * told to continue counts from it. The stuck check counts its agents seen
   * at work the same way (`activeAt`), so the line is due no later than the
   * team would be stuck, and typed first.
   */
  private noteIdle(record: PairRecord, now: number): void {
    const sessions = this.options.sessions()
    if (!sessions) return
    for (const agent of record.agents) {
      if (!agent.sessionId) continue
      const session = sessions.find((candidate) => candidate.id === agent.sessionId)
      const idle = session?.status === 'idle'
      if (!idle || !this.idleSince.has(agent.sessionId)) this.idleSince.set(agent.sessionId, now)
    }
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
      approver: this.approver(projectId, state.gateSwitches, record),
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
    const roles = this.options.roles(projectId)
    const { rolesOn } = project.settings
    const title = (name: string): string =>
      roles.find((candidate) => candidate.name === name)?.title ?? name
    const agents = path?.state.agents ?? this.agentFacts(projectId, record)
    // The role the team adds at a step: the one the lead picked there (#222).
    const added = (step: RequestStep) => teamStepRole(roles, rolesOn, record.assignment, step)
    const stepRoles: Partial<Record<RequestStep, string>> = {}
    // The role the team runs at a step: its agent's there, else the one it adds.
    const atStep: Partial<Record<RequestStep, string>> = {}
    for (const step of REQUEST_STEPS) {
      const role = added(step)
      if (role) stepRoles[step] = role.title
      const name = agents.find((agent) => agent.step === step)?.role ?? role?.name
      if (name !== undefined) atStep[step] = name
    }
    // The role a question is asked of (#220), by its facts.
    const asked = questionRole(roles, rolesOn)
    const answers = decideRequests({
      running: record.status === 'running',
      agents: agents.map((agent) => ({ ...agent, title: title(agent.role) })),
      events,
      stepRoles,
      questionRole: asked ? { name: asked.name, title: asked.title } : null,
      choosing: this.choosing(project.settings, atStep, title),
      picking: {
        steps: Object.fromEntries(
          Object.entries(atStep).map(([step, name]) => [step, title(name)])
        ),
        roles: roles.map((role) => ({
          name: role.name,
          title: role.title,
          step: role.step,
          on: roleIsOn(role, rolesOn)
        }))
      },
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
            const why = errorMessage(error)
            return {
              refused:
                answer.type === 'answer'
                  ? `Could not save the answer: ${why}`
                  : answer.type === 'ask-librarian'
                    ? `Could not ask a librarian: ${why}`
                    : answer.type === 'choose'
                      ? `Could not keep the choice: ${why}`
                      : answer.type === 'pick'
                        ? `Could not keep the pick: ${why}`
                        : `Could not start the ${answer.step} step: ${why}`
            }
          }
        )
      }
      this.typed.add(key)
      if (
        answer.type === 'start' ||
        answer.type === 'ask-librarian' ||
        answer.type === 'choose' ||
        answer.type === 'pick'
      ) {
        changed = true
      }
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
   * librarian starts one (#220). A choice is kept in the team's assignment
   * (#432), and so is a pick (#222), which puts its role's agent at the step.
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
    if (answer.type === 'choose') return this.keepChoice(projectId, project, record, store, answer)
    if (answer.type === 'pick') return this.keepPick(projectId, project, record, store, answer)
    if (answer.type === 'bring-back') {
      if (answer.stopped && this.options.resume) {
        // If it does not resume, the hand-off says the session is stopped.
        await this.options.resume(projectId, answer.sessionId).catch(() => {})
      }
      return { done: requestDone(answer, null) }
    }
    const { state, decision } = path
    let current = store.get(record.id) ?? record
    const stepOf = this.stepOf(projectId)
    let agent =
      current.agents.find((candidate) => candidate.id === answer.agentId) ??
      // A pick earlier in this run put another agent at the step (#222).
      current.agents.find(
        (candidate) => !candidate.sessionId && agentStep(candidate, stepOf) === answer.step
      )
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
    const roleFile = this.options.roles(projectId).find((candidate) => candidate.name === name)
    if (!roleFile) return { refused: `The role ${name} is not loaded.` }
    const kickoff = stepKickoff(
      answer.step,
      record.issueKey,
      decision.reported,
      state.agents.some((candidate) => candidate.approvalCounts)
    )
    if (kickoff === null) return { refused: `The turn of the ${answer.step} step has not come.` }
    const started = await this.starts.fromBrief(
      projectId,
      project,
      current,
      agent,
      roleFile,
      store,
      agentTeam(state),
      decision.reported,
      kickoff
    )
    if ('refused' in started) return started
    return { done: requestDone(answer, { id: agent.id, title: roleFile.title }) }
  }

  /**
   * Keeps a choice of the lead's (#432) on the entry of its role in the
   * team's assignment, so the role's agent at the step runs on it from its
   * first start, also one the team adds there later, such as the role at
   * before. Brought back or restarted, an agent keeps what it ran on. The
   * role is the one at the step as the record is now, so a pick earlier in
   * the same run (#222) gets the choice.
   */
  private async keepChoice(
    projectId: string,
    project: NonNullable<ReturnType<PairServiceOptions['project']>>,
    record: PairRecord,
    store: PairStore,
    answer: Extract<RequestAnswer, { type: 'choose' }>
  ): Promise<{ done: RequestDone } | { refused: string }> {
    const roles = this.options.roles(projectId)
    const latest = store.get(record.id) ?? record
    const stepOf = this.stepOf(projectId)
    const name =
      latest.agents.find((agent) => agentStep(agent, stepOf) === answer.step)?.role ??
      pickedFor(latest.assignment, answer.step, (role) => ({ step: stepOf(role) })) ??
      answer.role
    const roleFile = roles.find((candidate) => candidate.name === name)
    if (!roleFile) return { refused: `The role ${name} is not loaded.` }
    await store.put({
      ...latest,
      assignment: withChoice(latest.assignment, roleFile, project.settings, answer.choice)
    })
    return { done: requestDone(answer, null) }
  }

  /**
   * Keeps a pick of the lead's (#222): the picked role's entry takes the
   * place of the role at its step in the team's assignment, with what the
   * lead chose there (#432), and the agent at the step, not started yet,
   * gives its place to a new agent of the picked role, `<role>-1` with a
   * fresh token. So a team never has two roles at one step, and a role the
   * team adds there later, such as the role at before, is the one picked
   * (`teamStepRole`). Saved before the agent's session starts, so its
   * reports are checked against its token.
   */
  private async keepPick(
    projectId: string,
    project: NonNullable<ReturnType<PairServiceOptions['project']>>,
    record: PairRecord,
    store: PairStore,
    answer: Extract<RequestAnswer, { type: 'pick' }>
  ): Promise<{ done: RequestDone } | { refused: string }> {
    const role = this.options.roles(projectId).find((candidate) => candidate.name === answer.role)
    if (!role) return { refused: `The role ${answer.role} is not loaded.` }
    const stepOf = this.stepOf(projectId)
    const latest = store.get(record.id) ?? record
    const assignment = withPick(latest.assignment, role, project.settings, (name) => ({
      step: stepOf(name)
    }))
    const entry = assignment.roles.find((candidate) => candidate.role === role.name)
    const agents = latest.agents.map((agent) =>
      !entry ||
      agent.sessionId !== null ||
      agent.role === role.name ||
      agentStep(agent, stepOf) !== answer.step
        ? agent
        : newTeamAgent({
            projectId,
            repoName: latest.repo.name,
            repos: project.repos.map((candidate) => candidate.name),
            issueNumber: latest.issueNumber,
            role: entry
          })
    )
    await store.put({ ...latest, assignment, agents })
    return { done: requestDone(answer, null) }
  }

  /** A role's step in a project, by its name, from the project's roles as they are now. */
  private stepOf(projectId: string): (role: string) => Step | null {
    const roles = this.options.roles(projectId)
    return (role) => roleStep(roles, role)
  }

  /**
   * What a choice of the lead's may be for (#432): null when the project does
   * not let it choose. Else, at each step, the role the team runs there: its
   * agent's, or the role it would add there when it has none yet, such as the
   * role at before, the one the lead picked (#222) included, with whether the
   * project sets its model and its effort.
   */
  private choosing(
    settings: ProjectSettings,
    atStep: Partial<Record<RequestStep, string>>,
    title: (name: string) => string
  ): RequestState['choosing'] {
    if (!settings.leadChoosesModels) return null
    const choosing: NonNullable<RequestState['choosing']> = {}
    for (const step of REQUEST_STEPS) {
      const name = atStep[step]
      if (name === undefined) continue
      choosing[step] = {
        role: name,
        title: title(name),
        modelSet: chooseModel({ project: roleSetting(settings.roleModels, name) }) !== null,
        effortSet: roleSetting(settings.roleEfforts, name) !== undefined
      }
    }
    return choosing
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
    const roleFile = this.options
      .roles(projectId)
      .find((candidate) => candidate.name === answer.role)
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
      role: roleAssignment(roleFile, settings)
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
    await this.starts.questionLibrarian(projectId, project, current, agent, roleFile, store, {
      agent: message.from.agent,
      role: message.from.role
    })
    return { done: requestDone(answer, null) }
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
    const roleFile = this.options
      .roles(projectId)
      .find((candidate) => candidate.name === agent.role)
    if (!roleFile) return refuse(`The role ${agent.role} is not loaded.`)
    // A librarian started for a question starts on it again (#220).
    if (agent.question !== undefined) {
      const by = questionLibrarians(this.options.events(projectId, record.id)).get(agent.id)?.by
      const asker = record.agents.find((candidate) => candidate.id === by)
      if (!asker) return refuse("The question it was started for is not in the team's log.")
      return this.restarted(
        projectId,
        pairId,
        agent.id,
        await this.starts.questionLibrarian(projectId, project, record, agent, roleFile, store, {
          agent: asker.id,
          role: asker.role
        })
      )
    }
    // A planner alone on its issue has no checkout or pull request (#206). One
    // brought into a team that builds its issue (#207) is started again by
    // `TeamAgentStarts.fromBrief`.
    if (isClarify(record) || !record.branch || !record.slot) {
      return this.restarted(
        projectId,
        pairId,
        agent.id,
        await this.starts.planner(
          projectId,
          project,
          record,
          agent,
          roleFile,
          store,
          clarifyRestartKickoff(record.issueKey)
        )
      )
    }
    const now = (this.options.now ?? Date.now)()
    const state = await this.teamState(projectId, project, record, record.branch, now)
    const pr = decideTeam(state).reported
    const started = await this.starts.fromBrief(
      projectId,
      project,
      record,
      agent,
      roleFile,
      store,
      agentTeam(state),
      pr,
      // The role that leads the issue reads where it stands with the status command (#211).
      roleFile.step === 'lead' ? leadRestartKickoff() : restartKickoff(record.issueKey, pr)
    )
    if ('refused' in started) return refuse(started.refused)
    return this.restarted(projectId, pairId, agent.id, started.sessionId)
  }

  /** Records that an agent was started again, and tells the window. */
  private async restarted(
    projectId: string,
    pairId: string,
    agentId: string,
    sessionId: string
  ): Promise<RestartResult> {
    const log = this.options.paths.eventLog(projectId, pairId)
    await appendAppEvent(log, 'restarted', { agent: agentId, sessionId }).catch(() => {})
    this.options.onChange(projectId)
    return { restarted: true, how: 'started' }
  }

  /**
   * Starts the agents of a step that have no session yet, when the step's
   * turn comes in `advance` (#318): each with `TeamAgentStarts.fromBrief`, the step's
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
      const roleFile = this.options
        .roles(projectId)
        .find((candidate) => candidate.name === agent.role)
      if (!roleFile) throw new Error(`the role ${agent.role} is not loaded`)
      const started = await this.starts.fromBrief(
        projectId,
        project,
        current,
        agent,
        roleFile,
        store,
        agentTeam(state),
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
        message: `Could not start the ${what}: ${errorMessage(error)}. Trying again in a minute.`
      }
    }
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

    const roles = this.options.roles(projectId)
    let current = store.get(record.id) ?? record
    let agent = current.agents.find((candidate) => candidate.id === plan.agentId)
    if (!agent)
      ({ current, agent } = await this.addStepAgent(projectId, project, record, store, 'before'))
    const name = agent.role
    const roleFile = roles.find((candidate) => candidate.name === name)
    if (!roleFile) throw new Error(`the role ${name} is not loaded`)
    await this.starts.planner(projectId, project, current, agent, roleFile, store, plan.kickoff)
    this.typed.add(key)
    await appendAppEvent(log, 'planning-started', { ...details, agent: agent.id }, () => begun)
    this.options.onChange(projectId)
  }

  /**
   * Adds the role the team runs at a step to a running team, as one more
   * agent (#207, #208): the role the lead picked for the step (#222), else
   * the one the project has on there, `<role>-1`, with a fresh token, on the
   * model and effort the project or its role file gives. Saved before its
   * session starts, so its reports are checked against it.
   */
  private async addStepAgent(
    projectId: string,
    project: NonNullable<ReturnType<PairServiceOptions['project']>>,
    record: PairRecord,
    store: PairStore,
    step: RequestStep
  ): Promise<{ current: PairRecord; agent: PairRecord['agents'][number] }> {
    const { settings } = project
    const latest = store.get(record.id) ?? record
    const role = teamStepRole(
      this.options.roles(projectId),
      settings.rolesOn,
      latest.assignment,
      step
    )
    if (!role) throw new Error(`no role in this project is on at the ${step} step`)
    const agent = newTeamAgent({
      projectId,
      repoName: record.repo.name,
      repos: project.repos.map((candidate) => candidate.name),
      issueNumber: record.issueNumber,
      role: roleAssignment(role, settings)
    })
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
    if (!(await (this.options.fileExists ?? fileExists)(briefFile))) {
      return refuse('Its brief is missing.')
    }
    // Asked before it is stopped: one that cannot tell is left running. An
    // agent with no message yet has no conversation, and starts without one (#573).
    const resume = await this.options.runner.conversationToResume(session)
    if (session.status !== null) await this.options.runner.stop(session.id)
    const sessionId = await this.starts.resumeOnModel(
      projectId,
      project,
      record,
      agent,
      this.options.roles(projectId).find((candidate) => candidate.name === agent.role),
      store,
      resume,
      { model: request.choice.model, effort: request.choice.effort }
    )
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
      state.review.kind === 'review-account' &&
      this.approver(projectId, switches, record) === 'team'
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
        url: pullRequest?.url ?? pullRequestUrl(`${repo.owner}/${repo.name}`, reported),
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
      agents: this.agentFacts(projectId, record),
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
      beforeStepOn: this.beforeStepOn(projectId, project.settings),
      usedUpUntil: this.options.usedUpUntil?.() ?? null,
      ...(this.options.stuckAfterMs !== undefined
        ? { continueAfterMs: this.options.stuckAfterMs }
        : {})
    }
  }

  /** What decideTeam and the requests (#208) read about a team's agents. */
  private agentFacts(projectId: string, record: PairRecord): TeamAgentFacts[] {
    const roles = this.options.roles(projectId)
    const sessions = this.options.sessions()
    return record.agents.map((agent) => {
      const session = sessions?.find((candidate) => candidate.id === agent.sessionId)
      // Facts are read by name on every run, so a team keeps its roles (#198).
      const facts = roles.find((candidate) => candidate.name === agent.role)
      // A librarian started for a question is kept out of the turns and out of
      // `allIdle` (#220); `agentStep` puts it at no step of the path.
      const forQuestion = agent.question !== undefined
      const idleSince = agent.sessionId ? this.idleSince.get(agent.sessionId) : undefined
      return {
        id: agent.id,
        role: agent.role,
        step: agentStep(agent, () => facts?.step ?? null),
        ...(forQuestion ? { forQuestion } : {}),
        approvalCounts: facts?.approvalCounts ?? false,
        sessionId: agent.sessionId,
        startedAt: agent.startedAt ?? (agent.sessionId ? record.createdAt : null),
        session: agent.sessionId ? (session ? { status: session.status } : 'unlisted') : null,
        // Since when it has been idle, at the earliest (#518), while it is listed idle.
        ...(idleSince !== undefined && session?.status === 'idle' ? { idleSince } : {})
      }
    })
  }

  /**
   * Who approves a pair's pull request (#197): `whoApproves`, from the
   * project's gates and the team's roles as they are now.
   */
  private approver(
    projectId: string,
    gates: GateSwitches,
    team: { agents: { role: string }[] }
  ): Approver {
    return whoApproves({
      approvedGate: gates.approved,
      approvers: teamApprovers(
        this.options.roles(projectId),
        team.agents.map((agent) => agent.role)
      )
    })
  }

  /**
   * Whether the project has a role at the before step on (#207), as it has it
   * now: switching it on at the round limit starts the round.
   */
  private beforeStepOn(projectId: string, settings: ProjectSettings): boolean {
    return clarifyRole(this.options.roles(projectId), settings.rolesOn) !== null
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
    if (via === 'auto' && this.approver(projectId, state.gateSwitches, record) === 'you') {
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
      return refuse(`GitHub did not merge PR #${reported}: ${errorMessage(error)}`)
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
    let released: { branch: string | null; deleted: boolean; folder: FolderUpdate | null } | null =
      null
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
            branchDeleted: released?.deleted ?? null,
            // The repo's own folder after a team in a worktree slot (#578),
            // with what its timeline line names. Null after a main slot, or
            // when this run did not release the slot.
            folder: released?.folder
              ? {
                  repo: `${record.repo.owner}/${record.repo.name}`,
                  defaultBranch: record.repo.defaultBranch,
                  ...released.folder
                }
              : null
          })
        } else if (step.type === 'mark-done') {
          await this.endTeam(projectId, store, record, { status: 'done', attention: null })
          this.options.onRepoHealth?.(projectId)
        }
      }
    } catch (error) {
      const message = errorMessage(error)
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
   * The project's review identity, and whether its token file is there
   * (docs/wiki/approval.md).
   */
  private async reviewIdentity(settings: ProjectSettings): Promise<ReviewIdentity> {
    const { reviewAccount: account, reviewTokenFile: tokenFile } = settings
    if (!account || !tokenFile) return { kind: 'comment' }
    const exists = this.options.fileExists ?? fileExists
    return { kind: 'review-account', account, tokenFile, tokenFileExists: await exists(tokenFile) }
  }

  /**
   * Ends a team: saves the latest of its record with `ending`, writes its last
   * status file before its log is let go (#210), deletes its agents' name
   * files (#532), whose names the record keeps, then tells the window. The
   * one order of the three places that end a team.
   */
  private async endTeam(
    projectId: string,
    store: PairStore,
    record: PairRecord,
    ending: Partial<PairRecord> & Pick<PairRecord, 'status'>
  ): Promise<void> {
    const latest = store.get(record.id) ?? record
    await store.put({ ...latest, ...ending })
    await this.options.writeStatus?.(projectId)
    for (const { nameKey } of latest.agents) {
      if (nameKey === undefined) continue
      await rm(this.options.paths.chatNameFile(nameKey), { force: true }).catch(() => {})
    }
    this.options.onChange(projectId)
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
        problems.push(`${agent.id}: ${errorMessage(error)}`)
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
    await this.endTeam(projectId, store, record, {
      status: 'stopped',
      endedAt: (this.options.now ?? Date.now)()
    })
    // Auto queue does not queue an issue whose team you stopped again (#430).
    await store.setTakenOut([record.issueKey], true)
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
  return a?.kind === b?.kind && a?.message === b?.message && a?.agent === b?.agent
}
