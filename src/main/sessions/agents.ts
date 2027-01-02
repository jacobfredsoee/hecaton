// The agents of each project, the view the window shows for the selected one:
// docs/wiki/sessions.md, docs/wiki/chats-and-talks.md and
// docs/wiki/agents-pane.md. The main process
// owns the list and the terminal attached to each running session, so the
// window can rebuild everything after a reload.

import { access, rm } from 'node:fs/promises'
import { dirname, join } from 'node:path'
import { AGENT_TYPES, agentTypeEmblem } from '../../shared/agent-types'
import {
  capitalized,
  type AgentBadge,
  type AgentsView,
  type AgentView,
  type PairAgentsView,
  type QueuedPairView
} from '../../shared/agents'
import { isEffort, type Effort } from '../../shared/effort'
import { roleEmblem, type AgentEmblem } from '../../shared/emblems'
import { issueKey, parseIssueKey, type IssueKey } from '../../shared/issues'
import { MODEL_NAME, modelLine, type ModelAndEffort } from '../../shared/models'
import { isActive } from '../../shared/pairs'
import { roleSetting } from '../../shared/projects'
import { errorMessage } from '../../shared/errors'
import { folderReadRule } from '../events/command'
import type { TeamEvent } from '../events/log'
import { newToken } from '../events/tokens'
import { ensurePrivateDir, fileExists, writePrivateFile } from '../platform/files'
import { describePair, UNLISTED_GRACE_MS } from '../pairs/describe'
import { escapeRegExp, repoPart } from '../pairs/naming'
import { STEPS, type Step } from '../roles/format'
import type { LoadedRole } from '../roles/loader'
import { barStartRefusal } from '../projects/roles'
import { barBrief, barFiles } from '../roles/bar-brief'
import { writeBrief } from '../roles/builtin'
import { ownDrawing } from '../roles/drawing'
import { chooseEffort, chooseModel, chooseSkills } from '../roles/model'
import { roleSkillsRepo } from '../roles/project-roles'
import { roleStartOptions, writeRepoSkillsPlugin } from '../roles/skills'
import { findWikiIndexes, wikiFolderOf, wikiIndexPaths } from '../roles/wiki'
import { chatBrief, namingPart } from './chat-names'
import type { RoleAgentStore } from './role-agents'
import type { TerminalManager } from './terminals'
import { doneOrder, sameStopTimes, stopTimes, type DoneCandidate } from './done'
import {
  explainAction,
  type ExplainAction,
  explainLabel,
  explainPrompt,
  explainSessionName,
  isExplainSessionName,
  outputFileName
} from './explainers'
import { mainFailures } from './main-failures'
import { logsText } from './parse'
import { SessionPoller } from './poller'
import { isTalkSessionName, talkLabel, talkPrompt, talkSessionName } from './talks'
import {
  stillNotTrusted,
  trustView,
  type ChatStart,
  type OpenTrust,
  type TrustWaiting
} from './trust'
import {
  sessionEnv,
  WorkspaceNotTrustedError,
  type SessionInfo,
  type SessionRunner,
  type StartOptions
} from './runner'

/**
 * A short word for a session's state. Unknown states are shown as Claude Code
 * says them. A session Claude Code could not start is listed with no status,
 * as a stopped one, but `state: "failed"` (#574).
 */
export function badgeFor(
  session: Pick<SessionInfo, 'status' | 'state' | 'waitingFor'>
): AgentBadge {
  const { status, state, waitingFor } = session
  if (status === null) return state === 'failed' ? 'failed' : 'stopped'
  if (status === 'busy') return 'working'
  if (status === 'idle') return 'idle'
  if (status === 'waiting') {
    if (waitingFor === 'permission prompt') return 'permission prompt'
    return waitingFor ? `waiting: ${waitingFor}` : 'waiting'
  }
  return state ? `${status}: ${state}` : status
}

/** Where the agents pane lists a chat or an agent started from the agent bar (#102). */
export type AgentGroup = 'top' | 'done'

/**
 * A chat or role agent whose session runs, whatever it is doing, goes in the
 * top list. A stopped one goes under Done, unless it is being restarted: then
 * it is back at the top at once, before Claude Code lists it as running. One
 * that failed has no status either, so it goes under Done too (#574).
 */
export function agentGroup(
  session: Pick<SessionInfo, 'status'>,
  { restarting = false }: { restarting?: boolean } = {}
): AgentGroup {
  return session.status === null && !restarting ? 'done' : 'top'
}

/**
 * A team's agents in the order its block lists them (#211): the agent that
 * leads the issue first, then the others in the order of the path, by their
 * role's step, and an agent with no step last. Agents at one step keep the
 * order they joined the team in.
 */
export function inPathOrder<Agent extends { step: Step | null }>(
  agents: readonly Agent[]
): Agent[] {
  const place = (agent: Agent): number =>
    agent.step === null ? STEPS.length : STEPS.indexOf(agent.step)
  return [...agents].sort((a, b) => place(a) - place(b))
}

/**
 * When a change of model or effort is made (#39, #103): now when the session
 * is idle or stopped, so no work is cut off; pending while it is busy or waits
 * for an answer, until it is next idle; never when its session is gone.
 */
export function whenToRestart(
  session: Pick<SessionInfo, 'status'> | undefined
): 'now' | 'pending' | 'gone' {
  if (!session) return 'gone'
  return session.status === 'idle' || session.status === null ? 'now' : 'pending'
}

/** The chat number of a session of this project, or null if it is not one of its chats. */
export function chatNumber(projectId: string, name: string): number | null {
  const match = new RegExp(`^hecaton-${escapeRegExp(projectId)}-chat-(\\d+)$`).exec(name)
  return match ? Number(match[1]) : null
}

/**
 * The number in the session name of an agent of this project started with a
 * role from the agent bar (`hecaton-<project>-<role>-<n>`, #201), or null if
 * the name is not one. Only numbers new agents: the record decides which
 * session is one. A pair agent's name ends in its role and a chat's is
 * `hecaton-<project>-chat-<n>`, a reserved name, so neither is one.
 */
export function roleAgentNumber(projectId: string, role: string, name: string): number | null {
  const match = new RegExp(
    `^hecaton-${escapeRegExp(projectId)}-${escapeRegExp(role)}-(\\d+)$`
  ).exec(name)
  return match ? Number(match[1]) : null
}

const RESUME_GRACE_MS = 30_000

/** What a chat is, in front of its model line (#174): the agent bar's Generalist. */
const GENERALIST = AGENT_TYPES[0].name

export interface AgentProject {
  id: string
  baseFolder: string
  /** For the briefs of agents started with a role. */
  name?: string
  repos?: { owner: string; name: string; path: string; folder: string }[]
  /**
   * The project's model, effort and more skills per role (#39, #103, #196),
   * and which roles are on (#195).
   */
  settings?: {
    roleModels?: Readonly<Record<string, string>>
    roleEfforts?: Readonly<Record<string, Effort>>
    roleSkills?: Readonly<Record<string, readonly string[]>>
    rolesOn?: Readonly<Record<string, boolean>>
    /** The folder each repo keeps its wiki in (#214). Left out: the default. */
    wikiFolder?: string
  }
}

/** The library of roles and the agents started with them from the agent bar (#34, #201). */
export interface RoleAgentsOptions {
  store: RoleAgentStore
  /**
   * The roles a project has (#201): every valid role in the library, built-in
   * and yours, and the project's own project roles (#533). The bar starts the
   * ones the project has on.
   */
  roles(projectId: string): { roles: LoadedRole[] }
  briefFile(projectId: string, sessionName: string): string
  /**
   * The skills that ship with the app (decision 40): an agent started with
   * a role loads them, at its start and at every restart. A chat and a talk have no
   * role and do not (docs/wiki/sessions.md).
   */
  skillsDir?: string
}

/**
 * How a new chat, agent from the agent bar, talk or explainer names itself
 * (#144, #532): its brief gives it the chat-name command, which writes the
 * name to the session's own name file.
 */
export interface ChatNamingOptions {
  /** The name file of the session with this key. */
  file(key: string): string
  /** The chat-name command line for a session's brief, without the name. */
  commandLine(file: string): string
  /**
   * The tool rule that lets a session run it with no permission prompt (see
   * docs/wiki/claude-code-permissions.md).
   */
  allowRule: string
  /** A new random key, 32 hex characters. */
  newKey?(): string
}

/**
 * Where a team's files are, for its explainer (#305), from Explain on a
 * running team's heading. Without them, no team can be explained.
 */
export interface ExplainOptions {
  /** The team's folder (#208), which its explainer may read with no permission prompt. */
  teamDir(projectId: string, pairId: string): string
  /** The team's status file (#210), in its folder. */
  statusFile(projectId: string, pairId: string): string
  /** The team's output folder, in its folder: each agent's recent terminal output. */
  outputDir(projectId: string, pairId: string): string
}

/** A pair as the agents pane needs it, from the pair records and its event log. */
export interface PairAgentsSource {
  pairId: string
  issueKey: string
  /** A team of one planner on its issue, from Clarify (#206). */
  clarify: boolean
  repo: string
  issueNumber: number
  title: string
  branch: string | null
  status: PairAgentsView['status']
  agents: {
    id: string
    role: string
    sessionId: string | null
    /** When the session was started; the pair's own start for records that do not say. */
    startedAt: number | null
    /** Its role's step (#198), which says whether the team has a review step. */
    step: Step | null
    /** The model it was started on; null for your default (#39). */
    model: string | null
    /** The effort it was started at; null for your default (#103). */
    effort: Effort | null
    /** The name it gave itself (#532). Left out until it has one. */
    ownName?: string
  }[]
  createdAt: number
  /** When it ended, as its record says: for a done pair, when it merged. Null or left out when not known. */
  endedAt?: number | null
  events: TeamEvent[]
  maxRounds: number
  /**
   * Whether its project has a role at the before step on (#207): at the round
   * limit, the team then plans instead of needing you. Left out: off.
   */
  beforeStepOn?: boolean
  /**
   * How long its lead may sit idle after the line about a question before
   * the question comes to you (#213). Left out: five minutes. Tests shorten it.
   */
  questionWaitMs?: number
  attention: PairAgentsView['attention']
  merge: PairAgentsView['merge']
  autoMerge: boolean
  /** Who approves its pull request, from `whoApproves` (#197). */
  approver: PairAgentsView['approver']
}

export interface AgentServiceOptions {
  runner: SessionRunner
  terminals: TerminalManager
  project(projectId: string): AgentProject | null
  /** Every project, by id: each listing keeps when their chats and role agents stopped (#150). */
  projectIds?(): string[]
  onChange(view: AgentsView): void
  /** What is missing for sessions to work: tools, sign-ins. Empty when all is well. */
  checkEnvironment(): Promise<string[]>
  /**
   * The project's active, merged and done pairs, whose agents are listed
   * under their issue.
   */
  pairAgents?(projectId: string): PairAgentsSource[]
  /** The project's queued pairs, in line, and those that left the queue (#100). */
  queuedPairs?(projectId: string): QueuedPairView[]
  now?(): number
  /** Called after each change in the session list, for example to deliver hand-offs. */
  onSessions?(): void
  /** Waits used when typing a hand-off, shorter in tests. */
  typing?: Partial<TypingTimes>
  roleAgents?: RoleAgentsOptions
  /**
   * How new chats, agents from the bar, talks and explainers name
   * themselves (#144, #532). Needs `roleAgents`, whose store keeps the
   * names. Without it, none names itself, and chats, talks and explainers
   * start with no brief.
   */
  chatNaming?: ChatNamingOptions
  /** The model a session is really running, by its full session id, from its status line (#39). */
  runningModel?(conversationId: string): { id: string; displayName: string } | null
  /** The effort a session is really running at, by its full session id, from its status line (#103). */
  runningEffort?(conversationId: string): string | null
  /** Whether a file is there: a repo's wiki index (#214). Tests fake it. */
  fileExists?(path: string): Promise<boolean>
  /** Where a team's files are, for Explain (#305). Needs `roleAgents`, whose store keeps explainers. */
  explain?: ExplainOptions
  /** Restarts a pair's agent on another model or effort, in the pair's own run (#39, #103). */
  restartPairAgentOnModel?(
    projectId: string,
    pairId: string,
    agentId: string,
    choice: ModelAndEffort
  ): Promise<ModelRestart>
}

/** What became of restarting a pair's agent on another model or effort. */
export type ModelRestart =
  | { result: 'restarted'; sessionId: string }
  | { result: 'not-idle' }
  | { result: 'refused'; reason: string }

export interface TypingTimes {
  /** Between the text and the carriage return that sends it. */
  gapMs: number
  /** How long a new attach terminal must be quiet before it is typed into. */
  settleMs: number
  /** The longest wait for a new attach terminal to draw. */
  readyMs: number
  /** How long a terminal opened only to type stays open after it. */
  lingerMs: number
}

const TYPING: TypingTimes = { gapMs: 250, settleMs: 400, readyMs: 5_000, lingerMs: 1_500 }

/** What became of a line to type: typed, or refused because the session was not idle or was gone. */
export type TypeResult = 'typed' | 'not-idle' | 'gone'

export class AgentService {
  private sessions: SessionInfo[] = []
  /** Whether the session list has loaded once. Until then a missing session is not known to be gone. */
  private sessionsLoaded = false
  private stopped = false
  private selected: string | null = null
  /** Session id to terminal id, for the selected project's running sessions. */
  private readonly attached = new Map<string, string>()
  /** Sessions whose attach terminal is being opened, so two syncs never open two. */
  private readonly attaching = new Set<string>()
  /** The interactive `claude` asking to trust a folder, with what waits for it. */
  private trust: OpenTrust | null = null
  /** Talks being started, by project and issue, so two clicks start one (#123). */
  private readonly talkStarts = new Map<string, Promise<ChatStart>>()
  /** Explainers being started or opened, by project and team, so two clicks start one (#305). */
  private readonly explainStarts = new Map<string, Promise<ChatStart>>()
  private readonly problems = new Map<string, string[]>()
  /**
   * The message shown in each project's agents pane. One from a failed listing
   * goes as soon as a listing works (#110); the others stay until you act.
   */
  private readonly errors = new Map<string, { text: string; listing: boolean }>()
  /** When a stopped session was resumed. It shows as stopped until Claude Code catches up. */
  private readonly resumedAt = new Map<string, number>()
  private readonly poller: SessionPoller
  /** Per project: a view to send again when a missing session's grace ends. */
  private readonly graceTimers = new Map<string, ReturnType<typeof setTimeout>>()
  /**
   * Changes of model or effort waiting for their agent to be idle, by session
   * id (#39, #103). Kept while the app runs.
   */
  private readonly modelChanges = new Map<string, { projectId: string; choice: ModelAndEffort }>()
  /** Sessions restarted on another model or effort: the new session's id to the ones it replaced. */
  private readonly replaced = new Map<string, string[]>()
  /** Model changes are applied one at a time. */
  private modelQueue: Promise<unknown> = Promise.resolve()

  constructor(private readonly options: AgentServiceOptions) {
    this.poller = new SessionPoller(options.runner, {
      onChange: (sessions) => {
        const before = this.sessionsLoaded ? this.sessions : null
        this.sessions = sessions
        this.sessionsLoaded = true
        this.noteStops(before, sessions)
        void this.sync()
        options.onSessions?.()
        // An agent that went idle may have a change of model or effort waiting.
        void this.applyModelChanges()
      },
      onListed: () => this.listed(),
      onError: (error) =>
        this.fail(this.selected, `Could not list sessions: ${errorMessage(error)}`, {
          listing: true
        })
    })
  }

  /** Starts watching sessions. */
  start(): void {
    this.poller.start()
  }

  /** The sessions as last listed, or null until the list has loaded once. */
  knownSessions(): SessionInfo[] | null {
    return this.sessionsLoaded ? this.sessions : null
  }

  /**
   * Types one line into a session and sends it, as a hand-off
   * (docs/wiki/typing-into-sessions.md). Only into a session that is idle
   * right now, by a fresh look at the session list: never into one that is
   * busy, and never into one that is waiting, where a carriage return would
   * answer its permission prompt. It uses the session's attach terminal when
   * it has one, and otherwise opens one for the moment.
   */
  async typeWhenIdle(sessionId: string, line: string, cwd: string): Promise<TypeResult> {
    if (!/^[\x20-\x7e]+$/.test(line)) throw new Error('A hand-off is one line of plain text.')
    const times = { ...TYPING, ...this.options.typing }
    const idle = async (): Promise<TypeResult | null> => {
      const session = (await this.options.runner.list()).find(
        (candidate) => candidate.id === sessionId
      )
      if (!session || session.status === null) return 'gone'
      return session.status === 'idle' ? null : 'not-idle'
    }
    if (this.stopped) return 'not-idle'
    const before = await idle()
    if (before) return before

    let terminalId = this.attached.get(sessionId)
    const temporary = terminalId === undefined
    if (terminalId === undefined) {
      const command = this.options.runner.attachCommand(sessionId)
      terminalId = await this.options.terminals.open({
        command: command.command,
        args: command.args,
        env: command.env,
        cwd,
        cols: 120,
        rows: 30
      })
      await this.drawn(terminalId, times)
    }
    try {
      // Look again right before typing: the session may have moved on meanwhile.
      const now = await idle()
      if (now) return now
      this.options.terminals.write(terminalId, line)
      await delay(times.gapMs)
      this.options.terminals.write(terminalId, '\r')
      return 'typed'
    } finally {
      if (temporary) {
        await delay(times.lingerMs)
        this.closeTerminal(terminalId)
      }
    }
  }

  /** Waits until a new terminal has drawn something and then been quiet for a moment. */
  private drawn(terminalId: string, times: TypingTimes): Promise<void> {
    return new Promise((done) => {
      let quiet: ReturnType<typeof setTimeout> | undefined
      const finish = (): void => {
        clearTimeout(quiet)
        clearTimeout(limit)
        stop()
        done()
      }
      const limit = setTimeout(finish, times.readyMs)
      const stop = this.options.terminals.watch(terminalId, () => {
        clearTimeout(quiet)
        quiet = setTimeout(finish, times.settleMs)
      })
    })
  }

  /** Lists the sessions now, for example right after a pair started or stopped. */
  async refresh(): Promise<void> {
    if (this.stopped) return
    await this.poller.poll()
    await this.sync()
  }

  /** Stops watching sessions, when the app quits. Nothing is listed, attached or typed after this. */
  stop(): void {
    this.stopped = true
    this.poller.stop()
    for (const timer of this.graceTimers.values()) clearTimeout(timer)
    this.graceTimers.clear()
  }

  /** The project whose tab is selected. Its running sessions get terminals; others do not. */
  async selectProject(projectId: string | null): Promise<void> {
    if (projectId === this.selected) return
    this.selected = projectId
    await this.sync()
    if (projectId && !this.problems.has(projectId)) {
      this.problems.set(projectId, await this.options.checkEnvironment())
      this.emit(projectId)
    }
  }

  view(projectId: string): AgentsView {
    const store = this.options.roleAgents?.store
    const severalRepos = (this.options.project(projectId)?.repos?.length ?? 0) > 1
    const library = this.options.roleAgents?.roles(projectId).roles ?? []
    /** A role as loaded, for its emblem (#200, #534); undefined for one that is not loaded. */
    const loaded = (name: string) => library.find((role) => role.name === name)
    /** The name a session gave itself (#532), else the one the app gives it. */
    const named = (session: SessionInfo, what: string) => ({
      label: store?.ownName(projectId, session.id) ?? what,
      what
    })
    // Sorted by session, never by the name you gave a chat, so a renamed chat keeps its place.
    const listed: {
      session: SessionInfo
      label: string
      what: string
      asked: ModelAndEffort
      canRename: boolean
      emblem: AgentEmblem
      talkAbout?: IssueKey
    }[] = [
      ...this.chats(projectId).map((session) => ({
        session,
        // The name you gave it (#115), else the name it gave itself (#144),
        // else the number in its session's name.
        label:
          store?.chatName(projectId, session.id) ??
          store?.ownName(projectId, session.id) ??
          `Chat ${chatNumber(projectId, session.name) ?? 0}`,
        // Every chat is a Generalist, also one started before the agent bar (#174).
        what: GENERALIST,
        asked: store?.chatChoice(projectId, session.id) ?? { model: null, effort: null },
        canRename: true,
        emblem: agentTypeEmblem('general')
      })),
      ...this.roleAgentSessions(projectId).map(({ record, session }) => ({
        session,
        // Its role's title and number say what it is (#174, #532).
        ...named(session, record.n > 1 ? `${record.title} ${record.n}` : record.title),
        asked: { model: record.model, effort: record.effort },
        canRename: false,
        // A role whose file is gone was one of yours: built-in roles do not go (decision 43).
        emblem: roleEmblem({
          name: record.role,
          title: record.title,
          builtIn: loaded(record.role)?.source === 'built-in',
          drawing: ownDrawing(loaded(record.role))
        })
      })),
      ...this.talkSessions(projectId).map(({ record, session }) => ({
        session,
        // The issue it is about says what it is (#532).
        ...named(session, talkLabel(record.issueKey, severalRepos)),
        asked: { model: record.model, effort: record.effort },
        canRename: false,
        // A talk is a chat about an issue, so a Generalist too (#174).
        emblem: agentTypeEmblem('general'),
        talkAbout: record.issueKey
      })),
      ...this.explainerSessions(projectId).map(({ record, session }) => ({
        session,
        ...named(session, explainLabel(record.issueKey, severalRepos)),
        asked: { model: record.model, effort: record.effort },
        canRename: false,
        // An explainer is a chat about a team, so a Generalist too (#305).
        emblem: agentTypeEmblem('general')
      }))
    ].sort((a, b) => a.session.name.localeCompare(b.session.name, undefined, { numeric: true }))
    const agents: AgentView[] = []
    const stoppedAgents: AgentView[] = []
    const stops = store?.stopTimes(projectId)
    const done: DoneCandidate[] = []
    for (const { session, label, what, asked, canRename, emblem, talkAbout } of listed) {
      const restarting = this.restarting(session.id)
      const group = agentGroup(session, { restarting })
      const stopped = session.status === null
      const list = group === 'top' ? agents : stoppedAgents
      if (group === 'done') {
        done.push({
          entry: { kind: 'agent', sessionId: session.id },
          finishedAt: stops?.get(session.id) ?? null,
          startedAt: session.startedAt,
          name: session.name
        })
      }
      list.push({
        sessionId: session.id,
        name: session.name,
        label,
        canRename,
        // Restarted, but Claude Code does not list it as running yet.
        badge: stopped && restarting ? 'starting' : badgeFor(session),
        terminalId: this.attached.get(session.id) ?? null,
        stopped: stopped && !restarting,
        // Only an agent of a running team is restarted from its row (docs/wiki/stuck.md).
        canRestart: false,
        what,
        emblem,
        ...this.modelView(session, asked),
        canChangeModel: true,
        ...(talkAbout ? { talkAbout } : {}),
        // Claude Code could not start it, and attaching does not bring it back (#574).
        ...(stopped && session.state === 'failed' ? { failed: { reason: session.failure } } : {})
      })
    }
    const trust = trustView(this.trust, projectId)
    const pairs = this.pairs(projectId).map((source) => {
      const pair = this.teamView(projectId, source)
      if (pair.status === 'done') {
        done.push({
          entry: { kind: 'pair', pairId: pair.pairId },
          finishedAt: source.endedAt ?? null,
          startedAt: source.createdAt,
          name: pair.agents[0]?.name ?? pair.pairId
        })
      }
      return pair
    })
    return {
      projectId,
      agents,
      stoppedAgents,
      pairs,
      mainFailures: mainFailures(pairs),
      done: doneOrder(done),
      queued: this.options.queuedPairs?.(projectId) ?? [],
      trust,
      problems: this.problems.get(projectId) ?? null,
      error: this.errors.get(projectId)?.text ?? null
    }
  }

  /**
   * Starts an agent of a role from the agent bar (#201, decision 42): any role
   * the project has on, built-in or yours, with no issue, in a session named
   * `hecaton-<project>-<role>-<n>` in the base folder that waits for you, like
   * a chat. A role with a step gets the brief the app builds, a role with none
   * its own, filled in with the project's name, base folder and repos. A role
   * that is off or not in the library is refused, with the reason. A folder
   * not trusted yet is asked about, as for a chat (docs/wiki/sessions.md).
   */
  async newRoleAgent(
    projectId: string,
    roleName: string,
    {
      promptForTrust = true,
      model: chosen = null,
      effort: chosenEffort = null
    }: { promptForTrust?: boolean } & Partial<ModelAndEffort> = {}
  ): Promise<ChatStart> {
    const project = this.requireProject(projectId)
    const library = this.options.roleAgents
    const role = library?.roles(projectId).roles.find((candidate) => candidate.name === roleName)
    const refusal = barStartRefusal(role, roleName, project.settings?.rolesOn ?? {})
    if (!library || !role || refusal) {
      throw new RoleRefusedError(refusal ?? `There is no role "${roleName}" in the library.`)
    }
    const choice = { model: chosen, effort: chosenEffort }
    return this.startInBaseFolder(
      projectId,
      {
        what: `${role.title} agent`,
        view: { talk: null, role: { name: roleName, title: role.title } },
        askAgain: `Choose ${role.title} in the agent bar`,
        retry: () => this.newRoleAgent(projectId, roleName, { promptForTrust: false, ...choice })
      },
      promptForTrust,
      async () => {
        const known = await library.store.load(projectId)
        // Never a number an agent of the role still has, listed or recorded.
        const n =
          Math.max(
            0,
            ...known.filter((agent) => agent.role === roleName).map((agent) => agent.n),
            ...this.sessions.flatMap((session) => {
              const number = roleAgentNumber(projectId, roleName, session.name)
              return number === null ? [] : [number]
            })
          ) + 1
        const name = `hecaton-${projectId}-${roleName}-${n}`
        const repos = (project.repos ?? []).map(
          (repo) => `${repo.owner}/${repo.name} at ${repo.path}`
        )
        // With no issue, each repo's wiki is looked for in the repo's own folder (#214).
        const wiki = await findWikiIndexes(
          wikiIndexPaths({
            repos: project.repos ?? [],
            wikiFolder: wikiFolderOf(project.settings)
          }),
          this.options.fileExists ?? fileExists
        )
        // It names itself from what it is about, like a chat (#532).
        const key = this.newKey()
        const naming = await this.naming(key)
        const brief = barBrief(
          role,
          {
            project: project.name ?? projectId,
            baseFolder: project.baseFolder,
            repos: repos.length > 0 ? repos.join('; ') : 'none'
          },
          // Its own skills, then the project's more skills for it (#196).
          {
            files: barFiles(role),
            skills: chooseSkills(role, project.settings),
            wiki,
            ...(naming ? { naming: naming.command } : {})
          }
        )
        const briefFile = library.briefFile(projectId, name)
        await writeBrief(briefFile, brief)
        // This agent's choice, then the project's setting for the role, then the role file (#39, #103).
        const model = chooseModel({
          agent: chosen,
          project: roleSetting(project.settings?.roleModels, roleName),
          roleFile: role.model
        })
        const effort = chooseEffort({
          agent: chosenEffort,
          project: roleSetting(project.settings?.roleEfforts, roleName),
          roleFile: role.effort
        })
        // A project role's own skills, from its repo (#538).
        const repoSkillsDir = await writeRepoSkillsPlugin(
          briefFile,
          roleSkillsRepo(role, project),
          this.options.fileExists ?? fileExists
        )
        const sessionId = await this.options.runner.start({
          name,
          cwd: project.baseFolder,
          ...roleStartOptions({
            briefFile,
            skillsDir: library.skillsDir,
            repoSkillsDir,
            model,
            effort
          }),
          ...(naming ? { allowedTools: naming.allowedTools } : {})
        })
        await library.store.add(projectId, {
          sessionId,
          name,
          role: roleName,
          title: role.title,
          n,
          startedAt: this.now(),
          model,
          effort,
          ...(naming ? { key } : {})
        })
        return sessionId
      }
    )
  }

  /**
   * Starts a plain session in the project's base folder, with a brief that
   * lets it name itself from what it is about (#144). If Claude Code does
   * not trust the folder yet, opens an interactive `claude` there instead
   * (docs/wiki/sessions.md). While that terminal is open, calling this again tries
   * the start once more and closes the terminal when it works. When the
   * terminal ends, the start is tried once; if the folder is still not
   * trusted, the app says so and opens no new prompt.
   */
  async newChat(
    projectId: string,
    {
      promptForTrust = true,
      model = null,
      effort = null
    }: { promptForTrust?: boolean } & Partial<ModelAndEffort> = {}
  ): Promise<ChatStart> {
    const project = this.requireProject(projectId)
    const numbers = this.sessions
      .map((session) => chatNumber(projectId, session.name))
      .filter((number) => number !== null)
    const name = `hecaton-${projectId}-chat-${Math.max(0, ...numbers) + 1}`
    return this.startInBaseFolder(
      projectId,
      {
        what: 'chat',
        view: { talk: null, role: null },
        askAgain: 'Choose Generalist in the agent bar',
        retry: () => this.newChat(projectId, { promptForTrust: false, model, effort })
      },
      promptForTrust,
      async () => {
        const key = this.newKey()
        const brief = await this.writeNamingBrief(projectId, name, key, chatBrief)
        const sessionId = await this.options.runner.start({
          name,
          cwd: project.baseFolder,
          ...(brief ?? {}),
          ...(model ? { model } : {}),
          ...(effort ? { effort } : {})
        })
        if (brief) await this.options.roleAgents?.store.setChatKey(projectId, sessionId, key)
        if (model || effort) {
          await this.options.roleAgents?.store.setChatChoice(projectId, sessionId, {
            model,
            effort
          })
        }
        return sessionId
      }
    )
  }

  /** A new key for the file a session names itself in (#144, #532). */
  private newKey(): string {
    return (this.options.chatNaming?.newKey ?? newToken)()
  }

  /**
   * How a session names itself (#144, #532): the chat-name command line for
   * its own name file, with this key, whose folder it makes, since the command
   * never does, and the tools it runs with no permission prompt, so naming
   * never stops on one (see docs/wiki/claude-code-permissions.md). Null when
   * sessions do not name themselves, or for one started before, with no key.
   */
  private async naming(
    key: string | null
  ): Promise<{ command: string; allowedTools: string[] } | null> {
    const naming = this.options.chatNaming
    if (!naming || !this.options.roleAgents || key === null) return null
    const file = naming.file(key)
    await ensurePrivateDir(dirname(file))
    return { command: naming.commandLine(file), allowedTools: [naming.allowRule] }
  }

  /**
   * Writes the brief of a chat, a talk or an explainer (#144, #532), which is
   * only how it names itself: `brief` builds it from the command line. Returns
   * what to start the session with, or null when it does not name itself.
   */
  private async writeNamingBrief(
    projectId: string,
    sessionName: string,
    key: string | null,
    brief: (command: string) => string
  ): Promise<{ briefFile: string; allowedTools: string[] } | null> {
    const naming = await this.naming(key)
    const library = this.options.roleAgents
    if (!naming || !library) return null
    const briefFile = library.briefFile(projectId, sessionName)
    await writeBrief(briefFile, brief(naming.command))
    return { briefFile, allowedTools: naming.allowedTools }
  }

  /**
   * Talk about it (#123): starts a chat about one issue, with a first prompt
   * that points it at the issue by its key, or finds the talk the issue has.
   * One talk per issue: while its session is listed, stopped or not, this
   * returns that session and starts nothing. A talk removed outside the app is
   * forgotten and a new one starts. It runs on your Claude Code default model
   * and effort, in the project's base folder, and a folder not trusted yet is
   * asked about as for a chat. Its record in `agents/<project>.json` is what
   * makes it a talk (docs/wiki/chats-and-talks.md).
   */
  async talk(
    projectId: string,
    key: IssueKey,
    { promptForTrust = true }: { promptForTrust?: boolean } = {}
  ): Promise<ChatStart> {
    const project = this.requireProject(projectId)
    const parsed = parseIssueKey(key)
    const repo = parsed
      ? (project.repos ?? []).find(
          (candidate) =>
            candidate.owner.toLowerCase() === parsed.owner.toLowerCase() &&
            candidate.name.toLowerCase() === parsed.repo.toLowerCase()
        )
      : undefined
    if (!parsed || !repo) throw new UnknownAgentError(`No issue ${key} in project ${projectId}`)
    const issue = issueKey(repo.owner, repo.name, parsed.number)
    const id = `${projectId} ${issue}`
    // A second click while the first one starts gets the same talk.
    const running = this.talkStarts.get(id)
    if (running) return running
    const part = repoPart(
      projectId,
      repo.name,
      (project.repos ?? []).map((candidate) => candidate.name)
    )
    const work = this.startTalk(projectId, project, part, parsed.number, issue, promptForTrust)
    this.talkStarts.set(id, work)
    try {
      return await work
    } finally {
      this.talkStarts.delete(id)
    }
  }

  private async startTalk(
    projectId: string,
    project: AgentProject,
    part: string | null,
    issueNumber: number,
    issue: IssueKey,
    promptForTrust: boolean
  ): Promise<ChatStart> {
    const store = this.options.roleAgents?.store
    if (!store) throw new Error('Talks are not available.')
    await store.load(projectId)
    const known = store.talks(projectId).find((talk) => talk.issueKey === issue)
    if (known) {
      // A fresh look: the last poll may not have the talk's session yet.
      let sessions: SessionInfo[]
      try {
        sessions = await this.options.runner.list()
      } catch (error) {
        this.fail(projectId, `The talk could not start: ${errorMessage(error)}`)
        throw error
      }
      // Only a session whose name is a talk's is one (docs/wiki/session-names.md).
      const session = sessions.find((candidate) => candidate.id === known.sessionId)
      if (session && isTalkSessionName(projectId, session.name)) {
        // Opened: an earlier failure no longer stands, as after a start.
        if (this.errors.delete(projectId)) this.emit(projectId)
        return { sessionId: known.sessionId, trustTerminalId: null }
      }
      // Removed outside the app, or not a talk: the record alone is
      // forgotten, never a chat's or a role agent's, and a new talk starts.
      await store.forgetTalk(projectId, issue)
    }
    const name = talkSessionName(projectId, part, issueNumber)
    return this.startInBaseFolder(
      projectId,
      {
        what: 'talk',
        view: { talk: issue, role: null },
        askAgain: 'Choose Talk about it on the issue',
        retry: () => this.talk(projectId, issue, { promptForTrust: false })
      },
      promptForTrust,
      async () => {
        // It names itself from what it is about, like a chat (#532).
        const key = this.newKey()
        const brief = await this.writeNamingBrief(projectId, name, key, namingPart)
        const sessionId = await this.options.runner.start({
          name,
          cwd: project.baseFolder,
          kickoff: talkPrompt(issue),
          ...(brief ?? {})
        })
        await store.addTalk(projectId, {
          sessionId,
          name,
          issueKey: issue,
          startedAt: this.now(),
          model: null,
          effort: null,
          ...(brief ? { key } : {})
        })
        return sessionId
      }
    )
  }

  /**
   * Explain (#305): starts an explainer for a running team, a chat that reads
   * the team and explains where it stands, or opens the one the team has.
   * One per team: while its session is listed, stopped or not, this returns
   * that session and starts nothing (`explainAction`). Either way the app
   * first writes each agent's recent terminal output to the team's output
   * folder, which the explainer reads. It runs on your Claude Code default
   * model and effort, in the project's base folder, may read the team's
   * folder with no permission prompt, and a folder not trusted yet is asked
   * about as for a chat. A team that is not running is refused. Its record
   * in `agents/<project>.json` is what makes it an explainer
   * (docs/wiki/chats-and-talks.md).
   */
  async explain(
    projectId: string,
    pairId: string,
    { promptForTrust = true }: { promptForTrust?: boolean } = {}
  ): Promise<ChatStart> {
    this.requireProject(projectId)
    const id = `${projectId} ${pairId}`
    // A second click while the first one starts gets the same explainer.
    const running = this.explainStarts.get(id)
    if (running) return running
    const work = this.startExplainer(projectId, pairId, promptForTrust)
    this.explainStarts.set(id, work)
    try {
      return await work
    } finally {
      this.explainStarts.delete(id)
    }
  }

  private async startExplainer(
    projectId: string,
    pairId: string,
    promptForTrust: boolean
  ): Promise<ChatStart> {
    const project = this.requireProject(projectId)
    const team = this.pairs(projectId).find((pair) => pair.pairId === pairId) ?? null
    const parsed = team ? parseIssueKey(team.issueKey) : null
    if (!team || !parsed) throw new UnknownAgentError(`No team ${pairId} in project ${projectId}`)
    const store = this.options.roleAgents?.store
    const files = this.options.explain
    if (!store || !files) throw new Error('Explaining a team is not available.')
    await store.load(projectId)
    const known = store.explainers(projectId).find((explainer) => explainer.pairId === pairId)
    let action: ExplainAction
    try {
      // A fresh look: the last poll may not have the explainer's session yet.
      const sessions = known ? await this.options.runner.list() : this.sessions
      action = explainAction(projectId, { running: isActive(team) }, known ?? null, sessions)
      if (action.kind !== 'refuse') await this.writeOutput(projectId, team, files)
    } catch (error) {
      this.fail(projectId, `The explainer could not start: ${errorMessage(error)}`)
      throw error
    }
    // Not a running team: there is none to explain.
    if (action.kind === 'refuse') throw new UnknownAgentError(action.reason)
    if (action.kind === 'open') {
      // Opened: an earlier failure no longer stands, as after a start.
      if (this.errors.delete(projectId)) this.emit(projectId)
      return { sessionId: action.sessionId, trustTerminalId: null }
    }
    // Removed outside the app, or not an explainer: the record alone is forgotten.
    if (action.forget) await store.forgetExplainer(projectId, pairId)
    const issue = issueKey(parsed.owner, parsed.repo, parsed.number)
    const part = repoPart(
      projectId,
      parsed.repo,
      (project.repos ?? []).map((repo) => repo.name)
    )
    const name = explainSessionName(projectId, part, parsed.number)
    return this.startInBaseFolder(
      projectId,
      {
        what: 'explainer',
        view: { talk: null, role: null, explain: pairId },
        askAgain: 'Choose Explain on the team',
        retry: () => this.explain(projectId, pairId, { promptForTrust: false })
      },
      promptForTrust,
      async () => {
        // It names itself from what it is about, like a chat (#532).
        const key = this.newKey()
        const brief = await this.writeNamingBrief(projectId, name, key, namingPart)
        const sessionId = await this.options.runner.start({
          name,
          cwd: project.baseFolder,
          kickoff: explainPrompt(issue, {
            status: files.statusFile(projectId, pairId),
            output: files.outputDir(projectId, pairId)
          }),
          ...(brief ?? {}),
          // Its status, timeline and the agents' output, with no permission prompt.
          allowedTools: [
            folderReadRule(files.teamDir(projectId, pairId)),
            ...(brief?.allowedTools ?? [])
          ]
        })
        await store.addExplainer(projectId, {
          sessionId,
          name,
          pairId,
          issueKey: issue,
          startedAt: this.now(),
          model: null,
          effort: null,
          ...(brief ? { key } : {})
        })
        return sessionId
      }
    )
  }

  /**
   * Writes the recent terminal output of each of the team's agents that was
   * started, escape codes taken out, to `<agent-id>.txt` in the team's output
   * folder (#305), each file whole. One whose output cannot be read says why,
   * so the explainer knows.
   */
  private async writeOutput(
    projectId: string,
    team: PairAgentsSource,
    files: ExplainOptions
  ): Promise<void> {
    const dir = files.outputDir(projectId, team.pairId)
    // There even before an agent has started, so the explainer finds it.
    await ensurePrivateDir(dir)
    await Promise.all(
      team.agents.map(async ({ id, sessionId }) => {
        if (!sessionId) return
        const text = await this.options.runner.logs(sessionId).then(logsText, (error: unknown) => {
          return `The app could not read the output of ${id}: ${errorMessage(error)}\n`
        })
        await writePrivateFile(join(dir, outputFileName(id)), text)
      })
    )
  }

  /**
   * Starts a chat, a talk or an agent of a role from the agent bar in the
   * project's base folder, with the untrusted-folder case of
   * docs/wiki/sessions.md: an interactive `claude` asks to trust it, and the
   * start is tried again from there.
   */
  private async startInBaseFolder(
    projectId: string,
    waiting: TrustWaiting,
    promptForTrust: boolean,
    start: () => Promise<string>
  ): Promise<ChatStart> {
    const openTrust = this.openTrust(projectId)
    this.errors.delete(projectId)
    try {
      const sessionId = await start()
      this.trusted(openTrust)
      await this.poller.poll()
      return { sessionId, trustTerminalId: null }
    } catch (error) {
      if (error instanceof WorkspaceNotTrustedError) {
        const trustTerminalId = await this.askToTrust(
          projectId,
          error.folder,
          openTrust,
          waiting,
          promptForTrust
        )
        return { sessionId: null, trustTerminalId }
      }
      this.fail(projectId, `The ${waiting.what} could not start: ${errorMessage(error)}`)
      throw error
    }
  }

  /**
   * Starts a team's agent in the project's base folder, for Start, Clarify
   * and a start from the queue (#618), with a chat's untrusted-folder case
   * (docs/wiki/sessions.md): an interactive `claude` asks to trust the folder,
   * and `waiting` starts the issue again from there. The start still fails,
   * with what to do in the app as its message, since the team that could not
   * start stays failed and frees its place.
   */
  async startTeamAgent<T>(
    projectId: string,
    waiting: TrustWaiting,
    promptForTrust: boolean,
    start: () => Promise<T>
  ): Promise<T> {
    const openTrust = this.openTrust(projectId)
    this.errors.delete(projectId)
    try {
      const started = await start()
      this.trusted(openTrust)
      return started
    } catch (error) {
      if (!(error instanceof WorkspaceNotTrustedError)) throw error
      await this.askToTrust(projectId, error.folder, openTrust, waiting, promptForTrust)
      throw new Error(stillNotTrusted(error.folder, this.openTrust(projectId), waiting), {
        cause: error
      })
    }
  }

  /**
   * The trust box's button for a team's start (#618): starts what waits for
   * the project's folder to be trusted once more, as the end of the trust
   * terminal does, while that terminal is still open.
   */
  async startWaiting(projectId: string): Promise<ChatStart> {
    const open = this.openTrust(projectId)
    if (!open) {
      throw new UnknownAgentError(
        `Nothing in project ${projectId} waits for its folder to be trusted.`
      )
    }
    return open.waiting.retry()
  }

  /** The interactive `claude` asking to trust the project's folder, if one is open. */
  private openTrust(projectId: string): OpenTrust | null {
    return this.trust?.projectId === projectId ? this.trust : null
  }

  /** Trusted now: the interactive `claude` that asked, if any, is not needed any more. */
  private trusted(openTrust: OpenTrust | null): void {
    if (!openTrust) return
    this.trust = null
    this.closeTerminal(openTrust.terminalId)
    this.emit(openTrust.projectId)
  }

  /**
   * A start Claude Code refused, as it does not trust `folder`: with a trust
   * terminal open since before the start, or for a start tried again from
   * one, says so and opens none; else opens one there, with `waiting`.
   * Returns the trust terminal that is open, if any.
   */
  private async askToTrust(
    projectId: string,
    folder: string,
    openTrust: OpenTrust | null,
    waiting: TrustWaiting,
    promptForTrust: boolean
  ): Promise<string | null> {
    if (openTrust || !promptForTrust) {
      this.fail(projectId, stillNotTrusted(folder, openTrust, waiting))
      return openTrust?.terminalId ?? null
    }
    const terminalId = await this.options.terminals.open({
      command: 'claude',
      args: [],
      cwd: folder,
      env: sessionEnv(),
      cols: 80,
      rows: 24
    })
    this.trust = { projectId, folder, terminalId, waiting }
    this.emit(projectId)
    return terminalId
  }

  async stopSession(projectId: string, sessionId: string): Promise<void> {
    this.requireChat(projectId, sessionId)
    // Stopped again right after a restart: it goes under Done at once.
    this.resumedAt.delete(sessionId)
    await this.options.runner.stop(sessionId)
    await this.poller.poll()
  }

  async removeSession(projectId: string, sessionId: string): Promise<void> {
    this.requireChat(projectId, sessionId)
    await this.options.runner.remove(sessionId)
    const store = this.options.roleAgents?.store
    const key = store?.nameKey(projectId, sessionId) ?? null
    await store?.remove(projectId, sessionId)
    // The name it gave itself is forgotten with it (#144, #532). A file left
    // behind names nothing, since no record has its key any more.
    if (key && this.options.chatNaming) {
      await rm(this.options.chatNaming.file(key), { force: true }).catch(() => {})
    }
    await this.poller.poll()
  }

  /**
   * The names chats, agents from the bar, talks and explainers gave
   * themselves (#144, #532), by the key of each one's name file, as last
   * read. One whose name is new keeps it, and its project's agents are sent
   * again. An empty name is ignored, and a name you gave a chat is never
   * changed: it is kept apart, and wins. The agents of a team keep theirs in
   * the team's record (`PairService.namesRead`).
   */
  async namesRead(names: ReadonlyMap<string, string>): Promise<void> {
    const store = this.options.roleAgents?.store
    if (!store) return
    const changed = new Set<string>()
    for (const [key, name] of names) {
      const named = store.withKey(key)
      if (!named) continue
      const before = store.ownName(named.projectId, named.sessionId)
      const kept = await store.setOwnName(named.projectId, named.sessionId, name)
      if (kept !== before) changed.add(named.projectId)
    }
    for (const projectId of changed) this.emit(projectId)
  }

  /**
   * Gives a chat a name of your own (#115), or with an empty one takes it back
   * to the name it gave itself (#144), or "Chat N" if it has none. The name
   * stays in the app: it is never passed to `claude`, and the session keeps
   * its own name, by which the app finds the chat.
   */
  async renameChat(projectId: string, sessionId: string, name: string): Promise<void> {
    this.requireProject(projectId)
    const session = this.sessions.find((candidate) => candidate.id === sessionId)
    if (!session || !this.isChat(projectId, session)) {
      throw new UnknownAgentError(`No chat ${sessionId} in project ${projectId}`)
    }
    const store = this.options.roleAgents?.store
    if (!store) throw new Error('Renaming a chat is not available.')
    await store.setChatName(projectId, sessionId, name)
    this.emit(projectId)
  }

  /**
   * Attaches to a stopped chat, role agent or pair session, which resumes it
   * on the same conversation (see docs/wiki/claude-code-sessions.md). The
   * window calls it Restart.
   */
  async resumeSession(projectId: string, sessionId: string): Promise<void> {
    const session =
      this.pairSessions(projectId).find((candidate) => candidate.id === sessionId) ??
      this.requireChat(projectId, sessionId)
    this.resumedAt.set(sessionId, Date.now())
    // Running again: no longer done, so when it stopped is forgotten (#150).
    await this.options.roleAgents?.store.forgetStop(projectId, sessionId)
    await this.attach(session, this.requireProject(projectId))
    this.emit(projectId)
  }

  /**
   * Restarts an agent on another model or effort (#39, #103): stops its
   * session and starts it again on the same conversation with the new --model
   * and --effort. Typing /model into a session asks a question on screen first
   * (see docs/wiki/claude-code-models-and-effort.md), so the app restarts
   * instead. Only an agent that is idle or stopped is restarted, by a fresh
   * look at the session list, so no work is cut off and nothing that waits
   * for you is touched. Otherwise the change is pending and is applied when
   * the agent is next idle. Null is your Claude Code default.
   */
  async changeModel(
    projectId: string,
    sessionId: string,
    choice: ModelAndEffort
  ): Promise<{ status: 'restarted' | 'pending' }> {
    this.requireProject(projectId)
    const { model, effort } = choice
    if (model !== null && !MODEL_NAME.test(model)) throw new Error(`Not a model: ${model}`)
    if (effort !== null && !isEffort(effort)) throw new Error(`Not an effort level: ${effort}`)
    const known =
      this.chats(projectId).some((session) => session.id === sessionId) ||
      this.roleAgentSessions(projectId).some(({ session }) => session.id === sessionId) ||
      this.talkSessions(projectId).some(({ session }) => session.id === sessionId) ||
      this.explainerSessions(projectId).some(({ session }) => session.id === sessionId) ||
      this.pairAgentOf(projectId, sessionId) !== null
    if (!known) throw new UnknownAgentError(`No agent ${sessionId} in project ${projectId}`)
    return this.serially(async () => {
      this.modelChanges.set(sessionId, { projectId, choice: { model, effort } })
      try {
        return { status: await this.applyModelChange(sessionId, await this.options.runner.list()) }
      } finally {
        this.emit(projectId)
      }
    })
  }

  /** Applies the changes of model or effort whose agents are idle or stopped now. */
  private applyModelChanges(): Promise<void> {
    if (this.modelChanges.size === 0 || this.stopped) return Promise.resolve()
    return this.serially(async () => {
      if (this.modelChanges.size === 0 || this.stopped) return
      const sessions = await this.options.runner.list()
      for (const [sessionId, { projectId }] of [...this.modelChanges]) {
        // A failure is shown on the project; the next change is tried all the same.
        const status = await this.applyModelChange(sessionId, sessions).catch(() => null)
        if (status !== 'pending') this.emit(projectId)
      }
    })
  }

  private async applyModelChange(
    sessionId: string,
    sessions: SessionInfo[]
  ): Promise<'restarted' | 'pending'> {
    const change = this.modelChanges.get(sessionId)
    if (!change) return 'restarted'
    const { projectId, choice } = change
    const session = sessions.find((candidate) => candidate.id === sessionId)
    const what = describeChoice(choice)
    const when = whenToRestart(session)
    if (when === 'gone' || !session) {
      this.modelChanges.delete(sessionId)
      this.fail(projectId, `Could not restart on ${what}: its session is gone.`)
      throw new Error('Its session is gone.')
    }
    // Never while it works, and never while it waits for an answer.
    if (when === 'pending') return 'pending'
    this.modelChanges.delete(sessionId)
    try {
      const restarted = await this.restartOnModel(projectId, session, choice)
      if (restarted === null) {
        this.modelChanges.set(sessionId, change)
        return 'pending'
      }
      this.replaced.set(restarted, [sessionId, ...(this.replaced.get(sessionId) ?? [])])
      this.replaced.delete(sessionId)
      this.errors.delete(projectId)
      await this.poller.poll()
      return 'restarted'
    } catch (error) {
      this.fail(projectId, `Could not restart on ${what}: ${errorMessage(error)}`)
      throw error
    }
  }

  /** The new session's id, or null when a pair's agent turned out not to be idle. */
  private async restartOnModel(
    projectId: string,
    session: SessionInfo,
    choice: ModelAndEffort
  ): Promise<string | null> {
    const pairAgent = this.pairAgentOf(projectId, session.id)
    if (pairAgent) {
      const restart = this.options.restartPairAgentOnModel
      if (!restart) throw new Error("Changing the model of a team's agent is not available.")
      const result = await restart(projectId, pairAgent.pairId, pairAgent.agentId, choice)
      if (result.result === 'not-idle') return null
      if (result.result === 'refused') throw new Error(result.reason)
      return result.sessionId
    }
    const project = this.requireProject(projectId)
    if (!session.sessionId) throw new Error('Claude Code did not say which conversation it holds.')
    // Asked before anything is stopped: one that cannot tell is left as it is.
    // A chat with no message yet has no conversation, and starts without one (#573).
    const resume = await this.options.runner.conversationToResume(session)
    const library = this.options.roleAgents
    const record = library?.store.list(projectId).find((agent) => agent.sessionId === session.id)
    const talk = this.talkSessions(projectId).some(
      (candidate) => candidate.session.id === session.id
    )
    const explainer = this.explainerSessions(projectId).find(
      (candidate) => candidate.session.id === session.id
    )?.record
    // A brief is not part of the conversation, so it is given again, with the
    // same key, which lets it go on naming itself (#144, #532). One started
    // before that has no key and gets no naming part.
    const key = library?.store.nameKey(projectId, session.id) ?? null
    let brief: Pick<
      StartOptions,
      'briefFile' | 'skillsDir' | 'repoSkillsDir' | 'allowedTools'
    > | null = null
    if (record && library) {
      const briefFile = library.briefFile(projectId, session.name)
      await access(briefFile)
      // Its naming part is in the brief written at its start.
      const naming = await this.naming(key)
      // With the app's skills, and a project role's own from its repo
      // (#538), again: --resume does not keep them (see
      // docs/wiki/claude-code-plugins.md).
      const role = library.roles(projectId).roles.find((known) => known.name === record.role)
      const repoSkillsDir = await writeRepoSkillsPlugin(
        briefFile,
        roleSkillsRepo(role, project),
        this.options.fileExists ?? fileExists
      )
      brief = {
        ...roleStartOptions({ briefFile, skillsDir: library.skillsDir, repoSkillsDir }),
        ...(naming ? { allowedTools: naming.allowedTools } : {})
      }
    } else if (talk) {
      brief = await this.writeNamingBrief(projectId, session.name, key, namingPart)
    } else if (explainer && this.options.explain) {
      const named = await this.writeNamingBrief(projectId, session.name, key, namingPart)
      // Its Read rule again (#305): --resume keeps the conversation, not the rules.
      brief = {
        ...(named ?? {}),
        allowedTools: [
          folderReadRule(this.options.explain.teamDir(projectId, explainer.pairId)),
          ...(named?.allowedTools ?? [])
        ]
      }
    } else if (!explainer) {
      brief = await this.writeNamingBrief(projectId, session.name, key, chatBrief)
    }
    if (session.status !== null) await this.options.runner.stop(session.id)
    const restarted = await this.options.runner.start({
      name: session.name,
      cwd: project.baseFolder,
      ...(resume ? { resume } : {}),
      ...(brief ?? {}),
      ...(choice.model ? { model: choice.model } : {}),
      // Without --effort a restarted session runs at your default, not at its old effort
      // (see docs/wiki/claude-code-models-and-effort.md).
      ...(choice.effort ? { effort: choice.effort } : {})
    })
    if (record) {
      await library?.store.replace(projectId, session.id, restarted, choice)
    } else if (talk) {
      // Still the issue's talk, on the same conversation (#123).
      await library?.store.replaceTalk(projectId, session.id, restarted, choice)
    } else if (explainer) {
      // Still the team's explainer, on the same conversation (#305).
      await library?.store.replaceExplainer(projectId, session.id, restarted, choice)
    } else {
      // A chat keeps the name you gave it (#115), and the one it gave itself (#144).
      await library?.store.replaceChat(projectId, session.id, restarted, choice)
    }
    // The old session would list under the same name. Its conversation is kept by Claude Code.
    await this.options.runner.remove(session.id).catch(() => {})
    return restarted
  }

  private serially<T>(work: () => Promise<T>): Promise<T> {
    const next = this.modelQueue.then(work, work)
    this.modelQueue = next.catch(() => {})
    return next
  }

  /**
   * What an agent shows about its model and effort: asked for, really
   * running, and any change waiting.
   */
  private modelView(
    session: Pick<SessionInfo, 'id' | 'sessionId'>,
    asked: ModelAndEffort
  ): Pick<AgentView, 'modelLine' | 'asked' | 'pendingChange' | 'replaces'> {
    const conversation = session.sessionId
    const running = conversation
      ? {
          model: this.options.runningModel?.(conversation) ?? null,
          effort: this.options.runningEffort?.(conversation) ?? null
        }
      : null
    const change = this.modelChanges.get(session.id)
    const replaces = this.replaced.get(session.id)
    return {
      modelLine: modelLine(asked, running),
      asked,
      pendingChange: change ? change.choice : null,
      ...(replaces ? { replaces } : {})
    }
  }

  private pairAgentOf(
    projectId: string,
    sessionId: string
  ): { pairId: string; agentId: string } | null {
    for (const pair of this.pairs(projectId)) {
      const agent = pair.agents.find((candidate) => candidate.sessionId === sessionId)
      if (agent) return { pairId: pair.pairId, agentId: agent.id }
    }
    return null
  }

  /** Called for every terminal that ends. */
  terminalExited(terminalId: string): void {
    for (const [sessionId, attachedTerminal] of this.attached) {
      if (attachedTerminal === terminalId) this.attached.delete(sessionId)
    }
    if (this.trust?.terminalId === terminalId) {
      const { projectId, waiting } = this.trust
      this.trust = null
      this.emit(projectId)
      // The prompt was answered or closed. Try the chat, talk, role agent or
      // team once; if the folder is still not trusted (No is the default
      // answer), say so and stop there.
      // A failed start says so itself. A role switched off meanwhile is refused
      // before it starts (#201), so its reason is said here.
      void waiting.retry().catch((error: unknown) => {
        if (error instanceof RoleRefusedError) this.fail(projectId, error.message)
      })
      return
    }
    if (this.selected) this.emit(this.selected)
  }

  /**
   * Keeps when each project's chats, talks and role agents stopped, from a
   * new listing and the one before it (#150), in `agents/<project>.json`.
   * For a project whose record is read, the times are known before the view
   * is sent; another's is read first.
   */
  private noteStops(before: SessionInfo[] | null, sessions: SessionInfo[]): void {
    const store = this.options.roleAgents?.store
    if (!store) return
    const at = this.now()
    for (const projectId of this.options.projectIds?.() ?? []) {
      const note = (): boolean => {
        const known = store.stopTimes(projectId)
        const times = stopTimes(known, before, this.ownSessions(projectId, sessions), at)
        if (sameStopTimes(known, times)) return false
        store.setStopTimes(projectId, times).catch((error: unknown) => {
          console.warn(`Could not keep when agents stopped: ${errorMessage(error)}`)
        })
        return true
      }
      if (store.isLoaded(projectId)) note()
      else
        void store.load(projectId).then(
          () => {
            if (note()) this.emit(projectId)
          },
          () => {}
        )
    }
  }

  // The running sessions of the selected project's chats, talks, agents from the
  // agent bar and teams get a terminal; everything else lets go of its own.
  private async sync(): Promise<void> {
    const project = this.selected ? this.options.project(this.selected) : null
    const keep = new Set<string>()
    if (project) {
      for (const session of [...this.ownSessions(project.id), ...this.pairSessions(project.id)]) {
        if (session.status === null) continue
        keep.add(session.id)
        if (!this.attached.has(session.id)) await this.attach(session, project).catch(() => {})
      }
    }
    for (const [sessionId, terminalId] of this.attached) {
      if (keep.has(sessionId)) continue
      // A session just resumed still shows as stopped for a moment. Anything
      // else that stopped, vanished or belongs to another project is let go.
      const resumed = this.resumedAt.get(sessionId)
      const stillResuming =
        resumed !== undefined && Date.now() - resumed < RESUME_GRACE_MS && project !== null
      if (stillResuming && this.ownSessions(project.id).some((session) => session.id === sessionId))
        continue
      this.resumedAt.delete(sessionId)
      this.attached.delete(sessionId)
      this.closeTerminal(terminalId)
    }
    if (this.selected) this.emit(this.selected)
  }

  /**
   * Whether a session was just restarted and its terminal attached. It shows
   * as stopped for a moment, until Claude Code lists it as running again.
   */
  private restarting(sessionId: string): boolean {
    const resumed = this.resumedAt.get(sessionId)
    return (
      resumed !== undefined &&
      Date.now() - resumed < RESUME_GRACE_MS &&
      this.attached.has(sessionId)
    )
  }

  private async attach(session: SessionInfo, project: AgentProject): Promise<void> {
    if (this.stopped || this.attached.has(session.id) || this.attaching.has(session.id)) return
    this.attaching.add(session.id)
    try {
      const command = this.options.runner.attachCommand(session.id)
      const terminalId = await this.options.terminals.open({
        command: command.command,
        args: command.args,
        env: command.env,
        cwd: project.baseFolder,
        cols: 80,
        rows: 24
      })
      this.attached.set(session.id, terminalId)
    } finally {
      this.attaching.delete(session.id)
    }
  }

  private closeTerminal(terminalId: string): void {
    try {
      this.options.terminals.close(terminalId)
    } catch {
      // Already gone.
    }
  }

  private pairView(
    pair: PairAgentsSource,
    roleOf: (role: string) => LoadedRole | undefined
  ): PairAgentsView {
    const sessionOf = (sessionId: string | null) =>
      sessionId ? this.sessions.find((candidate) => candidate.id === sessionId) : undefined
    const description = describePair({
      agents: pair.agents.map((agent) => {
        const session = sessionOf(agent.sessionId)
        return {
          id: agent.id,
          role: agent.role,
          step: agent.step,
          startedAt: agent.startedAt ?? pair.createdAt,
          session: agent.sessionId
            ? session
              ? { status: session.status, waitingFor: session.waitingFor }
              : this.sessionsLoaded
                ? ('unlisted' as const)
                : ('unknown' as const)
            : null
        }
      }),
      events: pair.events,
      maxRounds: pair.maxRounds,
      beforeStepOn: pair.beforeStepOn,
      ...(pair.questionWaitMs !== undefined ? { questionWaitMs: pair.questionWaitMs } : {}),
      now: this.now(),
      // Once approved, the badges say where it stands on its way to a merge (#89).
      merge:
        pair.status === 'running' || pair.status === 'merged'
          ? {
              gates: pair.merge?.gates ?? null,
              // The app never merges a team you approve by itself (#197).
              autoMerge: pair.autoMerge && pair.approver !== 'you',
              held: pair.attention !== null,
              merging: pair.merge?.merging === true,
              merged: pair.status === 'merged',
              // The merge waits for the after step (#217).
              hold: pair.merge?.hold ?? null
            }
          : null
    })
    return {
      pairId: pair.pairId,
      issueKey: pair.issueKey,
      clarify: pair.clarify,
      repo: pair.repo,
      issueNumber: pair.issueNumber,
      title: pair.title,
      branch: pair.branch,
      status: pair.status,
      description,
      attention: pair.attention,
      merge: runningMerge(pair),
      autoMerge: pair.autoMerge,
      approver: pair.approver,
      // Explain is on every running team (#305), and on no merged, done or stopped one.
      canExplain: isActive(pair),
      agents: inPathOrder(pair.agents).flatMap((agent) => {
        if (!agent.sessionId) return []
        const session = sessionOf(agent.sessionId)
        const described = description.agents.find((candidate) => candidate.id === agent.id)
        // Its role's title says what it is (#174), such as a project role the
        // lead picked for a step (#222), and the name it gave itself wins (#532).
        // A role no longer loaded keeps its name.
        const role = roleOf(agent.role)
        const what = role?.title ?? capitalized(agent.role)
        const badge = described?.label ?? 'starting'
        const stopped = session?.status === null
        return [
          {
            sessionId: agent.sessionId,
            agentId: agent.id,
            step: agent.step,
            name: session?.name ?? agent.id,
            label: agent.ownName ?? what,
            what,
            canRename: false,
            badge,
            // The path's roles are built-in, also one no longer loaded; a project
            // role the lead picked for a step (#222) has the emblem of a role of
            // its own, with its own drawing (#534).
            emblem: roleEmblem({
              name: agent.role,
              title: what,
              builtIn: (role?.source ?? 'built-in') === 'built-in',
              drawing: ownDrawing(role)
            }),
            terminalId: this.attached.get(agent.sessionId) ?? null,
            stopped,
            // What `restartAgent` offers: a stopped or gone session of a running team.
            canRestart: pair.status === 'running' && (stopped || badge === 'session gone'),
            ...this.modelView(session ?? { id: agent.sessionId, sessionId: '' }, {
              model: agent.model,
              effort: agent.effort
            }),
            canChangeModel: pair.status === 'running' && session !== undefined
          }
        ]
      })
    }
  }

  /**
   * A team as the agents pane shows it, from its source: also one that has
   * ended and is no longer listed. Its status file holds this (#210).
   */
  teamView(projectId: string, source: PairAgentsSource): PairAgentsView {
    const library = this.options.roleAgents?.roles(projectId).roles ?? []
    return this.pairView(source, (role) => library.find((candidate) => candidate.name === role))
  }

  /** Sends the project's agents again, for example when a pair's event log grew. */
  notify(projectId: string): void {
    this.emit(projectId)
  }

  private pairs(projectId: string): PairAgentsSource[] {
    return this.options.pairAgents?.(projectId) ?? []
  }

  // The sessions of the project's active, merged and done pairs, as recorded by the pairs.
  private pairSessions(projectId: string): SessionInfo[] {
    const ids = new Set(
      this.pairs(projectId).flatMap((pair) =>
        pair.agents.flatMap((agent) => (agent.sessionId ? [agent.sessionId] : []))
      )
    )
    return this.sessions.filter((session) => ids.has(session.id))
  }

  private chats(projectId: string, sessions = this.sessions): SessionInfo[] {
    return sessions.filter((session) => this.isChat(projectId, session))
  }

  /** The listed sessions of agents started from the agent bar, by the record. */
  private roleAgentSessions(projectId: string, sessions = this.sessions) {
    return (this.options.roleAgents?.store.list(projectId) ?? []).flatMap((record) => {
      const session = sessions.find((candidate) => candidate.id === record.sessionId)
      return session ? [{ record, session }] : []
    })
  }

  /**
   * The listed sessions of talks (#123), by the record. A session the record
   * names is a talk only if its name is a talk's, so a chat is never one.
   */
  private talkSessions(projectId: string, sessions = this.sessions) {
    return (this.options.roleAgents?.store.talks(projectId) ?? []).flatMap((record) => {
      const session = sessions.find((candidate) => candidate.id === record.sessionId)
      return session && isTalkSessionName(projectId, session.name) ? [{ record, session }] : []
    })
  }

  /**
   * The listed sessions of explainers (#305), by the record. A session the
   * record names is an explainer only if its name is an explainer's.
   */
  private explainerSessions(projectId: string, sessions = this.sessions) {
    return (this.options.roleAgents?.store.explainers(projectId) ?? []).flatMap((record) => {
      const session = sessions.find((candidate) => candidate.id === record.sessionId)
      return session && isExplainSessionName(projectId, session.name) ? [{ record, session }] : []
    })
  }

  /**
   * The sessions of the project's chats, role agents, talks and explainers:
   * the ones you start yourself.
   */
  private ownSessions(projectId: string, sessions = this.sessions): SessionInfo[] {
    return [
      ...this.chats(projectId, sessions),
      ...this.roleAgentSessions(projectId, sessions).map((agent) => agent.session),
      ...this.talkSessions(projectId, sessions).map((talk) => talk.session),
      ...this.explainerSessions(projectId, sessions).map((explainer) => explainer.session)
    ]
  }

  private isChat(projectId: string, session: SessionInfo): boolean {
    return chatNumber(projectId, session.name) !== null
  }

  private requireProject(projectId: string): AgentProject {
    const project = this.options.project(projectId)
    if (!project) throw new UnknownAgentError(`No project ${projectId}`)
    return project
  }

  // Only the app's own chats, role agents and talks of this project are ever
  // stopped or removed. `resumeSession` resumes those too, and also the
  // session of a team's agent.
  private requireChat(projectId: string, sessionId: string): SessionInfo {
    const session = this.ownSessions(projectId).find((candidate) => candidate.id === sessionId)
    if (!session) throw new UnknownAgentError(`No chat ${sessionId} in project ${projectId}`)
    return session
  }

  private fail(projectId: string | null, text: string, { listing = false } = {}): void {
    if (!projectId) return
    this.errors.set(projectId, { text, listing })
    this.emit(projectId)
  }

  /** A listing worked: a message from a failed listing goes, wherever it shows (#110). */
  private listed(): void {
    const cleared = [...this.errors].filter(([, error]) => error.listing).map(([id]) => id)
    for (const projectId of cleared) {
      this.errors.delete(projectId)
      this.emit(projectId)
    }
  }

  private emit(projectId: string): void {
    if (!this.options.project(projectId)) return
    this.options.onChange(this.view(projectId))
    this.emitAfterGrace(projectId)
  }

  /**
   * A pair agent whose session is not listed shows as working only for a
   * grace after its start. Sends the view again when the first such grace
   * ends, so it then shows as gone even if the session list never changes.
   */
  private emitAfterGrace(projectId: string): void {
    if (this.graceTimers.has(projectId) || !this.sessionsLoaded) return
    const now = this.now()
    const ends = this.pairs(projectId).flatMap((pair) =>
      pair.agents
        .filter((agent) => agent.sessionId && !this.sessions.some((s) => s.id === agent.sessionId))
        .map((agent) => (agent.startedAt ?? pair.createdAt) + UNLISTED_GRACE_MS)
        .filter((end) => end > now)
    )
    if (ends.length === 0) return
    const timer = setTimeout(
      () => {
        this.graceTimers.delete(projectId)
        this.emit(projectId)
      },
      Math.min(...ends) - now + 50
    )
    timer.unref?.()
    this.graceTimers.set(projectId, timer)
  }

  private now(): number {
    return this.options.now?.() ?? Date.now()
  }
}

export class UnknownAgentError extends Error {
  constructor(message: string) {
    super(message)
    this.name = 'UnknownAgentError'
  }
}

/**
 * A role the agent bar may not start (#201): off in the project, or not in
 * the library. The message says which, such as "The Reviewer is switched off
 * in this project."
 */
export class RoleRefusedError extends Error {
  constructor(message: string) {
    super(message)
    this.name = 'RoleRefusedError'
  }
}

/**
 * A team's merge view as the window and the readers of it get it: the stuck
 * gate stays only while the team runs (#381). The one place that knows it.
 */
function runningMerge(pair: PairAgentsSource): PairAgentsView['merge'] {
  if (pair.status === 'running' || !pair.merge?.stuck) return pair.merge
  return { ...pair.merge, stuck: undefined }
}

/** A model and effort as an error message names them: "opus, high effort". */
function describeChoice({ model, effort }: ModelAndEffort): string {
  return `${model ?? 'your default model'}, ${effort ? `${effort} effort` : 'your default effort'}`
}

function delay(ms: number): Promise<void> {
  return new Promise((done) => setTimeout(done, ms))
}
