// Keeping the computer awake (#114). On macOS through `caffeinate`:
//
//   -i        stops the Mac from going to sleep when it is idle. The display
//             can still turn off and lock, which is enough for agents.
//   -w <pid>  ends it by itself when the app's process ends, so a crash or a
//             forced quit never leaves the Mac kept awake.
//
// On Windows through Electron's power save blocker (#461), with
// `prevent-app-suspension`: as `-i` does, it stops the PC from going to sleep
// when it is idle and lets the display turn off. The app's own process holds
// it, so it ends with that process, as `-w` makes caffeinate do.
//
// Other systems are not supported: the toggle is hidden there.

import { spawn, type ChildProcess } from 'node:child_process'
import { basename } from 'node:path'
import { powerSaveBlocker } from 'electron'
import { commandEnvironment } from './environment'
import { CommandError } from './exec'
import { which } from './tools'
import { errorMessage } from '../../shared/errors'
import type { KeepAwakeComputer } from '../../shared/keep-awake'

/** How a keep-awake process ended. */
export interface AwakeExit {
  code: number | null
  signal: NodeJS.Signals | null
}

/** A running process that keeps the computer awake, or a power save blocker that its app holds. */
export interface AwakeProcess {
  /** The process that keeps it awake: caffeinate's, or the app's own, which holds a power save blocker. */
  readonly pid: number
  /** What keeps it awake, for what the window says about it. */
  readonly command: string
  /** Ends it. Its exit listeners still run. */
  stop(): void
  /** Called once it has ended, for whatever reason; at once if it has ended already. */
  onExit(listener: (exit: AwakeExit) => void): void
}

/**
 * Starts keeping the computer awake. Resolves once it does; rejects with an
 * error that says why not, a `CommandError` for caffeinate.
 */
export type AwakeStarter = () => Promise<AwakeProcess>

/** Electron's power save blocker, as much of it as keep awake uses. */
export interface PowerSaveBlocker {
  start(type: 'prevent-app-suspension'): number
  stop(id: number): void
}

/**
 * Whether this system can be kept awake: macOS, where `caffeinate` is part of
 * the system, and Windows, through Electron's power save blocker (#461).
 */
export function keepAwakeSupported(platform: NodeJS.Platform = process.platform): boolean {
  return platform === 'darwin' || platform === 'win32'
}

/**
 * What the toggle calls this computer (#461): a PC on Windows, a Mac
 * elsewhere, which is macOS, or a test run on Linux that says it can be kept
 * awake.
 */
export function keepAwakeComputer(platform: NodeJS.Platform = process.platform): KeepAwakeComputer {
  return platform === 'win32' ? 'pc' : 'mac'
}

/**
 * Keeps this system awake for as long as the app runs: with Electron's power
 * save blocker on Windows (#461), and with `caffeinate` elsewhere, which is
 * macOS, or a test run on Linux against the fake caffeinate.
 */
export function keepAwakeStarter(
  platform: NodeJS.Platform = process.platform,
  blocker: PowerSaveBlocker = powerSaveBlocker
): AwakeStarter {
  return platform === 'win32' ? powerSaveBlockerStarter(blocker) : caffeinateStarter()
}

/**
 * Starts a power save blocker that keeps the computer from going to sleep
 * while it is idle and lets the display turn off: `prevent-app-suspension`.
 * The app's process holds it, so it ends when that process does. While the
 * app runs, only stopping it ends it: it never turns off by itself.
 */
function powerSaveBlockerStarter(blocker: PowerSaveBlocker): AwakeStarter {
  return async () => {
    const id = blocker.start('prevent-app-suspension')
    let ended: AwakeExit | null = null
    const listeners: ((exit: AwakeExit) => void)[] = []
    return {
      pid: process.pid,
      command: 'the power save blocker',
      stop: () => {
        if (ended !== null) return
        blocker.stop(id)
        ended = { code: 0, signal: null }
        for (const listener of listeners.splice(0)) listener(ended)
      },
      onExit: (listener) => {
        if (ended === null) listeners.push(listener)
        else listener(ended)
      }
    }
  }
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
      throw CommandError.notFound('caffeinate', args)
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
  return new Promise((resolve, reject) => {
    let child: ChildProcess
    try {
      child = spawn(command, args, { env, shell: false, stdio: 'ignore', windowsHide: true })
    } catch (error) {
      const reason = errorMessage(error)
      reject(CommandError.couldNotStart(command, args, reason))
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
          ? CommandError.notFound(command, args)
          : CommandError.couldNotStart(command, args, error.message)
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
