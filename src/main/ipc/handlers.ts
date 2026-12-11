// The handler for every request in src/shared/ipc.ts. Each handler validates
// its argument with a zod schema before `handle` runs.

import { z } from 'zod'
import type { AppInfo, EnvironmentStatus, Requests } from '../../shared/ipc'
import type { RequestHandlers } from './registry'

/** What the handlers need from the rest of the main process. */
export interface HandlerContext {
  appInfo: AppInfo
  /** Waits for the startup resolution of the command environment. */
  environmentStatus(): Promise<EnvironmentStatus>
}

export function createHandlers(context: HandlerContext): RequestHandlers<Requests> {
  return {
    'app.getInfo': {
      arg: z.undefined(),
      handle: () => context.appInfo
    },
    'app.getEnvironment': {
      arg: z.undefined(),
      handle: () => context.environmentStatus()
    }
  }
}
