// The only place with OS-specific code: running commands, the login-shell
// environment, paths and private files. Nothing outside this folder spawns a
// process (enforced by ESLint).

import { app } from 'electron'
import { appPaths, type AppPaths } from './paths'

export { CommandError, run, type RunOptions, type RunResult } from './exec'
export { commandEnvironment, environmentStatus, startResolvingEnvironment } from './environment'
export { appendPrivateFile, ensurePrivateDir, writePrivateFile } from './files'
export { safeId, type AppPaths } from './paths'
export { versions, which, type ToolVersion } from './tools'

/** The app's data paths under Electron's user data folder. */
export function userDataPaths(): AppPaths {
  return appPaths(app.getPath('userData'))
}
