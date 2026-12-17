// Keeping the computer awake (#114). On macOS through `caffeinate`:
//
//   -i        stops the Mac from going to sleep when it is idle. The display
//             can still turn off and lock, which is enough for agents.
//   -w <pid>  ends it by itself when the app's process ends, so a crash or a
//             forced quit never leaves the Mac kept awake.
//
// Other systems are not supported yet: the toggle is hidden there. Windows can
// come later, here, behind the same `AwakeStarter`.

import { spawn, type ChildProcess } from 'node:child_process'
import { basename } from 'node:path'
import { commandEnvironment } from './environment'
import { CommandError } from './exec'
import { which } from './tools'
import { errorMessage } from '../../shared/errors'

/** How a keep-awake process ended. */
export interface AwakeExit {
  code: number | null
  signal: NodeJS.Signals | null
}

/** A running process that keeps the computer awake. */
export interface AwakeProcess {
  readonly pid: number
  /** The program it runs, for what the window says about it. */
  readonly command: string
  /** Ends it. Its exit listeners still run. */
  stop(): void
  /** Called once it has ended, for whatever reason; at once if it has ended already. */
  onExit(listener: (exit: AwakeExit) => void): void
}

/** Starts a keep-awake process. Resolves once it runs; rejects with a `CommandError`. */
export type AwakeStarter = () => Promise<AwakeProcess>

/** Whether this system can be kept awake: macOS, where `caffeinate` is part of the system. */
export function keepAwakeSupported(platform: NodeJS.Platform = process.platform): boolean {
  return platform === 'darwin'
}

/** `caffeinate`'s arguments: no idle sleep, until the process `pid` ends. */
export function caffeinateArgs(pid: number): string[] {
  return ['-i', '-w', String(pid)]
}

/**
 * Starts `caffeinate` for as long as the process `appPid` (the app's own) runs.
 * It is looked up on the command PATH, where macOS has it in /usr/bin and the
 * end-to-end tests put a fake in front of it.
 */
export function caffeinateStarter(appPid: number = process.pid): AwakeStarter {
  return async () => {
    const env = await commandEnvironment()
    const args = caffeinateArgs(appPid)
    const file = await which('caffeinate', env)
    if (!file) {
      throw new CommandError('not-found', 'caffeinate', args, 'Command not found: caffeinate')
    }
    return startAwakeProcess(file, args, env)
  }
}

/**
 * Starts `command` with `args` and no input or output, and resolves once it
 * runs. It is not waited for: it runs until it is stopped or ends by itself.
 */
export function startAwakeProcess(
  command: string,
  args: readonly string[],
  env: NodeJS.ProcessEnv
): Promise<AwakeProcess> {
  const label = [command, ...args].join(' ')
  return new Promise((resolve, reject) => {
    let child: ChildProcess
    try {
      child = spawn(command, args, { env, shell: false, stdio: 'ignore', windowsHide: true })
    } catch (error) {
      const reason = errorMessage(error)
      reject(
        new CommandError('failed-to-start', command, args, `${label} could not start: ${reason}`)
      )
      return
    }

    let ended: AwakeExit | null = null
    const listeners: ((exit: AwakeExit) => void)[] = []
    child.once('exit', (code, signal) => {
      ended = { code, signal }
      for (const listener of listeners.splice(0)) listener(ended)
    })
    // Listened to for as long as it runs: an `error` with no listener would
    // throw in the main process.
    child.on('error', (error: NodeJS.ErrnoException) => {
      // Only an error before it runs is a failed start. A later one, such as a
      // failed kill, changes nothing: its exit still comes.
      if (child.pid !== undefined) return
      reject(
        error.code === 'ENOENT'
          ? new CommandError('not-found', command, args, `Command not found: ${command}`)
          : new CommandError(
              'failed-to-start',
              command,
              args,
              `${label} could not start: ${error.message}`
            )
      )
    })
    child.once('spawn', () => {
      const pid = child.pid ?? -1
      resolve({
        pid,
        command: basename(command),
        stop: () => {
          if (ended === null) child.kill('SIGTERM')
        },
        onExit: (listener) => {
          if (ended === null) listeners.push(listener)
          else listener(ended)
        }
      })
    })
  })
}
