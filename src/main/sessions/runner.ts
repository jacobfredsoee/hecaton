// The one interface through which the app starts and tracks Claude Code
// sessions. ClaudeBackgroundRunner is the real one; tests use the fake `claude`.

import type { Effort } from '../../shared/effort'

/** A session as `claude agents --json` reports it. Unknown values are kept as they are. */
export interface SessionInfo {
  id: string
  name: string
  kind: string
  /** For example `busy`, `idle` or `waiting`. Null for a stopped session. */
  status: string | null
  /** For example `working`, `done` or `blocked`, or `failed` for one Claude Code could not start. */
  state: string | null
  /** What a waiting session waits for, for example `permission prompt`. */
  waitingFor: string | null
  /**
   * Why Claude Code could not start a session listed as `failed`, in its own
   * words, such as `source session <uuid> not found` (#574). Null for every
   * other session, and for a failed one whose reason could not be read.
   */
  failure: string | null
  cwd: string
  sessionId: string
  /** Milliseconds since the epoch. */
  startedAt: number | null
  pid: number | null
}

export interface StartOptions {
  /** Must start with `hecaton-`. */
  name: string
  cwd: string
  /**
   * The first prompt. Without one the session starts idle and waits (see
   * docs/wiki/claude-code-sessions.md).
   */
  kickoff?: string
  /** A file whose text is added to the system prompt: the session's brief. */
  briefFile?: string
  /**
   * The folder of the skills that ship with the app, an absolute path. It is
   * loaded for this session only, as a plugin with --plugin-dir, so its skills
   * are `hecaton:<name>` inside it (decision 40, and
   * docs/wiki/claude-code-plugins.md). Given to sessions with a role, through
   * roleStartOptions.
   */
  skillsDir?: string
  /**
   * The plugin folder the app writes for a project role's session (#538), an
   * absolute path, whose `skills` links to the `.claude/skills/` of the repo
   * the role comes from. Claude Code offers those skills only to a session
   * that starts in that repo, so this folder is loaded as a second plugin
   * with --plugin-dir, and the Skill tool finds each by the name its role
   * gives it (see docs/wiki/claude-code-plugins.md). Given through
   * roleStartOptions.
   */
  repoSkillsDir?: string
  /**
   * Tool rules the session may use without a permission prompt, such as
   * `Bash(node /path/report.cjs *)` for the report command (see
   * docs/wiki/claude-code-permissions.md).
   */
  allowedTools?: string[]
  /**
   * The guard's command line (#300): Claude Code runs it before each Edit,
   * Write and NotebookEdit, as a PreToolUse hook in the settings the session
   * starts with, and an edit outside the team's checkout is refused. Given to
   * a team's agent when its project keeps agents in their checkout.
   */
  editGuard?: string
  /** The model, as --model: an alias or a full name. Left out for your Claude Code default (#39). */
  model?: string
  /** The effort, as --effort. Left out for your Claude Code default (#103). */
  effort?: Effort
  /** A conversation to continue, by its session id, as --resume (#39). */
  resume?: string
}

/** What to run in a pseudo-terminal to show a session. */
export interface AttachCommand {
  command: string
  args: string[]
  /** Environment changes, as for `run` and `spawnPty`. */
  env: Record<string, string | undefined>
}

export interface SessionRunner {
  /** Starts a background session and returns its id. */
  start(options: StartOptions): Promise<string>
  /**
   * The app's own sessions: those whose name starts with `hecaton-`. Stopped
   * sessions are included, with a null status. A removed session is not. A
   * failed one comes with its `failure`, read for it alone (#574).
   */
  list(): Promise<SessionInfo[]>
  /** Stops a session. Its conversation is kept, and attaching resumes it. */
  stop(id: string): Promise<void>
  /** Removes a stopped session from the list. Its conversation is kept. */
  remove(id: string): Promise<void>
  /**
   * The conversation a restart of this session continues, as the session id to
   * give --resume (#573): its own once it has a transcript, else, for a copy
   * started with --resume that has had no message since, the session it was
   * copied from. Null when it has none: Claude Code writes a conversation with
   * its first message, so a chat started with no prompt has none until you
   * write to it, and --resume of a session with none fails. Throws when it
   * cannot tell, so that nothing is restarted without a conversation it has.
   * See docs/wiki/claude-code-models-and-effort.md.
   */
  conversationToResume(
    session: Pick<SessionInfo, 'id' | 'cwd' | 'sessionId'>
  ): Promise<string | null>
  /**
   * A session's recent terminal output, as `claude logs` prints it, escape
   * codes included (docs/wiki/claude-code-sessions.md). For an explainer (#305).
   */
  logs(id: string): Promise<string>
  attachCommand(id: string): AttachCommand
}

export const SESSION_PREFIX = 'hecaton-'

/** Claude Code refused to start in a folder you have not trusted yet. */
export class WorkspaceNotTrustedError extends Error {
  constructor(readonly folder: string) {
    super(`Claude Code does not trust ${folder} yet. Run claude there once and accept the prompt.`)
    this.name = 'WorkspaceNotTrustedError'
  }
}

/** A session could not be started, for another reason. */
export class SessionStartError extends Error {
  constructor(message: string) {
    super(message)
    this.name = 'SessionStartError'
  }
}

/**
 * Whether a variable marks a process as running inside a Claude Code session:
 * `CLAUDECODE`, `CLAUDE_PID`, `AI_AGENT`, `CLAUDE_JOB_DIR` and every
 * `CLAUDE_CODE_*`. Matched by name, because Claude Code adds new ones (#84).
 *
 * `CLAUDE_JOB_DIR` is the host background session's own folder, which is
 * deleted with it. A background session gets its own, but a plain `claude`
 * keeps the inherited one and hands it to its commands (#99). `CLAUDE_EFFORT`
 * is not a marker: every session sets its own. See
 * docs/wiki/claude-code-sessions.md.
 */
export function isSessionMarker(name: string): boolean {
  return (
    name === 'CLAUDECODE' ||
    name === 'CLAUDE_PID' ||
    name === 'AI_AGENT' ||
    name === 'CLAUDE_JOB_DIR' ||
    name.startsWith('CLAUDE_CODE_')
  )
}

/**
 * The environment changes for every `claude` the app runs: each marker variable
 * in the app's own environment is removed (`undefined`). An app launched from
 * inside a Claude Code session (an agent running `npm run dev`) inherits them,
 * and a session started with them believes it is a child session: it shows
 * "Transcript saving is off", and could reach the parent's messaging socket.
 *
 * Only inherited variables are removed. A setting such as
 * `CLAUDE_CODE_USE_BEDROCK` that your shell profile sets still reaches the
 * sessions of an app started from the Dock. See docs/wiki/sessions.md.
 */
export function sessionEnv(inherited: NodeJS.ProcessEnv = process.env): Record<string, undefined> {
  const changes: Record<string, undefined> = {}
  for (const name of Object.keys(inherited)) {
    if (isSessionMarker(name)) changes[name] = undefined
  }
  return changes
}
