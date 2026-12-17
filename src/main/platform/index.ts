// The only place with OS-specific code: running commands, the login-shell
// environment, paths and private files. Nothing outside this folder spawns a
// process (enforced by ESLint).

import { app } from 'electron'
import { appPaths, type AppPaths } from './paths'

export { environmentStatus, startResolvingEnvironment } from './environment'
export { ensurePrivateDir } from './files'
export { versions } from './tools'

/** The app's data paths under Electron's user data folder. */
export function userDataPaths(): AppPaths {
  return appPaths(app.getPath('userData'))
}
