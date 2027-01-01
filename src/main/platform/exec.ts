// Runs external commands. Every process the app starts outside `platform`
// goes through here; a terminal (pty.ts) and keep-awake (keep-awake.ts)
// start theirs themselves, also inside `platform`.
// Commands are an executable plus an argument array: nothing is ever passed
// through a shell string.

import { spawn, type ChildProcess } from 'node:child_process'
import { existsSync } from 'node:fs'
import { commandEnvironment } from './environment'
import { testProgram } from './test-programs'
import { errorMessage } from '../../shared/errors'

export interface RunOptions {
  /** Working folder. Defaults to the app's own. */
  cwd?: string
  /** Variables to add to the command environment, or to remove with `undefined`. */
  env?: Record<string, string | undefined>
  /** Kill the command after this long. Default 60 seconds. */
  timeoutMs?: number
  /** Most bytes kept from stdout, and from stderr. Beyond it the command is killed. Default 10 MiB. */
  maxOutputBytes?: number
  /** Exit codes that count as success. Default `[0]`. */
  okExitCodes?: readonly number[]
}

export interface RunResult {
  code: number
  stdout: string
  stderr: string
}

export type CommandErrorKind =
  'not-found' | 'timed-out' | 'exited' | 'output-too-large' | 'failed-to-start'

/** Why a command did not succeed. `kind` says which way it failed. */
export class CommandError extends Error {
  constructor(
    readonly kind: CommandErrorKind,
    readonly command: string,
    readonly args: readonly string[],
    message: string,
    readonly details: {
      code?: number | null
      signal?: NodeJS.Signals | null
      stdout?: string
      stderr?: string
    } = {}
  ) {
    super(message)
    this.name = 'CommandError'
  }

  /** The command is not installed or not on the PATH. */
  static notFound(command: string, args: readonly string[]): CommandError {
    return new CommandError('not-found', command, args, `Command not found: ${command}`)
  }

  /** The operating system could not start the command, for `reason`. */
  static couldNotStart(command: string, args: readonly string[], reason: string): CommandError {
    return new CommandError(
      'failed-to-start',
      command,
      args,
      `${[command, ...args].join(' ')} could not start: ${reason}`
    )
  }
}

/** The first line of a command's output, trimmed, to put in a message. Empty when there is none. */
export function firstLine(text: string): string {
  return text.trim().split('\n')[0]?.trim() ?? ''
}

const DEFAULT_TIMEOUT_MS = 60_000
const DEFAULT_MAX_OUTPUT_BYTES = 10 * 1024 * 1024
const KILL_GRACE_MS = 2_000

/** Runs `command` with `args` and resolves when it exits with an accepted code. */
export async function run(
  command: string,
  args: readonly string[],
  options: RunOptions = {}
): Promise<RunResult> {
  const env = mergeEnvironment(await commandEnvironment(), options.env)
  return runWithEnvironment(command, args, env, options)
}

/** Like `run`, with the full environment given. For resolving the environment itself. */
export function runWithEnvironment(
  command: string,
  args: readonly string[],
  env: NodeJS.ProcessEnv,
  options: RunOptions = {}
): Promise<RunResult> {
  const timeoutMs = options.timeoutMs ?? DEFAULT_TIMEOUT_MS
  const maxOutputBytes = options.maxOutputBytes ?? DEFAULT_MAX_OUTPUT_BYTES
  const okExitCodes = options.okExitCodes ?? [0]
  const label = [command, ...args].join(' ')

  return new Promise((resolve, reject) => {
    let child: ChildProcess
    try {
      // A test may name the program to start for this command (#463).
      const program = testProgram(command, args, env) ?? { command, args }
      child = spawn(program.command, program.args, {
        cwd: options.cwd,
        env,
        shell: false,
        windowsHide: true,
        stdio: ['ignore', 'pipe', 'pipe']
      })
    } catch (error) {
      // Some failures, such as arguments that are too long (E2BIG, on
      // Windows ENAMETOOLONG), are thrown instead of emitted.
      const reason = errorMessage(error)
      reject(CommandError.couldNotStart(command, args, reason))
      return
    }

    const stdout = new OutputBuffer(maxOutputBytes)
    const stderr = new OutputBuffer(maxOutputBytes)
    let settled = false
    let killTimer: NodeJS.Timeout | undefined

    const finish = (outcome: { result: RunResult } | { error: CommandError }): void => {
      if (settled) return
      settled = true
      clearTimeout(timeoutTimer)
      if ('result' in outcome) resolve(outcome.result)
      else reject(outcome.error)
    }

    const kill = (): void => {
      child.kill('SIGTERM')
      killTimer = setTimeout(() => child.kill('SIGKILL'), KILL_GRACE_MS)
      killTimer.unref()
    }

    const timeoutTimer = setTimeout(() => {
      kill()
      finish({
        error: new CommandError(
          'timed-out',
          command,
          args,
          `${label} timed out after ${timeoutMs} ms`,
          {
            stdout: stdout.text(),
            stderr: stderr.text()
          }
        )
      })
    }, timeoutMs)

    const onOutput = (buffer: OutputBuffer, chunk: Buffer): void => {
      if (settled || buffer.add(chunk)) return
      kill()
      finish({
        error: new CommandError(
          'output-too-large',
          command,
          args,
          `${label} wrote more than ${maxOutputBytes} bytes`
        )
      })
    }
    child.stdout?.on('data', (chunk: Buffer) => onOutput(stdout, chunk))
    child.stderr?.on('data', (chunk: Buffer) => onOutput(stderr, chunk))

    child.on('error', (error: NodeJS.ErrnoException) => {
      const cwdMissing = options.cwd !== undefined && !existsSync(options.cwd)
      if (error.code === 'ENOENT' && !cwdMissing) {
        finish({ error: CommandError.notFound(command, args) })
      } else {
        const reason = cwdMissing ? `folder not found: ${options.cwd}` : error.message
        finish({ error: CommandError.couldNotStart(command, args, reason) })
      }
    })

    child.on('close', (code, signal) => {
      clearTimeout(killTimer)
      const result = { code: code ?? -1, stdout: stdout.text(), stderr: stderr.text() }
      if (code !== null && okExitCodes.includes(code)) {
        finish({ result })
        return
      }
      const how = code === null ? `was killed by ${signal}` : `exited with code ${code}`
      finish({
        error: new CommandError('exited', command, args, `${label} ${how}`, {
          code,
          signal,
          stdout: result.stdout,
          stderr: result.stderr
        })
      })
    })
  })
}

/** Applies additions and removals to an environment. */
export function mergeEnvironment(
  base: NodeJS.ProcessEnv,
  changes: Record<string, string | undefined> = {}
): NodeJS.ProcessEnv {
  const env: NodeJS.ProcessEnv = { ...base }
  for (const [name, value] of Object.entries(changes)) {
    if (value === undefined) delete env[name]
    else env[name] = value
  }
  return env
}

class OutputBuffer {
  private readonly chunks: Buffer[] = []
  private size = 0

  constructor(private readonly limit: number) {}

  /** Keeps the chunk. Returns false once the limit is passed. */
  add(chunk: Buffer): boolean {
    this.size += chunk.length
    if (this.size > this.limit) return false
    this.chunks.push(chunk)
    return true
  }

  text(): string {
    return Buffer.concat(this.chunks).toString('utf8')
  }
}
