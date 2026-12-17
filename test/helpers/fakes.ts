// Test helpers around the fake programs in test/fakes/.

import {
  mkdtempSync,
  readdirSync,
  readFileSync,
  renameSync,
  rmSync,
  symlinkSync,
  writeFileSync
} from 'node:fs'
import { tmpdir } from 'node:os'
import { delimiter, join, resolve } from 'node:path'

export const FAKES_BIN = resolve(__dirname, '..', 'fakes', 'bin')
export const FAKE_LOGIN_SHELL = resolve(__dirname, '..', 'fakes', 'shell', 'fake-login-shell.sh')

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
  /** The fake `claude`'s background sessions. */
  sessions(): FakeSession[]
  /** Changes a fake session, as if Claude Code had moved on. */
  updateSession(id: string, change: Partial<FakeSession>): void
  /** Removes a fake session, as `claude rm` does. */
  removeSession(id: string): void
  /** Makes the fake `claude` refuse to start in these folders. */
  untrust(...folders: string[]): void
  /** Replaces a fake program's rules, for example to close an issue mid-test. */
  setRules(program: 'claude' | 'gh', rules: FakeRule[]): void
  /**
   * A fake program's rules as it reads them now, none before any were set:
   * to keep them after new ones in `setRules`.
   */
  rules(program: 'claude' | 'gh'): FakeRule[]
  /** Environment changes that put the fakes first on the PATH. Pass as `run(..., { env })`. */
  env: Record<string, string>
  /** Every call the fakes received, in order. */
  calls(): FakeCall[]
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
  return {
    dir,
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
    env: {
      PATH: [FAKES_BIN, process.env['PATH'] ?? ''].join(delimiter),
      HECATON_FAKE_DIR: dir
    },
    calls: () => {
      let text: string
      try {
        text = readFileSync(join(dir, 'calls.jsonl'), 'utf8')
      } catch {
        return []
      }
      return text
        .split('\n')
        .filter(Boolean)
        .map((line) => JSON.parse(line) as FakeCall)
    },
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
    typed: () => {
      let text: string
      try {
        text = readFileSync(join(dir, 'claude-typed.jsonl'), 'utf8')
      } catch {
        return []
      }
      return text
        .split('\n')
        .filter(Boolean)
        .map((line) => JSON.parse(line) as { id: string; name: string; line: string })
    },
    attachPrints: (text) => {
      writeAtomic(join(dir, 'claude-attach.json'), JSON.stringify({ print: text }))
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
