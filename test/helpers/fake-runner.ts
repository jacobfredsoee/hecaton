// An in-memory SessionRunner for unit tests.

import {
  sessionEnv,
  WorkspaceNotTrustedError,
  type AttachCommand,
  type SessionInfo,
  type SessionRunner,
  type StartOptions
} from '../../src/main/sessions/runner'

export class FakeSessionRunner implements SessionRunner {
  sessions: SessionInfo[] = []
  readonly untrusted = new Set<string>()
  readonly started: StartOptions[] = []
  /** What `logs` prints for a session, by id; a session with none prints an empty string. */
  readonly output = new Map<string, string>()
  /**
   * What `conversationToResume` answers for a session, by id: the session id
   * to resume, null for none, or an error it throws. A session not here has
   * its own conversation.
   */
  readonly conversations = new Map<string, string | null | Error>()
  private next = 1

  async start(options: StartOptions): Promise<string> {
    if (this.untrusted.has(options.cwd)) throw new WorkspaceNotTrustedError(options.cwd)
    this.started.push(options)
    const id = (0xb0000000 + this.next++).toString(16).slice(-8)
    this.sessions.push({
      id,
      name: options.name,
      kind: 'background',
      status: options.kickoff ? 'busy' : 'idle',
      state: options.kickoff ? 'working' : 'blocked',
      waitingFor: null,
      failure: null,
      cwd: options.cwd,
      sessionId: `${id}-uuid`,
      startedAt: 1,
      pid: 1
    })
    return id
  }

  async list(): Promise<SessionInfo[]> {
    return structuredClone(this.sessions)
  }

  async stop(id: string): Promise<void> {
    this.update(id, { status: null, state: 'done', waitingFor: null })
  }

  async remove(id: string): Promise<void> {
    this.sessions = this.sessions.filter((session) => session.id !== id)
  }

  async conversationToResume(
    session: Pick<SessionInfo, 'id' | 'sessionId'>
  ): Promise<string | null> {
    const answer = this.conversations.get(session.id)
    if (answer instanceof Error) throw answer
    return answer === undefined ? session.sessionId : answer
  }

  async logs(id: string): Promise<string> {
    if (!this.sessions.some((session) => session.id === id)) {
      throw new Error(`No background session ${id}`)
    }
    return this.output.get(id) ?? ''
  }

  attachCommand(id: string): AttachCommand {
    return { command: 'claude', args: ['attach', id], env: sessionEnv() }
  }

  update(id: string, change: Partial<SessionInfo>): void {
    const session = this.sessions.find((candidate) => candidate.id === id)
    if (!session) throw new Error(`No fake session ${id}`)
    Object.assign(session, change)
  }

  /** Adds a session as if it were started elsewhere, for example by an earlier run. */
  add(session: Partial<SessionInfo> & { id: string; name: string }): void {
    this.sessions.push({
      kind: 'background',
      status: 'idle',
      state: 'done',
      waitingFor: null,
      failure: null,
      cwd: '/code',
      sessionId: `${session.id}-uuid`,
      startedAt: 1,
      pid: 1,
      ...session
    })
  }
}
