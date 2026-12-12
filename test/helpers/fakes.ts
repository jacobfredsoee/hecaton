// Test helpers around the fake programs in test/fakes/.

import { mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from 'node:fs'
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
  /** Environment changes that put the fakes first on the PATH. Pass as `run(..., { env })`. */
  env: Record<string, string>
  /** Every call the fakes received, in order. */
  calls(): FakeCall[]
  /** The brief each fake session started with, by session name. */
  briefs(): Record<string, string>
  /** Every line typed into a fake session through `claude attach`, in order. */
  typed(): { id: string; name: string; line: string }[]
  cleanup(): void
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
  const readSessions = (): { next: number; sessions: FakeSession[] } => {
    try {
      return JSON.parse(readFileSync(sessionsFile, 'utf8')) as {
        next: number
        sessions: FakeSession[]
      }
    } catch {
      return { next: 1, sessions: [] }
    }
  }
  return {
    dir,
    sessions: () => readSessions().sessions,
    updateSession: (id, change) => {
      const store = readSessions()
      const session = store.sessions.find((candidate) => candidate.id === id)
      if (!session) throw new Error(`No fake session ${id}`)
      Object.assign(session, change)
      writeFileSync(sessionsFile, JSON.stringify(store))
    },
    removeSession: (id) => {
      const store = readSessions()
      store.sessions = store.sessions.filter((session) => session.id !== id)
      writeFileSync(sessionsFile, JSON.stringify(store))
    },
    untrust: (...folders) => {
      writeFileSync(join(dir, 'claude-untrusted.json'), JSON.stringify(folders))
    },
    setRules: (program, programRules) => {
      writeFileSync(join(dir, `${program}.json`), JSON.stringify(programRules))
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
    cleanup: () => rmSync(dir, { recursive: true, force: true })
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
