// Temporary git repositories for tests.

import { execFileSync } from 'node:child_process'
import { mkdirSync, mkdtempSync, realpathSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

/** Runs git in a folder, with no user or system config. */
export function git(cwd: string, ...args: string[]): string {
  return execFileSync('git', args, {
    cwd,
    encoding: 'utf8',
    env: {
      ...process.env,
      GIT_CONFIG_GLOBAL: '/dev/null',
      GIT_CONFIG_NOSYSTEM: '1',
      GIT_AUTHOR_NAME: 'Test',
      GIT_AUTHOR_EMAIL: 'test@example.com',
      GIT_COMMITTER_NAME: 'Test',
      GIT_COMMITTER_EMAIL: 'test@example.com'
    }
  }).trim()
}

/** A temporary folder that is removed by `cleanup`. */
export function tempFolder(prefix = 'hecaton-'): { path: string; cleanup(): void } {
  const path = realpathSync(mkdtempSync(join(tmpdir(), prefix)))
  return { path, cleanup: () => rmSync(path, { recursive: true, force: true }) }
}

export interface RepoOptions {
  /** The origin URL. Omit for a repo without an origin. */
  origin?: string
  /** The branch origin/HEAD points to. Omit to leave it unset. */
  originHead?: string
  /** Remote branches to create, as if fetched. */
  remoteBranches?: string[]
  /** Make one commit, so worktrees can be added. */
  commit?: boolean
}

/** Creates a git repository at `path`. */
export function createRepo(path: string, options: RepoOptions = {}): string {
  mkdirSync(path, { recursive: true })
  git(path, 'init', '--quiet', '--initial-branch=main')
  if (options.commit || options.remoteBranches?.length) {
    git(path, 'commit', '--quiet', '--allow-empty', '-m', 'init')
  }
  if (options.origin) git(path, 'remote', 'add', 'origin', options.origin)
  for (const branch of options.remoteBranches ?? []) {
    git(path, 'update-ref', `refs/remotes/origin/${branch}`, 'HEAD')
  }
  if (options.originHead) {
    git(
      path,
      'symbolic-ref',
      'refs/remotes/origin/HEAD',
      `refs/remotes/origin/${options.originHead}`
    )
  }
  return path
}
