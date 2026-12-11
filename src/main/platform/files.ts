// Writing the app's own data files. Files are created with mode 0600 and
// folders with 0700: they are readable by you only.

import { randomBytes } from 'node:crypto'
import { appendFile, mkdir, rename, rm, writeFile } from 'node:fs/promises'
import { dirname } from 'node:path'

export const PRIVATE_FILE_MODE = 0o600
export const PRIVATE_DIR_MODE = 0o700

/** Creates the folder and any missing parents, readable by you only. */
export async function ensurePrivateDir(path: string): Promise<void> {
  await mkdir(path, { recursive: true, mode: PRIVATE_DIR_MODE })
}

/**
 * Replaces the file's content in one step: a reader sees the old content or
 * the new, never half of it. The file ends up with mode 0600.
 */
export async function writePrivateFile(path: string, data: string): Promise<void> {
  await ensurePrivateDir(dirname(path))
  const temporary = `${path}.${randomBytes(6).toString('hex')}.tmp`
  try {
    await writeFile(temporary, data, { mode: PRIVATE_FILE_MODE, flag: 'wx' })
    await rename(temporary, path)
  } catch (error) {
    await rm(temporary, { force: true })
    throw error
  }
}

/** Appends to the file, creating it with mode 0600 if it does not exist. */
export async function appendPrivateFile(path: string, data: string): Promise<void> {
  await ensurePrivateDir(dirname(path))
  await appendFile(path, data, { mode: PRIVATE_FILE_MODE })
}
