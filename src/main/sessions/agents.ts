// The agents of the selected project: design sections 9 and 16. The main
// process owns the list and the terminal attached to each running session, so
// the window can rebuild everything after a reload.

import type { AgentBadge, AgentsView, AgentView, PairAgentsView } from '../../shared/agents'
import type { TeamEvent } from '../events/log'
import { describePair, UNLISTED_GRACE_MS } from '../pairs/describe'
import type { InvalidRole, LoadedRole } from '../roles/loader'
import { writeBrief } from '../roles/builtin'
import { renderBrief } from '../roles/render'
import type { RoleAgentStore } from './role-agents'
import type { TerminalManager } from './terminals'
import { SessionPoller } from './poller'
import {
  SESSION_ENV,
  WorkspaceNotTrustedError,
  type SessionInfo,
  type SessionRunner
} from './runner'

/** A short word for a session's state. Unknown states are shown as Claude Code says them. */
export function badgeFor(
  session: Pick<SessionInfo, 'status' | 'state' | 'waitingFor'>
): AgentBadge {
  const { status, state, waitingFor } = session
  if (status === null) return 'stopped'
  if (status === 'busy') return 'working'
  if (status === 'idle') return 'idle'
  if (status === 'waiting') {
    if (waitingFor === 'permission prompt') return 'permission prompt'
    return waitingFor ? `waiting: ${waitingFor}` : 'waiting'
  }
  return state ? `${status}: ${state}` : status
}

/** The chat number of a session of this project, or null if it is not one of its chats. */
export function chatNumber(projectId: string, name: string): number | null {
  const match = new RegExp(`^hecaton-${escape(projectId)}-chat-(\\d+)$`).exec(name)
  return match ? Number(match[1]) : null
}

const RESUME_GRACE_MS = 30_000

export interface AgentProject {
  id: string
  baseFolder: string
  /** For the briefs of your own roles. */
  name?: string
  repos?: { owner: string; name: string; path: string }[]
}

/** Your own roles and the agents started with them (#34). */
export interface RoleAgentsOptions {
  store: RoleAgentStore
  /** Your own roles: the valid ones, and the files that are not. */
  roles(): { roles: LoadedRole[]; invalid: InvalidRole[] }
  briefFile(projectId: string, sessionName: string): string
}

/** A pair as the agents pane needs it, from the pair records and its event log. */
export interface PairAgentsSource {
  pairId: string
  issueKey: string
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
    approvalCounts: boolean
  }[]
  createdAt: number
  events: TeamEvent[]
  maxRounds: number
  attention: PairAgentsView['attention']
  merge: PairAgentsView['merge']
  autoMerge: boolean
}

export interface AgentServiceOptions {
  runner: SessionRunner
  terminals: TerminalManager
  project(projectId: string): AgentProject | null
  onChange(view: AgentsView): void
  /** What is missing for sessions to work: tools, sign-ins. Empty when all is well. */
  checkEnvironment(): Promise<string[]>
  /** The project's running pairs, whose agents are listed under their issue. */
  pairAgents?(projectId: string): PairAgentsSource[]
  pollIntervalMs?: number
  now?(): number
  /** Called after each change in the session list, for example to deliver hand-offs. */
  onSessions?(): void
  /** Waits used when typing a hand-off, shorter in tests. */
  typing?: Partial<TypingTimes>
  roleAgents?: RoleAgentsOptions
}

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
  private trust: { projectId: string; folder: string; terminalId: string } | null = null
  private readonly problems = new Map<string, string[]>()
  private readonly errors = new Map<string, string>()
  /** When a stopped session was resumed. It shows as stopped until Claude Code catches up. */
  private readonly resumedAt = new Map<string, number>()
  private readonly poller: SessionPoller
  /** Per project: a view to send again when a missing session's grace ends. */
  private readonly graceTimers = new Map<string, ReturnType<typeof setTimeout>>()

  constructor(private readonly options: AgentServiceOptions) {
    this.poller = new SessionPoller(options.runner, {
      intervalMs: options.pollIntervalMs,
      onChange: (sessions) => {
        this.sessions = sessions
        this.sessionsLoaded = true
        void this.sync()
        options.onSessions?.()
      },
      onError: (error) => this.fail(this.selected, `Could not list sessions: ${message(error)}`)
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
   * Types one line into a session and sends it, as a hand-off (design section
   * 9). Only into a session that is idle right now, by a fresh look at the
   * session list: never into one that is busy, and never into one that is
   * waiting, where a carriage return would answer its permission prompt. It
   * uses the session's attach terminal when it has one, and otherwise opens
   * one for the moment.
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
    const agents: AgentView[] = []
    for (const session of this.chats(projectId)) {
      const number = chatNumber(projectId, session.name) ?? 0
      agents.push({
        sessionId: session.id,
        name: session.name,
        label: `Chat ${number}`,
        badge: badgeFor(session),
        terminalId: this.attached.get(session.id) ?? null,
        stopped: session.status === null
      })
    }
    for (const { record, session } of this.roleAgentSessions(projectId)) {
      agents.push({
        sessionId: session.id,
        name: session.name,
        label: record.n > 1 ? `${record.title} ${record.n}` : record.title,
        badge: badgeFor(session),
        terminalId: this.attached.get(session.id) ?? null,
        stopped: session.status === null
      })
    }
    agents.sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true }))
    const yours = this.options.roleAgents?.roles() ?? { roles: [], invalid: [] }
    const trust =
      this.trust?.projectId === projectId
        ? { folder: this.trust.folder, terminalId: this.trust.terminalId }
        : null
    return {
      projectId,
      agents,
      pairs: this.pairs(projectId).map((pair) => this.pairView(pair)),
      trust,
      problems: this.problems.get(projectId) ?? null,
      error: this.errors.get(projectId) ?? null,
      roleChoices: {
        roles: yours.roles.map(({ name, title, description }) => ({ name, title, description })),
        invalid: yours.invalid.map(({ file, reason }) => ({ file, reason }))
      }
    }
  }

  /**
   * Starts an agent with one of your own roles (#34): its brief filled in with
   * the project's name, base folder and repos, in a session named
   * `hecaton-<project>-<role>-<n>` that waits for you, like a chat.
   */
  async newRoleAgent(projectId: string, roleName: string): Promise<{ sessionId: string }> {
    const project = this.requireProject(projectId)
    const library = this.options.roleAgents
    const role = library?.roles().roles.find((candidate) => candidate.name === roleName)
    if (!library || !role) throw new UnknownAgentError(`No role ${roleName}`)
    const known = await library.store.load(projectId)
    const n =
      Math.max(
        0,
        ...known.filter((agent) => agent.role === roleName).map((agent) => agent.n),
        ...this.sessions.flatMap((session) => {
          const match = new RegExp(`^hecaton-${projectId}-${roleName}-(\\d+)$`).exec(session.name)
          return match ? [Number(match[1])] : []
        })
      ) + 1
    const name = `hecaton-${projectId}-${roleName}-${n}`
    this.errors.delete(projectId)
    try {
      const repos = (project.repos ?? []).map(
        (repo) => `${repo.owner}/${repo.name} at ${repo.path}`
      )
      const brief = renderBrief(role, {
        project: project.name ?? projectId,
        baseFolder: project.baseFolder,
        repos: repos.length > 0 ? repos.join('; ') : 'none'
      })
      const briefFile = library.briefFile(projectId, name)
      await writeBrief(briefFile, brief)
      const sessionId = await this.options.runner.start({
        name,
        cwd: project.baseFolder,
        briefFile
      })
      await library.store.add(projectId, {
        sessionId,
        name,
        role: roleName,
        title: role.title,
        n,
        startedAt: this.now()
      })
      await this.poller.poll()
      return { sessionId }
    } catch (error) {
      this.fail(projectId, `The ${role.title} agent could not start: ${message(error)}`)
      throw error
    }
  }

  /**
   * Starts a plain session in the project's base folder. If Claude Code does
   * not trust the folder yet, opens an interactive `claude` there instead
   * (design section 9). While that terminal is open, calling this again tries
   * the start once more and closes the terminal when it works. When the
   * terminal ends, the start is tried once; if the folder is still not
   * trusted, the app says so and opens no new prompt.
   */
  async newChat(
    projectId: string,
    { promptForTrust = true }: { promptForTrust?: boolean } = {}
  ): Promise<{ sessionId: string | null; trustTerminalId: string | null }> {
    const project = this.requireProject(projectId)
    const openTrust = this.trust?.projectId === projectId ? this.trust : null
    const numbers = this.sessions
      .map((session) => chatNumber(projectId, session.name))
      .filter((number) => number !== null)
    const name = `hecaton-${projectId}-chat-${Math.max(0, ...numbers) + 1}`
    this.errors.delete(projectId)
    try {
      const sessionId = await this.options.runner.start({ name, cwd: project.baseFolder })
      if (openTrust) {
        // Trusted now. The interactive claude that asked is not needed any more.
        this.trust = null
        this.closeTerminal(openTrust.terminalId)
      }
      await this.poller.poll()
      return { sessionId, trustTerminalId: null }
    } catch (error) {
      if (error instanceof WorkspaceNotTrustedError && (openTrust || !promptForTrust)) {
        this.fail(
          projectId,
          openTrust
            ? `Claude Code does not trust ${error.folder} yet. Choose Yes in the terminal, then press Start chat.`
            : `Claude Code still does not trust ${error.folder}. Choose New agent, then Chat, to be asked again.`
        )
        return { sessionId: null, trustTerminalId: openTrust?.terminalId ?? null }
      }
      if (error instanceof WorkspaceNotTrustedError) {
        const terminalId = await this.options.terminals.open({
          command: 'claude',
          args: [],
          cwd: error.folder,
          env: SESSION_ENV,
          cols: 80,
          rows: 24
        })
        this.trust = { projectId, folder: error.folder, terminalId }
        this.emit(projectId)
        return { sessionId: null, trustTerminalId: terminalId }
      }
      this.fail(projectId, `The chat could not start: ${message(error)}`)
      throw error
    }
  }

  async stopSession(projectId: string, sessionId: string): Promise<void> {
    this.requireChat(projectId, sessionId)
    await this.options.runner.stop(sessionId)
    await this.poller.poll()
  }

  async removeSession(projectId: string, sessionId: string): Promise<void> {
    this.requireChat(projectId, sessionId)
    await this.options.runner.remove(sessionId)
    await this.options.roleAgents?.store.remove(projectId, sessionId)
    await this.poller.poll()
  }

  /** Attaches to a stopped chat or pair session, which resumes it (design section 4). */
  async resumeSession(projectId: string, sessionId: string): Promise<void> {
    const session =
      this.pairSessions(projectId).find((candidate) => candidate.id === sessionId) ??
      this.requireChat(projectId, sessionId)
    this.resumedAt.set(sessionId, Date.now())
    await this.attach(session, this.requireProject(projectId))
    this.emit(projectId)
  }

  /** Called for every terminal that ends. */
  terminalExited(terminalId: string): void {
    for (const [sessionId, attachedTerminal] of this.attached) {
      if (attachedTerminal === terminalId) this.attached.delete(sessionId)
    }
    if (this.trust?.terminalId === terminalId) {
      const { projectId } = this.trust
      this.trust = null
      this.emit(projectId)
      // The prompt was answered or closed. Try the chat once; if the folder is
      // still not trusted (No is the default answer), say so and stop there.
      void this.newChat(projectId, { promptForTrust: false }).catch(() => {})
      return
    }
    if (this.selected) this.emit(this.selected)
  }

  // Running chats of the selected project get a terminal; everything else lets go of its own.
  private async sync(): Promise<void> {
    const project = this.selected ? this.options.project(this.selected) : null
    const keep = new Set<string>()
    if (project) {
      const roleAgents = this.roleAgentSessions(project.id).map((agent) => agent.session)
      for (const session of [
        ...this.chats(project.id),
        ...roleAgents,
        ...this.pairSessions(project.id)
      ]) {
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
      if (
        stillResuming &&
        [
          ...this.chats(project.id),
          ...this.roleAgentSessions(project.id).map((agent) => agent.session)
        ].some((session) => session.id === sessionId)
      )
        continue
      this.resumedAt.delete(sessionId)
      this.attached.delete(sessionId)
      this.closeTerminal(terminalId)
    }
    if (this.selected) this.emit(this.selected)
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

  private pairView(pair: PairAgentsSource): PairAgentsView {
    const sessionOf = (sessionId: string | null) =>
      sessionId ? this.sessions.find((candidate) => candidate.id === sessionId) : undefined
    const description = describePair({
      agents: pair.agents.map((agent) => {
        const session = sessionOf(agent.sessionId)
        return {
          id: agent.id,
          role: agent.role,
          approvalCounts: agent.approvalCounts,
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
      now: this.now()
    })
    return {
      pairId: pair.pairId,
      issueKey: pair.issueKey,
      repo: pair.repo,
      issueNumber: pair.issueNumber,
      title: pair.title,
      branch: pair.branch,
      status: pair.status,
      description,
      attention: pair.attention,
      merge: pair.merge,
      autoMerge: pair.autoMerge,
      agents: pair.agents.flatMap((agent) => {
        if (!agent.sessionId) return []
        const session = sessionOf(agent.sessionId)
        const described = description.agents.find((candidate) => candidate.id === agent.id)
        return [
          {
            sessionId: agent.sessionId,
            agentId: agent.id,
            name: session?.name ?? agent.id,
            label: agent.role.charAt(0).toUpperCase() + agent.role.slice(1),
            badge: described?.label ?? 'starting',
            terminalId: this.attached.get(agent.sessionId) ?? null,
            stopped: session?.status === null
          }
        ]
      })
    }
  }

  /** Sends the project's agents again, for example when a pair's event log grew. */
  notify(projectId: string): void {
    this.emit(projectId)
  }

  private pairs(projectId: string): PairAgentsSource[] {
    return this.options.pairAgents?.(projectId) ?? []
  }

  // The sessions of the project's running pairs, as recorded by the pairs.
  private pairSessions(projectId: string): SessionInfo[] {
    const ids = new Set(
      this.pairs(projectId).flatMap((pair) =>
        pair.agents.flatMap((agent) => (agent.sessionId ? [agent.sessionId] : []))
      )
    )
    return this.sessions.filter((session) => ids.has(session.id))
  }

  private chats(projectId: string): SessionInfo[] {
    return this.sessions.filter((session) => this.isChat(projectId, session))
  }

  /** The listed sessions of agents started with your own roles, by the record. */
  private roleAgentSessions(projectId: string) {
    return (this.options.roleAgents?.store.list(projectId) ?? []).flatMap((record) => {
      const session = this.sessions.find((candidate) => candidate.id === record.sessionId)
      return session ? [{ record, session }] : []
    })
  }

  private isChat(projectId: string, session: SessionInfo): boolean {
    return chatNumber(projectId, session.name) !== null
  }

  private requireProject(projectId: string): AgentProject {
    const project = this.options.project(projectId)
    if (!project) throw new UnknownAgentError(`No project ${projectId}`)
    return project
  }

  // Only the app's own chats and role agents of this project are ever stopped,
  // removed or resumed.
  private requireChat(projectId: string, sessionId: string): SessionInfo {
    const session = this.sessions.find((candidate) => candidate.id === sessionId)
    const roleAgent = this.roleAgentSessions(projectId).some(
      (agent) => agent.session.id === sessionId
    )
    if (!session || !(this.isChat(projectId, session) || roleAgent)) {
      throw new UnknownAgentError(`No chat ${sessionId} in project ${projectId}`)
    }
    return session
  }

  private fail(projectId: string | null, text: string): void {
    if (!projectId) return
    this.errors.set(projectId, text)
    this.emit(projectId)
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

function escape(text: string): string {
  return text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
}

function message(error: unknown): string {
  return error instanceof Error ? error.message : String(error)
}

function delay(ms: number): Promise<void> {
  return new Promise((done) => setTimeout(done, ms))
}
