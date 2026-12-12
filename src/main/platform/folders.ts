// Showing a folder in Finder, or the system's file manager.

import { shell } from 'electron'

/** Opens a folder for you to see. Resolves with an error message, or null when it opened. */
export async function showFolder(path: string): Promise<string | null> {
  const failure = await shell.openPath(path)
  return failure === '' ? null : failure
}
