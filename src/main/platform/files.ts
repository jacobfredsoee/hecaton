// Writing the app's own data files. Files are created with mode 0600 and
// folders with 0700: they are readable by you only.

import { randomBytes } from 'node:crypto'
import {
  access,
  appendFile,
  mkdir,
  readFile,
  rename,
  rm,
  symlink,
  writeFile
} from 'node:fs/promises'
import { basename, dirname } from 'node:path'
import type { ZodType } from 'zod'

export const PRIVATE_FILE_MODE = 0o600
export const PRIVATE_DIR_MODE = 0o700

/** Whether something is there: a file or a folder. Any failure to see it counts as no. */
export async function fileExists(path: string): Promise<boolean> {
  return access(path).then(
    () => true,
    () => false
  )
}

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

/**
 * Makes `path` a link to the folder `target`, an absolute path, in place of a
 * link or file there. On Windows it is a junction, which needs no special
 * rights; elsewhere the type is ignored.
 */
export async function linkFolder(target: string, path: string): Promise<void> {
  await ensurePrivateDir(dirname(path))
  await rm(path, { force: true })
  await symlink(target, path, 'junction')
}

/** Appends to the file, creating it with mode 0600 if it does not exist. */
export async function appendPrivateFile(path: string, data: string): Promise<void> {
  await ensurePrivateDir(dirname(path))
  await appendFile(path, data, { mode: PRIVATE_FILE_MODE })
}

/**
 * A writer of one JSON file. Each call writes the value whole, as pretty JSON
 * with a closing line break, turned into JSON when the write is asked for.
 * Writes happen one after another, so the last one asked for is what stays,
 * and a failed write does not stop the next.
 */
export function jsonFileWriter(path: string): (value: unknown) => Promise<void> {
  let writes: Promise<void> = Promise.resolve()
  return (value) => {
    const data = `${JSON.stringify(value, null, 2)}\n`
    const write = writes.then(() => writePrivateFile(path, data))
    writes = write.catch(() => {})
    return write
  }
}

/**
 * Reads a JSON file the app wrote. A missing file is null. A file that is not
 * JSON, or does not fit the schema, is moved aside to `<file>.broken-<time>`
 * and reported, never silently replaced, and null is returned.
 */
export async function readJsonOrSetAside<T>(
  path: string,
  schema: ZodType<T>,
  report: (message: string) => void
): Promise<T | null> {
  let text: string
  try {
    text = await readFile(path, 'utf8')
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') return null
    throw error
  }
  try {
    const parsed = schema.safeParse(JSON.parse(text))
    if (parsed.success) return parsed.data
  } catch {
    // Not JSON: set aside as well.
  }
  const aside = `${path}.broken-${Date.now()}`
  await rename(path, aside)
  report(`${basename(path)} could not be read. It was moved to ${aside}.`)
  return null
}
