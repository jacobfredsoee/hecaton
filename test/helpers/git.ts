// Temporary git repositories for tests.

import { execFileSync } from 'node:child_process'
import { mkdirSync, mkdtempSync, realpathSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'

/**
 * The variables that tell git where the repository is. `git bisect run`,
 * `git rebase --exec` and hooks export GIT_DIR to what they run, and a git call
 * that gets it acts on that repository wherever it runs: a test's `git init`
 * then made the checkout that started the run a bare repository (#508).
 */
export const GIT_REPO_VARIABLES = [
  'GIT_DIR',
  'GIT_WORK_TREE',
  'GIT_INDEX_FILE',
  'GIT_COMMON_DIR',
  'GIT_OBJECT_DIRECTORY',
  'GIT_ALTERNATE_OBJECT_DIRECTORIES'
] as const

/** `env` without the variables that tell git where the repository is, as in a terminal. */
export function withoutGitRepo(env: NodeJS.ProcessEnv): NodeJS.ProcessEnv {
  const rest = { ...env }
  for (const name of GIT_REPO_VARIABLES) delete rest[name]
  return rest
}

/**
 * Runs git in a folder, with no user or system config, on the repository the
 * folder is in, also in a test run started by git (#508).
 */
export function git(cwd: string, ...args: string[]): string {
  return execFileSync('git', args, {
    cwd,
    encoding: 'utf8',
    env: {
      ...withoutGitRepo(process.env),
      GIT_CONFIG_GLOBAL: '/dev/null',
      GIT_CONFIG_NOSYSTEM: '1',
      GIT_AUTHOR_NAME: 'Test',
      GIT_AUTHOR_EMAIL: 'test@example.com',
      GIT_COMMITTER_NAME: 'Test',
      GIT_COMMITTER_EMAIL: 'test@example.com'
    }
  }).trim()
}

/** A folder git printed, as the system writes it: git prints `/` on Windows too (#582). */
export function gitFolder(printed: string): string {
  return resolve(printed)
}

/** A temporary folder that is removed by `cleanup`. */
export function tempFolder(prefix = 'hecaton-'): { path: string; cleanup(): void } {
  const path = realpathSync(mkdtempSync(join(tmpdir(), prefix)))
  return { path, cleanup: () => rmSync(path, { recursive: true, force: true, maxRetries: 5 }) }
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

/**
 * Checks files out as they were committed. Git for Windows turns
 * `core.autocrlf` on for the whole system, and the app's own git calls read
 * that, so without this they would give a test CRLF (#582).
 */
const AS_COMMITTED = ['core.autocrlf', 'false'] as const

/** Creates a git repository at `path`. */
export function createRepo(path: string, options: RepoOptions = {}): string {
  mkdirSync(path, { recursive: true })
  git(path, 'init', '--quiet', '--initial-branch=main')
  git(path, 'config', ...AS_COMMITTED)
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

export interface RepoWithOrigin {
  /** The working repo, a clone of origin, with origin/HEAD set. */
  work: string
  /** A local bare repository standing in for GitHub. */
  origin: string
  /** Pushes a new commit to origin's default branch, as another person would. */
  pushToOrigin(file: string, content: string): void
}

/**
 * A repo whose origin is a local bare repository, with a first commit on main
 * that ignores `*.log`.
 */
export function createRepoWithOrigin(base: string): RepoWithOrigin {
  const origin = join(base, 'origin.git')
  const seed = join(base, 'seed')
  const work = join(base, 'work')
  git(base, 'init', '--quiet', '--bare', '--initial-branch=main', origin)
  createRepo(seed)
  writeFileSync(join(seed, '.gitignore'), '*.log\n')
  writeFileSync(join(seed, 'README.md'), '# Test\n')
  git(seed, 'add', '.')
  git(seed, 'commit', '--quiet', '-m', 'First commit')
  git(seed, 'remote', 'add', 'origin', origin)
  git(seed, 'push', '--quiet', 'origin', 'main')
  git(base, 'clone', '--quiet', '--config', AS_COMMITTED.join('='), origin, work)
  return {
    work,
    origin,
    pushToOrigin: (file, content) => {
      writeFileSync(join(seed, file), content)
      git(seed, 'add', file)
      git(seed, 'commit', '--quiet', '-m', `Change ${file}`)
      git(seed, 'push', '--quiet', 'origin', 'main')
    }
  }
}

/**
 * Makes `work` name GitHub as its origin while it fetches from the local bare
 * repository `bare`, so the app runs real git with no network. The app reads
 * the origin with `git config --get remote.origin.url`, which is the GitHub
 * URL, before any `insteadOf` rewriting; git itself then rewrites that URL to
 * `bare` when it fetches or pushes.
 */
export function useGitHubOrigin(work: string, bare: string, url: string): void {
  git(work, 'remote', 'set-url', 'origin', url)
  git(work, 'config', `url.${bare}.insteadOf`, url)
}
