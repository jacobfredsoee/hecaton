// The environment commands run with. An app started from the Dock does not get
// the PATH of your shell, so tools installed with Homebrew or mise would not be
// found. At startup the app asks your login shell for its environment once, and
// every command runs with it. Windows has no login shell: there the app's own
// environment is used, with one path variable named PATH.

import { homedir, userInfo } from 'node:os'
import { basename, join, posix, win32 } from 'node:path'
import { CommandError, runWithEnvironment } from './exec'
import { errorMessage } from '../../shared/errors'

export interface ResolvedEnvironment {
  env: NodeJS.ProcessEnv
  /** Where `env` came from: the login shell, or the fallback folders. */
  source: 'login-shell' | 'fallback'
  shell: string
  /** Why the login shell was not used, when `source` is `fallback`. */
  reason?: string
}

export interface ResolveOptions {
  /** The login shell. Defaults to `$SHELL`, then the user's account shell, then zsh. */
  shell?: string
  /** The environment the app started with. */
  baseEnv?: NodeJS.ProcessEnv
  /** A Node-compatible executable used to print the shell's environment. */
  nodeExecutable?: string
  timeoutMs?: number
  homeDir?: string
  platform?: NodeJS.Platform
}

const DEFAULT_TIMEOUT_MS = 10_000
const MARKER = '__HECATON_ENV_7f3a__'

/**
 * The folders put in front of PATH when the login shell cannot be asked, and
 * on Windows: where Claude Code's native installer, GitHub CLI and Git for
 * Windows put their programs.
 */
export function fallbackFolders(
  homeDir: string,
  platform: NodeJS.Platform = process.platform
): string[] {
  if (platform === 'win32') {
    return [
      win32.join(homeDir, '.local', 'bin'),
      'C:\\Program Files\\GitHub CLI',
      'C:\\Program Files\\Git\\cmd'
    ]
  }
  return ['/opt/homebrew/bin', '/usr/local/bin', join(homeDir, '.local', 'bin')]
}

/**
 * Asks the login shell for its environment. Never throws: if the shell fails,
 * hangs or prints nothing usable, it falls back to the app's own environment
 * with the usual tool folders in front of PATH.
 */
export async function resolveLoginEnvironment(
  options: ResolveOptions = {}
): Promise<ResolvedEnvironment> {
  const baseEnv = options.baseEnv ?? process.env
  const platform = options.platform ?? process.platform
  const shell = options.shell ?? defaultShell(baseEnv)
  const homeDir = options.homeDir ?? homedir()

  const fallback = (reason: string): ResolvedEnvironment => ({
    env: withFallbackPath(baseEnv, homeDir, platform),
    source: 'fallback',
    shell,
    reason
  })

  if (platform === 'win32') return fallback('Windows has no login shell')

  const nodeExecutable = options.nodeExecutable ?? process.execPath
  if (/['\\]/.test(nodeExecutable)) {
    return fallback(`cannot quote the executable path ${nodeExecutable}`)
  }

  // A fixed command, built only from the app's own executable path. Single
  // quotes mean the same in zsh, bash and fish when the text has no ' or \.
  const script = `process.stdout.write(${JSON.stringify(MARKER)}+JSON.stringify(process.env)+${JSON.stringify(MARKER)})`
  const command = `'${nodeExecutable}' -e '${script}'`

  try {
    const { stdout } = await runWithEnvironment(
      shell,
      ['-l', '-i', '-c', command],
      { ...baseEnv, ELECTRON_RUN_AS_NODE: '1' },
      { timeoutMs: options.timeoutMs ?? DEFAULT_TIMEOUT_MS, cwd: homeDir }
    )
    const env = parseMarkedEnvironment(stdout)
    if (!env) {
      return fallback(`${basename(shell)} printed no environment`)
    }
    return { env, source: 'login-shell', shell }
  } catch (error) {
    // A config whose last line fails makes the shell exit non-zero after it
    // printed the environment. That environment is still good.
    if (error instanceof CommandError && error.kind === 'exited') {
      const env = parseMarkedEnvironment(error.details.stdout ?? '')
      if (env) return { env, source: 'login-shell', shell }
    }
    // Only the message: the error's stdout may hold the full environment, tokens included.
    return fallback(errorMessage(error))
  }
}

/** Reads the environment printed between the markers, ignoring anything around it. */
export function parseMarkedEnvironment(output: string): NodeJS.ProcessEnv | undefined {
  const start = output.indexOf(MARKER)
  const end = output.indexOf(MARKER, start + MARKER.length)
  if (start === -1 || end === -1) return undefined
  let parsed: unknown
  try {
    parsed = JSON.parse(output.slice(start + MARKER.length, end))
  } catch {
    return undefined
  }
  if (typeof parsed !== 'object' || parsed === null || Array.isArray(parsed)) return undefined
  const env: NodeJS.ProcessEnv = {}
  for (const [name, value] of Object.entries(parsed)) {
    if (typeof value === 'string') env[name] = value
  }
  // Set only for printing the environment, and shell bookkeeping.
  for (const name of ['ELECTRON_RUN_AS_NODE', 'SHLVL', '_', 'OLDPWD', 'PWD']) {
    delete env[name]
  }
  return typeof env['PATH'] === 'string' ? env : undefined
}

/**
 * The base environment with the fallback folders in front of PATH, without
 * repeats. On Windows every spelling of the path variable, such as `Path`,
 * becomes the one `PATH`, with the folders of each.
 */
export function withFallbackPath(
  baseEnv: NodeJS.ProcessEnv,
  homeDir: string,
  platform: NodeJS.Platform = process.platform
): NodeJS.ProcessEnv {
  const folders = [...fallbackFolders(homeDir, platform), ...pathFolders(baseEnv, platform)]
  const env = { ...baseEnv }
  if (platform === 'win32') {
    for (const name of spellings(env, 'PATH')) delete env[name]
  }
  return { ...env, PATH: [...new Set(folders)].join(pathDelimiter(platform)) }
}

/**
 * The folders on the path variable of `env`, in order. On Windows, where
 * variable names ignore letter case, every spelling of it counts, in the order
 * `env` holds them.
 */
export function pathFolders(
  env: NodeJS.ProcessEnv,
  platform: NodeJS.Platform = process.platform
): string[] {
  const names = platform === 'win32' ? spellings(env, 'PATH') : ['PATH']
  return names.flatMap((name) => (env[name] ?? '').split(pathDelimiter(platform))).filter(Boolean)
}

/** The value of the variable `name` in `env`, in any letter case on Windows. */
export function environmentVariable(
  env: NodeJS.ProcessEnv,
  name: string,
  platform: NodeJS.Platform = process.platform
): string | undefined {
  return platform === 'win32' ? env[spellings(env, name)[0] ?? name] : env[name]
}

/** The names in `env` that are `name` in some letter case. */
function spellings(env: NodeJS.ProcessEnv, name: string): string[] {
  const upper = name.toUpperCase()
  return Object.keys(env).filter((key) => key.toUpperCase() === upper)
}

function pathDelimiter(platform: NodeJS.Platform): string {
  return platform === 'win32' ? win32.delimiter : posix.delimiter
}

function defaultShell(baseEnv: NodeJS.ProcessEnv): string {
  if (baseEnv['SHELL']) return baseEnv['SHELL']
  try {
    const { shell } = userInfo()
    if (shell) return shell
  } catch {
    // No account entry. Use the macOS default.
  }
  return '/bin/zsh'
}

let resolution: Promise<ResolvedEnvironment> | undefined

/** Starts resolving the command environment. Call once at startup. */
export function startResolvingEnvironment(options?: ResolveOptions): Promise<ResolvedEnvironment> {
  resolution = resolveLoginEnvironment(options)
  return resolution
}

/** Where the command environment came from, without its values. */
export async function environmentStatus(): Promise<{
  source: ResolvedEnvironment['source']
  shell: string
  reason?: string
}> {
  if (!resolution) return { source: 'fallback', shell: '', reason: 'not resolved yet' }
  const { source, shell, reason } = await resolution
  return reason === undefined ? { source, shell } : { source, shell, reason }
}

/** The environment commands run with. Waits for the startup resolution if it is still running. */
export async function commandEnvironment(): Promise<NodeJS.ProcessEnv> {
  return resolution ? (await resolution).env : process.env
}
