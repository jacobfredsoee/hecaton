// Finding the command-line tools the app depends on, and their versions.

import { constants } from 'node:fs'
import { access, readdir, stat } from 'node:fs/promises'
import { extname, join, posix, win32 } from 'node:path'
import { commandEnvironment, environmentVariable, pathFolders } from './environment'
import { CommandError, firstLine, runWithEnvironment } from './exec'
import { testProgram } from './test-programs'

/** The full path `name` runs from on the command PATH, or null when it is not installed. */
export async function which(
  name: string,
  env?: NodeJS.ProcessEnv,
  platform: NodeJS.Platform = process.platform
): Promise<string | null> {
  return (await findProgram(name, env, platform)).path
}

/** What looking up a program on the command PATH found. */
export interface FoundProgram {
  /** The full path it runs from, or null when no file of it the app can run is on the PATH. */
  path: string | null
  /** When `path` is null: the first file of it the app cannot run, such as `claude.cmd`. */
  cannotRun?: string
}

/**
 * Looks `name` up on the command PATH, folder by folder. On Windows each
 * folder is searched for the name with each `PATHEXT` extension in turn, in
 * any letter case, and only a `.exe` or `.com` is taken: the app runs
 * commands without a shell, and Windows starts any other file, such as a
 * `.cmd` or `.bat`, only through one.
 *
 * The platform decides these rules. Files are read with the paths of the
 * system it runs on, so the Windows rules can be tested on a Mac.
 */
export async function findProgram(
  name: string,
  env?: NodeJS.ProcessEnv,
  platform: NodeJS.Platform = process.platform
): Promise<FoundProgram> {
  if (name === '' || isPathCommand(name)) return { path: null }
  const environment = env ?? (await commandEnvironment())
  const names = programNames(name, environmentVariable(environment, 'PATHEXT', platform), platform)
  const paths = platform === 'win32' ? win32 : posix
  let cannotRun: string | undefined
  for (const folder of pathFolders(environment, platform)) {
    if (!paths.isAbsolute(folder)) continue
    for (const file of await programFiles(folder, names, platform)) {
      if (platform !== 'win32' || RUNNABLE_ON_WINDOWS.has(extname(file).toLowerCase())) {
        return { path: join(folder, file) }
      }
      cannotRun ??= file
    }
  }
  return cannotRun === undefined ? { path: null } : { path: null, cannotRun }
}

/** Whether `command` is a path to a file rather than a name to look up: it holds `/` or `\`, as every absolute path does. */
export function isPathCommand(command: string): boolean {
  return command.includes('/') || command.includes('\\')
}

/** Windows' `PATHEXT` when it is not set. */
const DEFAULT_PATHEXT = '.COM;.EXE;.BAT;.CMD'

/** The extensions of the files Windows starts without a shell. */
const RUNNABLE_ON_WINDOWS = new Set(['.exe', '.com'])

/**
 * The file names `name` may have, in the order they are tried: on Windows the
 * name with each extension in `pathExt` (`PATHEXT`), elsewhere the name alone.
 */
export function programNames(
  name: string,
  pathExt: string | undefined,
  platform: NodeJS.Platform
): string[] {
  if (platform !== 'win32') return [name]
  const extensions = (pathExt || DEFAULT_PATHEXT).split(';').filter(Boolean)
  return extensions.map((extension) => name + extension)
}

/** The files in `folder` with one of `names` that are programs, in the order of `names`. */
async function programFiles(
  folder: string,
  names: string[],
  platform: NodeJS.Platform
): Promise<string[]> {
  const files: string[] = []
  for (const name of platform === 'win32' ? await spelledAsIn(folder, names) : names) {
    if (await isProgramFile(join(folder, name), platform)) files.push(name)
  }
  return files
}

/**
 * The names `folder` holds in any letter case, as its own files spell them,
 * in the order of `names`. For Windows, where file names ignore letter case.
 */
async function spelledAsIn(folder: string, names: string[]): Promise<string[]> {
  let entries: string[]
  try {
    entries = await readdir(folder)
  } catch {
    return []
  }
  return names.flatMap(
    (name) => entries.find((entry) => entry.toLowerCase() === name.toLowerCase()) ?? []
  )
}

/** Whether `path` is a file the system may run: on Windows any file, as it has no execute permission. */
async function isProgramFile(path: string, platform: NodeJS.Platform): Promise<boolean> {
  try {
    if (platform !== 'win32') await access(path, constants.X_OK)
    return (await stat(path)).isFile()
  } catch {
    return false
  }
}

export const REQUIRED_TOOLS = ['claude', 'gh', 'git'] as const
export type ToolName = (typeof REQUIRED_TOOLS)[number]

/**
 * What the tool check found of one tool: where it runs from and its version,
 * or, when it is not installed or cannot run, why, as a sentence to show as is.
 */
export type ToolVersion =
  | {
      name: ToolName
      /** Where it runs from. */
      path: string
      /** The version number it reports, or null when it could not be read. */
      version: string | null
      /** What went wrong, when `version` is null. */
      error?: string
    }
  | {
      name: ToolName
      /** Not installed or cannot run. */
      path: null
      version: null
      /** Why, as a sentence to show as is. */
      error: string
    }

/** How to install each tool as a program the app can run, for when only a script of it is found. */
const INSTALL_HINTS: Record<ToolName, string> = {
  claude: 'Install Claude Code with the native installer.',
  gh: 'Install GitHub CLI with its installer for Windows.',
  git: 'Install Git for Windows.'
}

/** The sentence that says a tool is missing, wherever the tool check finds that out. */
export function notInstalled(name: string): string {
  return `${name} is not installed or not on the PATH.`
}

/** Finds `claude`, `gh` and `git` and asks each for its version. */
export async function versions(
  env?: NodeJS.ProcessEnv,
  platform: NodeJS.Platform = process.platform
): Promise<ToolVersion[]> {
  return Promise.all(REQUIRED_TOOLS.map((name) => toolVersion(name, env, platform)))
}

async function toolVersion(
  name: ToolName,
  env: NodeJS.ProcessEnv | undefined,
  platform: NodeJS.Platform
): Promise<ToolVersion> {
  const environment = env ?? (await commandEnvironment())
  // A program a test names for the tool is not looked up (#463).
  const named = testProgram(name, ['--version'], environment)
  const found: FoundProgram = named
    ? { path: named.command }
    : await findProgram(name, environment, platform)
  const { path, cannotRun } = found
  if (!path) {
    const error =
      cannotRun === undefined
        ? notInstalled(name)
        : `${name} is installed as ${cannotRun}, which Hecaton cannot run. ${INSTALL_HINTS[name]}`
    return { name, path: null, version: null, error }
  }
  try {
    const { stdout } = await runWithEnvironment(path, named?.args ?? ['--version'], environment, {
      timeoutMs: 10_000
    })
    const version = parseVersion(stdout)
    return version
      ? { name, path, version }
      : { name, path, version: null, error: `Unexpected output from ${name} --version` }
  } catch (error) {
    const message = error instanceof CommandError ? error.message : String(error)
    return { name, path, version: null, error: message }
  }
}

/** The first version number on the first line, as `claude`, `gh` and `git` print it. */
export function parseVersion(output: string): string | null {
  return /\d+\.\d+(?:\.\d+)?/.exec(firstLine(output))?.[0] ?? null
}
