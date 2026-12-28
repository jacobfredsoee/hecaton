// Pseudo-terminals, through node-pty. Every terminal the app shows runs here.

import { spawn as spawnNodePty } from 'node-pty'
import { commandEnvironment } from './environment'
import { CommandError, mergeEnvironment } from './exec'
import { testProgram } from './test-programs'
import { isPathCommand, which } from './tools'

export interface PtyOptions {
  command: string
  args: readonly string[]
  cwd: string
  cols: number
  rows: number
  /** Variables to add to the command environment, or to remove with `undefined`. */
  env?: Record<string, string | undefined>
}

export interface PtyExit {
  exitCode: number
  /** The signal that ended it, or null. */
  signal: number | null
}

/** A running pseudo-terminal. */
export interface Pty {
  write(data: string): void
  resize(cols: number, rows: number): void
  kill(): void
  onData(listener: (data: string) => void): void
  onExit(listener: (exit: PtyExit) => void): void
}

export type PtySpawner = (options: PtyOptions) => Promise<Pty>

/**
 * Starts `command` in a pseudo-terminal with the command environment. The
 * command is looked up on that environment's PATH first: the operating system
 * would otherwise search the app's own PATH, which lacks the user's tools.
 */
export const spawnPty: PtySpawner = async (options) => {
  const env = mergeEnvironment(await commandEnvironment(), {
    TERM: 'xterm-256color',
    COLORTERM: 'truecolor',
    ...options.env
  })
  // A test may name the program to start for this command (#463).
  const program = testProgram(options.command, options.args, env) ?? options
  const file = isPathCommand(program.command) ? program.command : await which(program.command, env)
  if (!file) {
    throw CommandError.notFound(options.command, options.args)
  }

  const pty = spawnNodePty(file, [...program.args], {
    name: 'xterm-256color',
    cols: options.cols,
    rows: options.rows,
    cwd: options.cwd,
    env: stringValues(env)
  })

  return {
    write: (data) => pty.write(data),
    resize: (cols, rows) => pty.resize(cols, rows),
    kill: () => pty.kill(),
    onData: (listener) => {
      pty.onData(listener)
    },
    onExit: (listener) => {
      pty.onExit(({ exitCode, signal }) => listener({ exitCode, signal: signal || null }))
    }
  }
}

function stringValues(env: NodeJS.ProcessEnv): Record<string, string> {
  const result: Record<string, string> = {}
  for (const [name, value] of Object.entries(env)) {
    if (value !== undefined) result[name] = value
  }
  return result
}
