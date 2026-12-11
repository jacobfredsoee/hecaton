// The handler for every request in src/shared/ipc.ts. Each handler validates
// its argument with a zod schema before `handle` runs.

import { z } from 'zod'
import type { AppInfo, EnvironmentStatus, Requests } from '../../shared/ipc'
import { CommandError } from '../platform/exec'
import { UnknownTerminalError, type TerminalManager } from '../sessions/terminals'
import { IpcFailure, type RequestHandlers } from './registry'

/** What the handlers need from the rest of the main process. */
export interface HandlerContext {
  appInfo: AppInfo
  /** Waits for the startup resolution of the command environment. */
  environmentStatus(): Promise<EnvironmentStatus>
  terminals: TerminalManager
  /** Where a development terminal starts when no folder is given. */
  homeDir: string
}

const terminalId = z.string().regex(/^terminal-\d{1,9}$/)
const terminalSize = z.number().int().min(1).max(1000)

export function createHandlers(context: HandlerContext): RequestHandlers<Requests> {
  const { terminals } = context
  return {
    'app.getInfo': {
      arg: z.undefined(),
      handle: () => context.appInfo
    },
    'app.getEnvironment': {
      arg: z.undefined(),
      handle: () => context.environmentStatus()
    },
    'terminal.openDev': {
      arg: z.strictObject({
        command: z.string().min(1).max(4096),
        args: z.array(z.string().max(65_536)).max(256),
        cwd: z.string().min(1).max(4096).optional(),
        cols: terminalSize,
        rows: terminalSize
      }),
      handle: async ({ command, args, cwd, cols, rows }) => {
        if (!context.appInfo.development) {
          throw new IpcFailure(
            'not-available',
            'Opening a terminal on any command is only available in development.'
          )
        }
        try {
          const id = await terminals.open({
            command,
            args,
            cwd: cwd ?? context.homeDir,
            cols,
            rows
          })
          return { id }
        } catch (error) {
          if (error instanceof CommandError) throw new IpcFailure('not-found', error.message)
          throw error
        }
      }
    },
    'terminal.write': {
      arg: z.strictObject({ id: terminalId, data: z.string().max(1_000_000) }),
      handle: ({ id, data }) => withTerminal(() => terminals.write(id, data))
    },
    'terminal.resize': {
      arg: z.strictObject({ id: terminalId, cols: terminalSize, rows: terminalSize }),
      handle: ({ id, cols, rows }) => withTerminal(() => terminals.resize(id, cols, rows))
    },
    'terminal.close': {
      arg: z.strictObject({ id: terminalId }),
      handle: ({ id }) => withTerminal(() => terminals.close(id))
    }
  }
}

function withTerminal(action: () => void): null {
  try {
    action()
    return null
  } catch (error) {
    if (error instanceof UnknownTerminalError) throw new IpcFailure('not-found', error.message)
    throw error
  }
}
