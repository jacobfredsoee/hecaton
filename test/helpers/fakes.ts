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
}

export interface FakeScenario {
  /** The scenario folder (HECATON_FAKE_DIR). */
  dir: string
  /** Environment changes that put the fakes first on the PATH. Pass as `run(..., { env })`. */
  env: Record<string, string>
  /** Every call the fakes received, in order. */
  calls(): FakeCall[]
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
  return {
    dir,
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
