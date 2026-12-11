// Finding the command-line tools the app depends on, and their versions.

import { constants } from 'node:fs'
import { access, stat } from 'node:fs/promises'
import { delimiter, isAbsolute, join } from 'node:path'
import { commandEnvironment } from './environment'
import { CommandError, runWithEnvironment } from './exec'

/** The full path `name` runs from on the command PATH, or null when it is not installed. */
export async function which(name: string, env?: NodeJS.ProcessEnv): Promise<string | null> {
  if (name === '' || name.includes('/') || name.includes('\\')) return null
  const path = (env ?? (await commandEnvironment()))['PATH'] ?? ''
  for (const folder of path.split(delimiter)) {
    if (!folder || !isAbsolute(folder)) continue
    const candidate = join(folder, name)
    if (await isExecutableFile(candidate)) return candidate
  }
  return null
}

async function isExecutableFile(path: string): Promise<boolean> {
  try {
    await access(path, constants.X_OK)
    return (await stat(path)).isFile()
  } catch {
    return false
  }
}

export const REQUIRED_TOOLS = ['claude', 'gh', 'git'] as const
export type ToolName = (typeof REQUIRED_TOOLS)[number]

export interface ToolVersion {
  name: ToolName
  /** Where it runs from, or null when it is not installed. */
  path: string | null
  /** The version number it reports, or null when it could not be read. */
  version: string | null
  /** What went wrong, when `version` is null. */
  error?: string
}

/** Finds `claude`, `gh` and `git` and asks each for its version. */
export async function versions(env?: NodeJS.ProcessEnv): Promise<ToolVersion[]> {
  return Promise.all(REQUIRED_TOOLS.map((name) => toolVersion(name, env)))
}

async function toolVersion(name: ToolName, env?: NodeJS.ProcessEnv): Promise<ToolVersion> {
  const environment = env ?? (await commandEnvironment())
  const path = await which(name, environment)
  if (!path) {
    return { name, path: null, version: null, error: `${name} is not installed or not on the PATH` }
  }
  try {
    const { stdout } = await runWithEnvironment(path, ['--version'], environment, {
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
  const firstLine = output.trim().split('\n')[0] ?? ''
  return /\d+\.\d+(?:\.\d+)?/.exec(firstLine)?.[0] ?? null
}
