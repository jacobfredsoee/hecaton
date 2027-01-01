// `hecaton <folder>` (#303): which project a folder from the command line
// opens, and opening it. docs/wiki/projects-and-repos.md.

import { realpath, stat } from 'node:fs/promises'
import { isAbsolute, relative, resolve, sep } from 'node:path'
import { z } from 'zod'
import { run } from '../platform/exec'

/** A folder to open, as a start of the app was given it. */
export interface OpenRequest {
  /** The folder as typed, absolute or relative. */
  folder: string
  /** The folder the command ran in, which a relative folder is read against. */
  cwd: string
}

/**
 * The folder on the app's command line, with the folder it ran in, or null
 * when it was given none. Switches, such as Electron's and Chromium's own
 * (`--user-data-dir=...`), are skipped. Started as `electron <app>`
 * (`defaultApp`), the first argument left is the app's own folder, not one to
 * open.
 */
export function openRequestFrom(
  argv: readonly string[],
  defaultApp: boolean,
  cwd: string
): OpenRequest | null {
  const positional = argv.slice(1).filter((arg) => arg !== '' && !arg.startsWith('-'))
  const folder = positional[defaultApp ? 1 : 0]
  return folder === undefined ? null : { folder, cwd }
}

const openRequestSchema = z.object({ folder: z.string().min(1), cwd: z.string().min(1) })

/**
 * The request a second start of the app sent with the lock, or null when it
 * sent none, as a plain `hecaton` does. It comes from another process, so it
 * is checked.
 */
export function parseOpenRequest(data: unknown): OpenRequest | null {
  const parsed = openRequestSchema.safeParse(data)
  return parsed.success ? parsed.data : null
}

/** The folder a request names: a relative one is read against the folder the command ran in. */
export function requestedFolder(request: OpenRequest): string {
  return resolve(request.cwd, request.folder)
}

/** What is known about the requested folder, read from the disk and git. */
export interface FolderFacts {
  /** Its real path, or null when there is no such folder. */
  realPath: string | null
  /** The top folder of the git repository it is in, or null when it is in none. */
  gitTop: string | null
}

/** What opening a folder does. */
export type OpenChoice =
  | { kind: 'select'; projectId: string }
  | { kind: 'add'; folder: string }
  | { kind: 'missing'; message: string }

/**
 * Which project a folder opens (#303). A folder that is a project's base
 * folder, or inside one, selects that project, the one nearest to it when
 * several hold it. Any other folder is added as a project, the top folder of
 * its git repository when it is in one. A folder that does not exist adds
 * nothing. `facts` are about `requestedFolder(request)`.
 */
export function chooseOpen(
  request: OpenRequest,
  facts: FolderFacts,
  projects: readonly { id: string; baseFolder: string }[]
): OpenChoice {
  if (facts.realPath === null) {
    return {
      kind: 'missing',
      message: `Cannot open ${requestedFolder(request)}: the folder does not exist.`
    }
  }
  const folder = facts.realPath
  const nearest = projects
    .filter((project) => holds(project.baseFolder, folder))
    .sort((a, b) => b.baseFolder.length - a.baseFolder.length)[0]
  if (nearest) return { kind: 'select', projectId: nearest.id }
  return { kind: 'add', folder: facts.gitTop ?? folder }
}

/** Whether `folder` is `base` or inside it. */
function holds(base: string, folder: string): boolean {
  const path = relative(base, folder)
  return path !== '..' && !path.startsWith(`..${sep}`) && !isAbsolute(path)
}

/** Reads what `chooseOpen` needs about a folder. A file is no folder. */
export async function readFolderFacts(folder: string): Promise<FolderFacts> {
  const realPath = await realpath(folder).catch(() => null)
  const isFolder =
    realPath !== null &&
    (await stat(realPath).then(
      (entry) => entry.isDirectory(),
      () => false
    ))
  if (realPath === null || !isFolder) return { realPath: null, gitTop: null }
  return { realPath, gitTop: await gitTop(realPath) }
}

/**
 * The top folder of the git repository `folder` is in, or null when git finds
 * none. Git prints it with `/` on Windows too, so it is written the system's
 * way, as every other folder is (#582).
 */
async function gitTop(folder: string): Promise<string | null> {
  try {
    const { stdout } = await run('git', ['rev-parse', '--show-toplevel'], {
      cwd: folder,
      timeoutMs: 15_000
    })
    const top = stdout.trim()
    return top === '' ? null : resolve(top)
  } catch {
    return null
  }
}

export interface OpenFolderOptions {
  projects: {
    state(): { projects: readonly { id: string; baseFolder: string }[] }
    select(id: string): Promise<void>
    add(folder: string): Promise<unknown>
  }
  /** Says in the window why the folder was not opened. */
  onProblem: (message: string) => void
}

/**
 * Opens a folder from the command line: selects its project, adds it as one,
 * as picking it with + does, or says that it does not exist. It starts
 * nothing else.
 */
export async function openFolder(request: OpenRequest, options: OpenFolderOptions): Promise<void> {
  const facts = await readFolderFacts(requestedFolder(request))
  const choice = chooseOpen(request, facts, options.projects.state().projects)
  if (choice.kind === 'select') await options.projects.select(choice.projectId)
  else if (choice.kind === 'add') await options.projects.add(choice.folder)
  else options.onProblem(choice.message)
}
