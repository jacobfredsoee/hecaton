// Each test runs many git commands, so it takes the longer timeout of the git
// tag, which says why in vitest.config.mts (#177).
// @module-tag git

import { mkdirSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import {
  createRepoWithOrigin,
  git,
  tempFolder,
  type RepoWithOrigin
} from '../../../test/helpers/git'
import { trialMerge } from './trial-merge'

let base: { path: string; cleanup(): void }
let origin: RepoWithOrigin
/** Another clone, where a pull request's branch is made and pushed, as a team would. */
let author: string
/** A team's checkout of the repo, with work of its own not committed. */
let checkout: string

function write(folder: string, file: string, content: string): void {
  mkdirSync(dirname(join(folder, file)), { recursive: true })
  writeFileSync(join(folder, file), content)
}

/** Commits files on main in the author's clone and pushes them, as the starting point. */
function onMain(files: Record<string, string>): void {
  git(author, 'checkout', '--quiet', 'main')
  git(author, 'pull', '--quiet', 'origin', 'main')
  for (const [file, content] of Object.entries(files)) write(author, file, content)
  git(author, 'add', '.')
  git(author, 'commit', '--quiet', '-m', 'On main')
  git(author, 'push', '--quiet', 'origin', 'main')
}

/** A pull request's branch off main with these changes, pushed to origin: its head commit. */
function pullRequest(branch: string, files: Record<string, string>): string {
  git(author, 'checkout', '--quiet', '-b', branch, 'main')
  for (const [file, content] of Object.entries(files)) write(author, file, content)
  git(author, 'add', '.')
  git(author, 'commit', '--quiet', '-m', `On ${branch}`)
  git(author, 'push', '--quiet', 'origin', branch)
  return git(author, 'rev-parse', 'HEAD')
}

/** What the repo's own folder and the team's checkout look like. */
function state(): string[] {
  return [origin.work, checkout].flatMap((folder) => [
    git(folder, 'status', '--porcelain'),
    git(folder, 'rev-parse', 'HEAD'),
    git(folder, 'rev-parse', '--abbrev-ref', 'HEAD')
  ])
}

beforeEach(() => {
  base = tempFolder('hecaton-trial-merge-')
  origin = createRepoWithOrigin(base.path)
  author = join(base.path, 'author')
  git(base.path, 'clone', '--quiet', origin.origin, author)
  onMain({ 'docs/wiki/pairs.md': 'Pairs\n', 'src/team.ts': 'export const a = 1\n' })
  git(origin.work, 'pull', '--quiet', 'origin', 'main')
  checkout = join(base.path, 'checkout')
  git(origin.work, 'worktree', 'add', '--quiet', '-b', 'hecaton/3-x', checkout)
  write(checkout, 'src/team.ts', 'export const a = 2 // not committed\n')
  write(checkout, 'notes.txt', 'untracked\n')
})
afterEach(() => base.cleanup())

describe('trialMerge (#218)', () => {
  it('names the conflicting files for a conflict in a wiki page, in code, and in both', async () => {
    const wiki = pullRequest('wiki', { 'docs/wiki/pairs.md': 'Pairs, by the librarian\n' })
    const code = pullRequest('code', { 'src/team.ts': 'export const a = 3\n' })
    const both = pullRequest('both', {
      'docs/wiki/pairs.md': 'Pairs, by the librarian\n',
      'src/team.ts': 'export const a = 3\n'
    })
    // The default branch moves on in the same lines.
    onMain({ 'docs/wiki/pairs.md': 'Pairs, on main\n', 'src/team.ts': 'export const a = 4\n' })
    const before = state()

    expect(await trialMerge(origin.work, 'main', wiki)).toEqual({ files: ['docs/wiki/pairs.md'] })
    expect(await trialMerge(origin.work, 'main', code)).toEqual({ files: ['src/team.ts'] })
    expect(await trialMerge(origin.work, 'main', both)).toEqual({
      files: ['docs/wiki/pairs.md', 'src/team.ts']
    })
    // No working copy and no index changed: not the repo's own, not the team's.
    expect(state()).toEqual(before)
  })

  it('names none for a clean merge', async () => {
    const clean = pullRequest('clean', { 'src/other.ts': 'export const b = 1\n' })
    onMain({ 'src/team.ts': 'export const a = 4\n' })
    const before = state()
    expect(await trialMerge(origin.work, 'main', clean)).toEqual({ files: [] })
    expect(state()).toEqual(before)
  })

  it('fetches the head first, so a commit pushed since the last fetch is found', async () => {
    const wiki = pullRequest('later', { 'docs/wiki/pairs.md': 'Pairs, by the librarian\n' })
    onMain({ 'docs/wiki/pairs.md': 'Pairs, on main\n' })
    // The repo's own folder has not fetched it yet.
    expect(() => git(origin.work, 'cat-file', '-e', `${wiki}^{commit}`)).toThrow()
    expect(await trialMerge(origin.work, 'main', wiki)).toEqual({ files: ['docs/wiki/pairs.md'] })
  })

  it('says why when it cannot be done', async () => {
    const missing = '0123456789abcdef0123456789abcdef01234567'
    expect(await trialMerge(origin.work, 'main', missing)).toEqual({
      error: `The commit ${missing} is not in the repo after the fetch.`
    })
    // Nothing that is not a commit id reaches git.
    expect(await trialMerge(origin.work, 'main', '--output=x')).toEqual({
      error: '--output=x is not a commit id.'
    })
    const head = pullRequest('fine', { 'src/other.ts': 'x\n' })
    const gone = await trialMerge(origin.work, 'no-such-branch', head)
    expect(gone).toMatchObject({ error: expect.stringContaining('git merge-tree') })
    const nowhere = await trialMerge(join(base.path, 'nowhere'), 'main', head)
    expect(nowhere).toMatchObject({ error: expect.stringContaining('nowhere') })
  })
})
