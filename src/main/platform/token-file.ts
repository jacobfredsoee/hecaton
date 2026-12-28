// What is known about the Review token file, without reading it. Its mode
// tells on macOS and Linux whether others can read it. On Windows every
// file's mode is 0o666 and chmod means nothing there (#460), so it does not
// tell, and no file is said to be readable by others.

import { statSync } from 'node:fs'
import { pathStyle } from './full-paths'

/** What is known about the token file, without reading it. */
export type FileCheck =
  | { exists: false }
  | {
      exists: true
      isFile: boolean
      /** Readable by the group or by others, as far as the system tells. */ sharedRead: boolean
    }

/** Checks the token file with stat only. Its contents are never read. */
export function checkTokenFile(
  path: string,
  platform: NodeJS.Platform = process.platform
): FileCheck {
  try {
    const stats = statSync(path)
    const sharedRead = pathStyle(platform) === 'posix' && (stats.mode & 0o044) !== 0
    return { exists: true, isFile: stats.isFile(), sharedRead }
  } catch {
    return { exists: false }
  }
}
