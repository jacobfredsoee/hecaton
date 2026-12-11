// Finding the repos in a project's base folder: design section 7.

import { lstat, readdir, stat } from 'node:fs/promises'
import { basename, join } from 'node:path'
import { CommandError, run } from '../platform/exec'
import type { Repo, UnusableRepo } from '../../shared/projects'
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
  for (const result of await Promise.all(candidates.map(readRepo))) {
    if ('reason' in result) unusable.push(result)
    else repos.push(result)
  }
  return { repos, unusable }
}

async function readRepo(path: string): Promise<Repo | UnusableRepo> {
  const folder = basename(path)
  const origin = await git(path, ['remote', 'get-url', 'origin'])
  if (origin === null) {
    return { path, folder, reason: 'It has no origin remote' }
  }
  const remote = parseGitHubRemote(origin)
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
  try {
    const { stdout } = await run('git', args, { cwd, timeoutMs: 15_000 })
    return stdout.trim()
  } catch (error) {
    if (error instanceof CommandError && error.kind === 'exited') return null
    throw error
  }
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
