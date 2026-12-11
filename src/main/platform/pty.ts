// Pseudo-terminals, through node-pty. Every terminal the app shows runs here.

import { spawn as spawnNodePty } from 'node-pty'
import { commandEnvironment } from './environment'
import { CommandError, mergeEnvironment } from './exec'
import { which } from './tools'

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
  readonly pid: number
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
  const file = options.command.includes('/') ? options.command : await which(options.command, env)
  if (!file) {
    throw new CommandError(
      'not-found',
      options.command,
      options.args,
      `Command not found: ${options.command}`
    )
  }

  const pty = spawnNodePty(file, [...options.args], {
    name: 'xterm-256color',
    cols: options.cols,
    rows: options.rows,
    cwd: options.cwd,
    env: stringValues(env)
  })

  return {
    pid: pty.pid,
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
