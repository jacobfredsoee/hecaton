// Test helpers around the fake programs in test/fakes/.

import {
  appendFileSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  renameSync,
  rmSync,
  symlinkSync,
  writeFileSync
} from 'node:fs'
import { tmpdir } from 'node:os'
import { delimiter, dirname, join, resolve } from 'node:path'
import { run, type RunOptions, type RunResult } from '../../src/main/platform/exec'
import { TEST_PROGRAMS_VARIABLE } from '../../src/main/platform/test-programs'
import { jobStateFile, transcriptFile } from '../../src/main/sessions/claude'

export const FAKES_BIN = resolve(__dirname, '..', 'fakes', 'bin')
export const FAKE_LOGIN_SHELL = resolve(__dirname, '..', 'fakes', 'shell', 'fake-login-shell.sh')

/**
 * The variables that make the code under test start the fake `claude` and
 * `gh` as Node with the fake's script, wherever they are on the PATH (#463).
 * Windows starts no script from the PATH without a shell, so
 * `createFakeScenario` adds them there.
 */
export function fakeProgramsEnv(): Record<string, string> {
  return {
    HECATON_E2E: '1',
    [TEST_PROGRAMS_VARIABLE]: JSON.stringify({
      claude: [process.execPath, join(FAKES_BIN, 'claude')],
      gh: [process.execPath, join(FAKES_BIN, 'gh')]
    })
  }
}

export interface FakeRule {
  /** Matches these exact arguments. */
  args?: string[]
  /** Matches arguments that start with these. */
  argsPrefix?: string[]
  stdout?: string
  stderr?: string
  exitCode?: number
  delayMs?: number
}

export interface FakeCall {
  program: string
  args: string[]
  cwd: string
  stdin: string
  /** Claude Code session markers that were in the call's environment. */
  markers: string[]
}

/** A background session as the fake `claude` keeps it. */
export interface FakeSession {
  id: string
  name: string
  cwd: string
  kind: string
  status?: string
  state?: string
  waitingFor?: string
  [field: string]: unknown
}

export interface FakeScenario {
  /** The scenario folder (HECATON_FAKE_DIR). */
  dir: string
  /**
   * Where the fake `claude` keeps job states, as Claude Code does in
   * ~/.claude, and where the app reads them in a test (#574): the runner's
   * `claudeDir`, and HECATON_E2E_CLAUDE_DIR for the app.
   */
  claudeDir: string
  /** The fake `claude`'s background sessions. */
  sessions(): FakeSession[]
  /** Changes a fake session, as if Claude Code had moved on. */
  updateSession(id: string, change: Partial<FakeSession>): void
  /** Removes a fake session, as `claude rm` does. */
  removeSession(id: string): void
  /**
   * Gives a fake session a conversation, as its first message does: the
   * transcript Claude Code writes then, which a restart resumes (#573).
   */
  converse(id: string): void
  /**
   * Makes a fake session one Claude Code could not start (#574): listed with
   * `state: "failed"` and no status, with the reason in its job state, or no
   * job state for a null reason. `claude attach` then refuses it.
   */
  failSession(id: string, reason: string | null): void
  /** Makes the fake `claude` refuse to start in these folders. */
  untrust(...folders: string[]): void
  /** Replaces a fake program's rules, for example to close an issue mid-test. */
  setRules(program: 'claude' | 'gh', rules: FakeRule[]): void
  /**
   * A fake program's rules as it reads them now, none before any were set:
   * to keep them after new ones in `setRules`.
   */
  rules(program: 'claude' | 'gh'): FakeRule[]
  /**
   * Environment changes that put the fakes first on the PATH, and on Windows
   * name them as the programs to start (`fakeProgramsEnv`). Pass as
   * `run(..., { env })`.
   */
  env: Record<string, string>
  /**
   * The platform's `run` with the scenario's environment over the caller's,
   * for the code under test: `new GhCliForge(scenario.run)`.
   */
  run(command: string, args: readonly string[], options?: RunOptions): Promise<RunResult>
  /** Every call the fakes received, in order. */
  calls(): FakeCall[]
  /** The arguments of every `claude --bg` call that started a session, in order. */
  starts(): string[][]
  /** The brief each fake session started with, by session name. */
  briefs(): Record<string, string>
  /** Every line typed into a fake session through `claude attach`, in order. */
  typed(): { id: string; name: string; line: string }[]
  /**
   * Makes the fake `claude attach` print `text` after its first line, such as
   * a query the terminal answers. The answer reaches it with the next line
   * typed, as the start of that line in `typed()`.
   */
  attachPrints(text: string): void
  /**
   * Makes the fake `claude attach` print `<name>:size=<cols>x<rows>` at start
   * and whenever its terminal is resized (#522), next to what `attachPrints`
   * set.
   */
  attachReportsSize(): void
  /**
   * What Claude Code pipes to the status line, as the fake `claude` prints it
   * to the status line command of a session it starts.
   */
  statusLine(canned: object): void
  /** The fake `caffeinate` processes that run now (#114). */
  caffeinates(): { pid: number; args: string[] }[]
  cleanup(): void
}

/**
 * Writes a file the fake programs read in one step: to a temporary file, then
 * renamed over the old one, so a fake running at the same moment never reads
 * it half written.
 */
function writeAtomic(file: string, text: string): void {
  const temporary = `${file}.${process.pid}.tmp`
  writeFileSync(temporary, text)
  renameSync(temporary, file)
}

/**
 * The lines of a JSON Lines file the fakes write, parsed: none when the file
 * is not there yet.
 */
export function jsonLines<T>(file: string): T[] {
  let text: string
  try {
    text = readFileSync(file, 'utf8')
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') return []
    throw error
  }
  return text
    .split('\n')
    .filter(Boolean)
    .map((line) => JSON.parse(line) as T)
}

/**
 * The value after a flag in a call's arguments, such as `--model` in the
 * start of a session: none when the flag is not there, or ends them.
 */
export function flagValue(args: readonly string[] | undefined, flag: string): string | undefined {
  const at = args?.indexOf(flag) ?? -1
  return at < 0 ? undefined : args?.[at + 1]
}

/** Creates a scenario folder with rules for the fake `claude` and `gh`. */
export function createFakeScenario(
  rules: Partial<Record<'claude' | 'gh', FakeRule[]>> = {}
): FakeScenario {
  const dir = mkdtempSync(join(tmpdir(), 'hecaton-fake-'))
  for (const [program, programRules] of Object.entries(rules)) {
    writeFileSync(join(dir, `${program}.json`), JSON.stringify(programRules))
  }
  const sessionsFile = join(dir, 'claude-sessions.json')
  // No file yet is no sessions. Anything else must parse: the fake writes it
  // in one step, and reading a broken store as empty would lose every session.
  const readSessions = (): { next: number; sessions: FakeSession[] } => {
    let text: string
    try {
      text = readFileSync(sessionsFile, 'utf8')
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code === 'ENOENT') return { next: 1, sessions: [] }
      throw error
    }
    return JSON.parse(text) as { next: number; sessions: FakeSession[] }
  }
  // Where the fake `claude` keeps transcripts and job states, as Claude Code
  // does in ~/.claude, and where the app reads them in a test (#573, #574).
  const claudeDir = join(dir, 'claude-home')
  const env = {
    PATH: [FAKES_BIN, process.env['PATH'] ?? ''].join(delimiter),
    HECATON_FAKE_DIR: dir,
    HECATON_E2E_CLAUDE_DIR: claudeDir,
    ...(process.platform === 'win32' ? fakeProgramsEnv() : {})
  }
  const calls = (): FakeCall[] => jsonLines<FakeCall>(join(dir, 'calls.jsonl'))
  // What the fake `claude attach` does, one setting changed and the others kept.
  const attachFile = join(dir, 'claude-attach.json')
  const attach = (change: { print?: string; size?: boolean }): void => {
    let current: object = {}
    try {
      current = JSON.parse(readFileSync(attachFile, 'utf8')) as object
    } catch {
      // Nothing set yet.
    }
    writeAtomic(attachFile, JSON.stringify({ ...current, ...change }))
  }
  return {
    dir,
    claudeDir,
    sessions: () => readSessions().sessions,
    updateSession: (id, change) => {
      const store = readSessions()
      const session = store.sessions.find((candidate) => candidate.id === id)
      if (!session) throw new Error(`No fake session ${id}`)
      Object.assign(session, change)
      writeAtomic(sessionsFile, JSON.stringify(store))
    },
    removeSession: (id) => {
      const store = readSessions()
      store.sessions = store.sessions.filter((session) => session.id !== id)
      writeAtomic(sessionsFile, JSON.stringify(store))
    },
    converse: (id) => {
      const session = readSessions().sessions.find((candidate) => candidate.id === id)
      if (!session) throw new Error(`No fake session ${id}`)
      const file = transcriptFile(claudeDir, session.cwd, String(session['sessionId']))
      mkdirSync(dirname(file), { recursive: true })
      appendFileSync(file, `${JSON.stringify({ type: 'user', message: 'Hello' })}\n`)
    },
    failSession: (id, reason) => {
      const store = readSessions()
      const session = store.sessions.find((candidate) => candidate.id === id)
      if (!session) throw new Error(`No fake session ${id}`)
      delete session.status
      delete session.waitingFor
      session.state = 'failed'
      writeAtomic(sessionsFile, JSON.stringify(store))
      if (reason === null) return
      // As Claude Code 2.1.352 wrote it in the hand check of #574, cut short.
      const file = jobStateFile(claudeDir, id)
      mkdirSync(dirname(file), { recursive: true })
      writeAtomic(file, JSON.stringify({ state: 'failed', detail: reason, name: session.name }))
    },
    untrust: (...folders) => {
      writeAtomic(join(dir, 'claude-untrusted.json'), JSON.stringify(folders))
    },
    setRules: (program, programRules) => {
      writeAtomic(join(dir, `${program}.json`), JSON.stringify(programRules))
    },
    rules: (program) => {
      let text: string
      try {
        text = readFileSync(join(dir, `${program}.json`), 'utf8')
      } catch {
        return []
      }
      return JSON.parse(text) as FakeRule[]
    },
    env,
    run: (command, args, options = {}) =>
      run(command, args, { ...options, env: { ...options.env, ...env } }),
    calls,
    starts: () =>
      calls()
        .filter((call) => call.program === 'claude' && call.args[0] === '--bg')
        .map((call) => call.args),
    briefs: () => {
      try {
        return JSON.parse(readFileSync(join(dir, 'claude-briefs.json'), 'utf8')) as Record<
          string,
          string
        >
      } catch {
        return {}
      }
    },
    typed: () =>
      jsonLines<{ id: string; name: string; line: string }>(join(dir, 'claude-typed.jsonl')),
    attachPrints: (text) => attach({ print: text }),
    attachReportsSize: () => attach({ size: true }),
    statusLine: (canned) => {
      writeAtomic(join(dir, 'claude-statusline.json'), JSON.stringify(canned))
    },
    caffeinates: () => {
      const running = join(dir, 'caffeinate')
      let names: string[]
      try {
        names = readdirSync(running)
      } catch {
        return []
      }
      const entries: { pid: number; args: string[] }[] = []
      for (const name of names.filter((candidate) => candidate.endsWith('.json'))) {
        try {
          entries.push(JSON.parse(readFileSync(join(running, name), 'utf8')))
        } catch {
          // It ended meanwhile.
        }
      }
      // One that was killed outright could not take itself off the list.
      return entries.filter((entry) => isRunning(entry.pid))
    },
    cleanup: () => rmSync(dir, { recursive: true, force: true })
  }
}

/** Whether a process with this id runs. */
export function isRunning(pid: number): boolean {
  try {
    process.kill(pid, 0)
    return true
  } catch (error) {
    return (error as NodeJS.ErrnoException).code === 'EPERM'
  }
}

/** A temporary folder with the fake login shell linked under the given name. */
export function createFakeShell(name: 'zsh' | 'bash' | 'fish'): {
  path: string
  cleanup(): void
} {
  const dir = mkdtempSync(join(tmpdir(), 'hecaton-shell-'))
  const path = join(dir, name)
  symlinkSync(FAKE_LOGIN_SHELL, path)
  return { path, cleanup: () => rmSync(dir, { recursive: true, force: true }) }
}
