// The temporary repositories in a test run started by git. `git bisect run`,
// `git rebase --exec` and hooks export GIT_DIR to what they run, and a git call
// that gets it acts on that repository, wherever it runs (#508).
// Each test runs many git commands, so it takes the longer timeout of the git
// tag, which says why in vitest.config.mts (#177).
// @module-tag git

import { existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { createRepo, createRepoWithOrigin, git, gitFolder, tempFolder } from './git'

let base: { path: string; cleanup(): void }
/** The repository the run was started in, as the checkout a bisect runs in. */
let outer: string

/** What a git call that took the outer repository for its own would change. */
function outerState(): { config: string; head: string; refs: string } {
  return {
    config: readFileSync(join(outer, '.git', 'config'), 'utf8'),
    head: readFileSync(join(outer, '.git', 'HEAD'), 'utf8'),
    refs: git(outer, 'for-each-ref', '--format=%(refname) %(objectname)')
  }
}

beforeEach(() => {
  base = tempFolder('hecaton-git-')
  outer = createRepo(join(base.path, 'outer'), { commit: true })
  process.env['GIT_DIR'] = join(outer, '.git')
})

afterEach(() => {
  // As the run had it: its global setup drops GIT_DIR.
  delete process.env['GIT_DIR']
  base.cleanup()
})

describe('a test run started by git, with GIT_DIR set', () => {
  it('createRepo makes a repository of its own and leaves the outer one as it was', () => {
    const was = outerState()
    const path = createRepo(join(base.path, 'repo'), {
      origin: 'https://example.com/o/repo.git',
      remoteBranches: ['main'],
      originHead: 'main'
    })

    expect(gitFolder(git(path, 'rev-parse', '--absolute-git-dir'))).toBe(join(path, '.git'))
    expect(git(path, 'config', '--get', 'core.bare')).toBe('false')
    expect(git(path, 'remote', 'get-url', 'origin')).toBe('https://example.com/o/repo.git')
    expect(git(path, 'symbolic-ref', 'refs/remotes/origin/HEAD')).toBe('refs/remotes/origin/main')
    expect(outerState()).toEqual(was)
  })

  it('createRepoWithOrigin makes its own repositories and leaves the outer one as it was', () => {
    const was = outerState()
    const repo = createRepoWithOrigin(base.path)
    repo.pushToOrigin('notes.txt', 'later\n')

    expect(git(repo.origin, 'rev-parse', '--is-bare-repository')).toBe('true')
    expect(git(repo.origin, 'log', '--format=%s', 'main')).toBe('Change notes.txt\nFirst commit')
    expect(gitFolder(git(repo.work, 'rev-parse', '--absolute-git-dir'))).toBe(
      join(repo.work, '.git')
    )
    expect(existsSync(join(repo.work, 'README.md'))).toBe(true)
    expect(git(repo.work, 'remote', 'get-url', 'origin')).toBe(repo.origin)
    expect(outerState()).toEqual(was)
  })
})
