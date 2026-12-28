// Full paths on each system (#460). On macOS and Linux a full path starts
// with /. On Windows it starts with a drive, such as C:\ or C:/, so code that
// asks whether a path is full asks here, given the platform.

import { posix, win32 } from 'node:path'

/** How the system writes its paths. */
export type PathStyle = 'posix' | 'windows'

/** How the system writes its paths: windows on Windows, posix on macOS and Linux. */
export function pathStyle(platform: NodeJS.Platform = process.platform): PathStyle {
  return platform === 'win32' ? 'windows' : 'posix'
}

/** Whether `path` is a full path on the system, not one relative to a folder. */
export function isFullPath(path: string, platform: NodeJS.Platform = process.platform): boolean {
  return pathStyle(platform) === 'windows' ? win32.isAbsolute(path) : posix.isAbsolute(path)
}

/** A drive letter, then a separator: `C:\` or `C:/`. */
const DRIVE = /^([A-Za-z]):[\\/]/

/**
 * A full path in POSIX form, the form Claude Code's permission rules match
 * (docs/wiki/claude-code-permissions.md): on macOS and Linux as it is, and on
 * Windows `C:\Users\alice` as `/c/Users/alice`. Null for a path that is not
 * full, and on Windows for one with no drive letter, such as
 * `\\server\share`, whose form in a rule is not known.
 */
export function posixPath(
  path: string,
  platform: NodeJS.Platform = process.platform
): string | null {
  if (!isFullPath(path, platform)) return null
  if (pathStyle(platform) === 'posix') return path
  const drive = DRIVE.exec(path)?.[1]
  if (drive === undefined) return null
  // The drive and its separator are the first three characters.
  return `/${drive.toLowerCase()}/${path.slice(3).replaceAll('\\', '/')}`
}
