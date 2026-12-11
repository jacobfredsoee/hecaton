// Writing the app's own data files. Files are created with mode 0600 and
// folders with 0700: they are readable by you only.

import { randomBytes } from 'node:crypto'
import { appendFile, mkdir, readFile, rename, rm, writeFile } from 'node:fs/promises'
import { basename, dirname } from 'node:path'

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

/**
 * Reads a JSON file the app wrote. A missing file is null. A file that cannot
 * be read as `parse` expects is moved aside to `<file>.broken-<time>` and
 * reported, never silently replaced, and null is returned.
 */
export async function readJsonOrSetAside<T>(
  path: string,
  parse: (value: unknown) => T | null,
  report: (message: string) => void
): Promise<T | null> {
  let text: string
  try {
    text = await readFile(path, 'utf8')
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') return null
    throw error
  }
  let value: T | null
  try {
    value = parse(JSON.parse(text))
  } catch {
    value = null
  }
  if (value !== null) return value
  const aside = `${path}.broken-${Date.now()}`
  await rename(path, aside)
  report(`${basename(path)} could not be read. It was moved to ${aside}.`)
  return null
}
