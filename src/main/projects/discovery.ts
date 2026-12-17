// Finding the repos in a project's base folder: docs/wiki/projects-and-repos.md.

import { lstat, readdir, stat } from 'node:fs/promises'
import { basename, join } from 'node:path'
import { CommandError, run } from '../platform/exec'
import type { Repo, UnusableRepo } from '../../shared/projects'
import { errorMessage } from '../../shared/errors'
import { parseGitHubRemote } from './remote'

export type { Repo, UnusableRepo }

export interface Discovery {
  repos: Repo[]
  unusable: UnusableRepo[]
}

/**
 * The base folder is the only repo when it is a git repository. Otherwise every
 * direct child folder that is a git repository is a repo. A child whose `.git`
 * is a file is a linked worktree and is not a repo of its own.
 */
export async function discoverRepos(baseFolder: string): Promise<Discovery> {
  if (!(await isDirectory(baseFolder))) {
    return {
      repos: [],
      unusable: [
        { path: baseFolder, folder: basename(baseFolder), reason: 'The folder does not exist' }
      ]
    }
  }

  const candidates: string[] = []
  const unusable: UnusableRepo[] = []
  if ((await gitEntry(baseFolder)) !== 'none') {
    candidates.push(baseFolder)
  } else {
    const entries = await readdir(baseFolder, { withFileTypes: true })
    for (const entry of entries.sort((a, b) => a.name.localeCompare(b.name))) {
      if (!entry.isDirectory()) continue
      const path = join(baseFolder, entry.name)
      const kind = await gitEntry(path)
      if (kind === 'directory') candidates.push(path)
      else if (kind === 'file') {
        unusable.push({
          path,
          folder: entry.name,
          reason: 'A linked worktree, not a repository of its own'
        })
      }
    }
  }

  const repos: Repo[] = []
  for (const result of await mapLimit(candidates, GIT_PROCESSES_AT_ONCE, readRepoSafely)) {
    if ('reason' in result) unusable.push(result)
    else repos.push(result)
  }
  return { repos, unusable }
}

/** How many repos are read at once. A folder of hundreds of repos must not start hundreds of gits. */
const GIT_PROCESSES_AT_ONCE = 8

/** Reads one repo. Whatever goes wrong, it is that repo that is unusable, not the discovery. */
async function readRepoSafely(path: string): Promise<Repo | UnusableRepo> {
  try {
    return await readRepo(path)
  } catch (error) {
    const message = errorMessage(error)
    return { path, folder: basename(path), reason: firstLine(message) }
  }
}

async function readRepo(path: string): Promise<Repo | UnusableRepo> {
  const folder = basename(path)
  // The URL as configured, before any url.<base>.insteadOf rewriting, which is
  // what names the GitHub repository. Rewriting only changes how git reaches it.
  const configured = await gitResult(path, ['config', '--get', 'remote.origin.url'])
  if (configured.ok && parseGitHubRemote(configured.stdout).ok) {
    return readGitHubRepo(path, folder, configured.stdout)
  }
  const origin = await gitResult(path, ['remote', 'get-url', 'origin'])
  if (!origin.ok) {
    // "No such remote" is the usual case. Others, such as git refusing a repo
    // owned by another user, are shown as git says them.
    const reason = /no such remote/i.test(origin.stderr)
      ? 'It has no origin remote'
      : `git: ${firstLine(origin.stderr) || 'could not read the origin remote'}`
    return { path, folder, reason }
  }
  return readGitHubRepo(path, folder, origin.stdout)
}

async function readGitHubRepo(
  path: string,
  folder: string,
  url: string
): Promise<Repo | UnusableRepo> {
  const remote = parseGitHubRemote(url)
  if (!remote.ok) {
    return { path, folder, reason: remote.reason }
  }
  const defaultBranch = await readDefaultBranch(path)
  if (!defaultBranch) {
    return {
      path,
      folder,
      reason:
        'Its default branch is unknown. Run `git remote set-head origin --auto` in it, then rescan.'
    }
  }
  return { path, folder, owner: remote.owner, name: remote.name, defaultBranch }
}

/** The branch origin/HEAD points to, or else origin/main or origin/master if one exists. */
async function readDefaultBranch(path: string): Promise<string | null> {
  const head = await git(path, ['symbolic-ref', '--quiet', '--short', 'refs/remotes/origin/HEAD'])
  if (head?.startsWith('origin/')) return head.slice('origin/'.length)
  for (const branch of ['main', 'master']) {
    const exists = await git(path, [
      'rev-parse',
      '--verify',
      '--quiet',
      `refs/remotes/origin/${branch}`
    ])
    if (exists !== null) return branch
  }
  return null
}

/** Runs git in the folder. Returns trimmed stdout, or null when git says no. */
async function git(cwd: string, args: string[]): Promise<string | null> {
  const result = await gitResult(cwd, args)
  return result.ok ? result.stdout : null
}

/** Runs git in the folder. A non-zero exit is an answer; anything else is thrown. */
async function gitResult(
  cwd: string,
  args: string[]
): Promise<{ ok: true; stdout: string } | { ok: false; stderr: string }> {
  try {
    const { stdout } = await run('git', args, { cwd, timeoutMs: 15_000 })
    return { ok: true, stdout: stdout.trim() }
  } catch (error) {
    if (error instanceof CommandError && error.kind === 'exited') {
      return { ok: false, stderr: error.details.stderr?.trim() ?? '' }
    }
    throw error
  }
}

function firstLine(text: string): string {
  return text.trim().split('\n')[0]?.trim() ?? ''
}

/** Like Promise.all over `items`, with at most `limit` running at once. Keeps the order. */
export async function mapLimit<T, R>(
  items: readonly T[],
  limit: number,
  fn: (item: T) => Promise<R>
): Promise<R[]> {
  const results: R[] = new Array<R>(items.length)
  let next = 0
  const worker = async (): Promise<void> => {
    while (next < items.length) {
      const index = next++
      results[index] = await fn(items[index] as T)
    }
  }
  await Promise.all(Array.from({ length: Math.min(limit, items.length) }, worker))
  return results
}

async function gitEntry(folder: string): Promise<'directory' | 'file' | 'none'> {
  try {
    const entry = await lstat(join(folder, '.git'))
    if (entry.isDirectory()) return 'directory'
    if (entry.isFile()) return 'file'
    return 'none'
  } catch {
    return 'none'
  }
}

async function isDirectory(path: string): Promise<boolean> {
  try {
    return (await stat(path)).isDirectory()
  } catch {
    return false
  }
}
