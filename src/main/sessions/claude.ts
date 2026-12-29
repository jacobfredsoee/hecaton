// The SessionRunner that drives Claude Code background sessions through the
// `claude` command: docs/wiki/sessions.md and docs/wiki/claude-code-sessions.md.

import { readFile } from 'node:fs/promises'
import { homedir } from 'node:os'
import { isAbsolute, join } from 'node:path'
import { isEffort } from '../../shared/effort'
import { errorMessage } from '../../shared/errors'
import { MODEL_NAME } from '../../shared/models'
import { CommandError, firstLine, run, type RunOptions, type RunResult } from '../platform/exec'
import { fileExists } from '../platform/files'
import { isFullPath } from '../platform/full-paths'
import {
  parseAgentsJson,
  parseCopiedFrom,
  parseFailure,
  parseNotTrusted,
  parseStartOutput
} from './parse'
import {
  sessionEnv,
  SESSION_PREFIX,
  SessionStartError,
  WorkspaceNotTrustedError,
  type AttachCommand,
  type SessionInfo,
  type SessionRunner,
  type StartOptions
} from './runner'

type Run = (command: string, args: readonly string[], options?: RunOptions) => Promise<RunResult>

const SESSION_ID = /^[0-9a-f]{8}$/
/** A conversation's id, the `sessionId` that `claude agents --json` lists: a UUID. */
const CONVERSATION_ID = /^[0-9a-f]{8}-[0-9a-f-]{27}$/

/** The tools that edit files, which the guard runs before (#300): a hook's matcher. */
export const EDIT_TOOLS = 'Edit|Write|NotebookEdit'

export interface ClaudeRunnerOptions {
  /** The status line command every session gets, through --settings (#28). */
  statusLine?: string
  /**
   * Claude Code's own folder, which holds each session's transcript and job
   * state (#573, #574). Your `~/.claude` when left out; a test gives one of
   * its own.
   */
  claudeDir?: string
}

export class ClaudeBackgroundRunner implements SessionRunner {
  constructor(
    private readonly runCommand: Run = run,
    private readonly options: ClaudeRunnerOptions = {}
  ) {}

  async start(options: StartOptions): Promise<string> {
    const args = startArgs(options, this.options.statusLine)
    let result: RunResult
    try {
      result = await this.claude(args, { cwd: options.cwd, timeoutMs: 60_000 })
    } catch (error) {
      if (error instanceof CommandError && error.kind === 'exited') {
        const output = `${error.details.stdout ?? ''}\n${error.details.stderr ?? ''}`
        const folder = parseNotTrusted(output)
        if (folder) throw new WorkspaceNotTrustedError(folder)
        throw new SessionStartError(`claude --bg failed: ${firstLine(output) || error.message}`)
      }
      throw error
    }
    const started = parseStartOutput(result.stdout) ?? parseStartOutput(result.stderr)
    if (!started) {
      throw new SessionStartError(
        `claude --bg printed no session id: ${firstLine(result.stdout) || '(nothing)'}`
      )
    }
    return started.id
  }

  // With --all, stopped sessions are listed too, with no status. Without it
  // they would vanish from the list, and the app could not tell a stopped
  // session (attach resumes it) from one that is gone.
  // The listing gives no reason for a failed session, so its job state is
  // read for it, and for it alone: a poll opens no file per session (#574).
  async list(): Promise<SessionInfo[]> {
    const { stdout } = await this.claude(['agents', '--json', '--all'], { timeoutMs: 15_000 })
    const sessions = parseAgentsJson(stdout).filter((session) =>
      session.name.startsWith(SESSION_PREFIX)
    )
    return Promise.all(
      sessions.map(async (session) =>
        session.state === 'failed'
          ? { ...session, failure: await this.failure(session.id) }
          : session
      )
    )
  }

  async stop(id: string): Promise<void> {
    await this.claude(['stop', checkId(id)], { timeoutMs: 30_000 })
  }

  async remove(id: string): Promise<void> {
    await this.claude(['rm', checkId(id)], { timeoutMs: 30_000 })
  }

  /**
   * Its own conversation once its transcript is there, else the one its job
   * state says it was copied from, if that one's transcript is there, else
   * none (#573). Throws when its job state cannot be read.
   */
  async conversationToResume(
    session: Pick<SessionInfo, 'id' | 'cwd' | 'sessionId'>
  ): Promise<string | null> {
    if (!isFullPath(session.cwd)) {
      throw new Error(`Claude Code did not say which folder it runs in: ${session.cwd}`)
    }
    const claudeDir = this.claudeDir()
    const hasTranscript = (sessionId: string): Promise<boolean> =>
      fileExists(transcriptFile(claudeDir, session.cwd, checkConversation(sessionId)))
    if (await hasTranscript(session.sessionId)) return session.sessionId
    let source: string | null
    try {
      source = parseCopiedFrom(await readFile(jobStateFile(claudeDir, checkId(session.id)), 'utf8'))
    } catch (error) {
      throw new Error(
        `Could not tell whether it has a conversation, from its job state: ${errorMessage(error)}`,
        { cause: error }
      )
    }
    return source !== null && (await hasTranscript(source)) ? source : null
  }

  async logs(id: string): Promise<string> {
    const { stdout } = await this.claude(['logs', checkId(id)], { timeoutMs: 30_000 })
    return stdout
  }

  /**
   * Why Claude Code could not start a session, from its job state. Null when
   * that file is missing, cannot be read or says no reason.
   */
  private async failure(id: string): Promise<string | null> {
    // The id names a folder: anything but a session id could point elsewhere.
    if (!SESSION_ID.test(id)) return null
    try {
      return parseFailure(await readFile(jobStateFile(this.claudeDir(), id), 'utf8'))
    } catch {
      return null
    }
  }

  attachCommand(id: string): AttachCommand {
    return { command: 'claude', args: ['attach', checkId(id)], env: sessionEnv() }
  }

  /** Claude Code's own folder: your `~/.claude`, or the one a test gives. */
  private claudeDir(): string {
    return this.options.claudeDir ?? join(homedir(), '.claude')
  }

  private claude(args: string[], options: RunOptions): Promise<RunResult> {
    return this.runCommand('claude', args, { ...options, env: { ...sessionEnv(), ...options.env } })
  }
}

/**
 * The command line for `claude --bg` (docs/wiki/sessions.md). Pure. --model and
 * --effort are there only when one is chosen: left out, the session runs on
 * your Claude Code default (#39, #103). --plugin-dir is there for a session
 * with a role, which gets the skills that ship with the app (decision 40),
 * and once more for a project role from a repo the session does not start in,
 * which gets that repo's own skills through a plugin the app wrote (#538).
 * Throws a SessionStartError for an option that is not what it says.
 */
export function startArgs(
  {
    name,
    kickoff,
    briefFile,
    skillsDir,
    repoSkillsDir,
    allowedTools,
    editGuard,
    model,
    effort,
    resume
  }: StartOptions,
  statusLine?: string
): string[] {
  if (!name.startsWith(SESSION_PREFIX)) {
    throw new SessionStartError(`A session name must start with ${SESSION_PREFIX}: ${name}`)
  }
  // A prompt that starts with a dash would be read as an option.
  if (kickoff?.trimStart().startsWith('-')) {
    throw new SessionStartError('The kickoff prompt must not start with a dash')
  }
  if (model !== undefined && !MODEL_NAME.test(model)) {
    throw new SessionStartError(`Not a model: ${model}`)
  }
  if (effort !== undefined && !isEffort(effort)) {
    throw new SessionStartError(`Not an effort level: ${String(effort)}`)
  }
  if (resume !== undefined && !CONVERSATION_ID.test(resume)) {
    throw new SessionStartError(`Not a session id to resume: ${resume}`)
  }
  // A relative folder would depend on the session's folder, and one that
  // starts with a dash would be read as an option.
  if (skillsDir !== undefined && !isAbsolute(skillsDir)) {
    throw new SessionStartError(`The skills folder must be an absolute path: ${skillsDir}`)
  }
  if (repoSkillsDir !== undefined && !isAbsolute(repoSkillsDir)) {
    throw new SessionStartError(
      `The repo's skills folder must be an absolute path: ${repoSkillsDir}`
    )
  }
  const args = ['--bg', '--name', name]
  if (briefFile) args.push('--append-system-prompt-file', briefFile)
  // One value, so it cannot swallow the prompt (see docs/wiki/claude-code-permissions.md).
  if (skillsDir) args.push('--plugin-dir', skillsDir)
  // Not --add-dir, which Claude Code refuses for a repo it does not trust,
  // as a repo inside a trusted base folder is not (#538).
  if (repoSkillsDir) args.push('--plugin-dir', repoSkillsDir)
  if (model) args.push('--model', model)
  if (effort) args.push('--effort', effort)
  if (resume) args.push('--resume', resume)
  // Given on the command line only: your own settings files are not touched.
  // The guard is a PreToolUse hook (#300): Claude Code runs it before each
  // edit, and its refusal is never a permission prompt (see
  // docs/wiki/claude-code-permissions.md).
  const settings = {
    ...(statusLine ? { statusLine: { type: 'command', command: statusLine } } : {}),
    ...(editGuard
      ? {
          hooks: {
            PreToolUse: [{ matcher: EDIT_TOOLS, hooks: [{ type: 'command', command: editGuard }] }]
          }
        }
      : {})
  }
  if (Object.keys(settings).length > 0) args.push('--settings', JSON.stringify(settings))
  if (kickoff) args.push(kickoff)
  // --allowed-tools takes a list and would swallow a prompt after it, so it
  // comes last (see docs/wiki/claude-code-permissions.md).
  if (allowedTools?.length) args.push('--allowed-tools', ...allowedTools)
  return args
}

/**
/**
 * Where Claude Code keeps a session's transcript, which it writes with the
 * session's first message (#573): `<claudeDir>/projects/<folder>/<sessionId>.jsonl`,
 * where `<folder>` is the folder the session runs in with every character that
 * is not a letter or a digit as `-` (docs/wiki/claude-code-sessions.md). Pure.
 */
export function transcriptFile(claudeDir: string, cwd: string, sessionId: string): string {
  return join(claudeDir, 'projects', cwd.replace(/[^a-zA-Z0-9]/g, '-'), `${sessionId}.jsonl`)
}

/**
 * Where Claude Code keeps a background session's job state, which names the
 * session a copy came from (#573) and says why one failed (#574):
 * `<claudeDir>/jobs/<id>/state.json`, where `<id>` is the session's
 * 8-character id (docs/wiki/claude-code-sessions.md). Pure.
 */
export function jobStateFile(claudeDir: string, id: string): string {
  return join(claudeDir, 'jobs', id, 'state.json')
}

function checkId(id: string): string {
  if (!SESSION_ID.test(id)) throw new Error(`Not a session id: ${JSON.stringify(id)}`)
  return id
}

function checkConversation(sessionId: string): string {
  if (!CONVERSATION_ID.test(sessionId)) {
    throw new Error(`Not a conversation's id: ${JSON.stringify(sessionId)}`)
  }
  return sessionId
}
