// The app's version from git (#142): scripts/version.mjs against temporary
// repositories made here.
//
// Each test runs many git commands, so it takes the longer timeout of the git
// tag, which says why in vitest.config.mts (#177).
// @module-tag git

import { spawnSync } from 'node:child_process'
import { mkdirSync, writeFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { appVersion, versionFrom } from '../scripts/version.mjs'
import { createRepo, git, tempFolder } from './helpers/git'

const SCRIPT = resolve(__dirname, '../scripts/version.mjs')

let folder: { path: string; cleanup(): void }
let repo: string
let merges = 0

beforeEach(() => {
  folder = tempFolder('hecaton-version-')
  repo = join(folder.path, 'repo')
  merges = 0
})

afterEach(() => folder.cleanup())

/** package.json as Prettier writes it: two spaces, a newline at the end. */
function writePackage(dir: string, version: string, extra: Record<string, unknown> = {}): void {
  const json = { name: 'app', version, private: true, ...extra }
  writeFileSync(join(dir, 'package.json'), `${JSON.stringify(json, null, 2)}\n`)
}

function commitPackage(version: string, extra: Record<string, unknown> = {}): void {
  writePackage(repo, version, extra)
  git(repo, 'add', 'package.json')
  git(repo, 'commit', '--quiet', '-m', `chore: version ${version}`)
}

/** Squash merges land on main as one commit each. */
function merge(count = 1): void {
  for (let i = 0; i < count; i++) {
    merges++
    writeFileSync(join(repo, `change-${merges}.txt`), `${merges}\n`)
    git(repo, 'add', '.')
    git(repo, 'commit', '--quiet', '-m', `feat: change ${merges} (#${merges})`)
  }
}

/** A repo whose main went 0.0.0, a merge, then the base 1.0.0, as this repo does. */
function repoAtBase(): void {
  createRepo(repo)
  commitPackage('0.0.0')
  merge()
  commitPackage('1.0.0')
}

describe('the version of a commit on main', () => {
  it('is the base right after the commit that set it', () => {
    repoAtBase()
    expect(appVersion(repo)).toBe('1.0.0')
  })

  it('goes up by one on every merge', () => {
    repoAtBase()
    merge(3)
    expect(appVersion(repo)).toBe('1.0.3')
  })

  it('starts again from a new base', () => {
    repoAtBase()
    merge(3)
    commitPackage('1.1.0')
    expect(appVersion(repo)).toBe('1.1.0')
    merge()
    expect(appVersion(repo)).toBe('1.1.1')
  })

  it('counts from the commit that added package.json, if the version never changed since', () => {
    createRepo(repo)
    commitPackage('1.0.0')
    merge(2)
    expect(appVersion(repo)).toBe('1.0.2')
  })

  it('does not take a "version" nested deeper in package.json for the version', () => {
    repoAtBase()
    merge()
    commitPackage('1.0.0', { config: { version: '7' } })
    expect(appVersion(repo)).toBe('1.0.2')
  })

  it('is the same in a full clone checked out at origin/main, as the install script builds it', () => {
    repoAtBase()
    merge(3)
    const clone = join(folder.path, 'clone')
    git(folder.path, 'clone', '--quiet', repo, clone)
    git(clone, 'checkout', '--quiet', '--detach', 'origin/main')
    expect(appVersion(clone)).toBe('1.0.3')
  })
})

describe('the version of a build that is not a commit on main', () => {
  it('is the newest commit on main in its history, then -dev, on a branch', () => {
    repoAtBase()
    merge(3)
    git(repo, 'checkout', '--quiet', '-b', 'feature')
    writeFileSync(join(repo, 'feature.txt'), 'new\n')
    git(repo, 'add', '.')
    git(repo, 'commit', '--quiet', '-m', 'feat: a feature')
    expect(appVersion(repo)).toBe('1.0.3-dev')
  })

  it('follows main once main is merged into the branch', () => {
    repoAtBase()
    git(repo, 'checkout', '--quiet', '-b', 'feature')
    writeFileSync(join(repo, 'feature.txt'), 'new\n')
    git(repo, 'add', '.')
    git(repo, 'commit', '--quiet', '-m', 'feat: a feature')
    git(repo, 'checkout', '--quiet', 'main')
    merge(2)
    git(repo, 'checkout', '--quiet', 'feature')
    expect(appVersion(repo)).toBe('1.0.0-dev')
    git(repo, 'merge', '--quiet', '--no-edit', 'main')
    expect(appVersion(repo)).toBe('1.0.2-dev')
  })

  it("keeps main's version when the branch changes the base", () => {
    repoAtBase()
    merge(3)
    git(repo, 'checkout', '--quiet', '-b', 'bump')
    commitPackage('1.1.0')
    expect(appVersion(repo)).toBe('1.0.3-dev')
  })

  it('is -dev on main with changes to tracked files, but not for new untracked files', () => {
    repoAtBase()
    merge(3)
    writeFileSync(join(repo, 'untracked.txt'), 'notes\n')
    expect(appVersion(repo)).toBe('1.0.3')
    writeFileSync(join(repo, 'change-1.txt'), 'edited\n')
    expect(appVersion(repo)).toBe('1.0.3-dev')
  })

  it('prefers origin/main to a local main', () => {
    repoAtBase()
    merge(3)
    const clone = join(folder.path, 'clone')
    git(folder.path, 'clone', '--quiet', repo, clone)
    // A local commit on the clone's main that origin does not have.
    writeFileSync(join(clone, 'local.txt'), 'local\n')
    git(clone, 'add', '.')
    git(clone, 'commit', '--quiet', '-m', 'feat: not pushed')
    expect(appVersion(clone)).toBe('1.0.3-dev')
  })
})

describe('the version without git history', () => {
  it('is the base in package.json, then -dev, in a folder that is not a repo', () => {
    mkdirSync(repo)
    writePackage(repo, '1.0.0')
    expect(appVersion(repo)).toBe('1.0.0-dev')
  })

  it('is the base, then -dev, in a shallow checkout such as CI makes', () => {
    repoAtBase()
    merge(3)
    const shallow = join(folder.path, 'shallow')
    git(folder.path, 'clone', '--quiet', '--depth=1', `file://${repo}`, shallow)
    expect(appVersion(shallow)).toBe('1.0.0-dev')
  })

  it('is the base, then -dev, in a repo with no main', () => {
    createRepo(repo)
    commitPackage('1.0.0')
    git(repo, 'branch', '--quiet', '-m', 'main', 'trunk')
    expect(appVersion(repo)).toBe('1.0.0-dev')
  })
})

describe('the script run as a command', () => {
  function run(dir: string): { stdout: string; stderr: string; status: number | null } {
    const { stdout, stderr, status } = spawnSync(process.execPath, [SCRIPT, dir], {
      encoding: 'utf8'
    })
    return { stdout, stderr, status }
  }

  it('prints the version and nothing else', () => {
    repoAtBase()
    merge(2)
    expect(run(repo)).toEqual({ stdout: '1.0.2\n', stderr: '', status: 0 })
  })

  it('prints the fallback and nothing else where there is no git history', () => {
    mkdirSync(repo)
    writePackage(repo, '1.0.0')
    expect(run(repo)).toEqual({ stdout: '1.0.0-dev\n', stderr: '', status: 0 })
  })
})

describe('versionFrom', () => {
  it('adds the count to the base patch', () => {
    expect(versionFrom('9.9.9', { base: '1.2.5', count: 3, onMain: true })).toBe('1.2.8')
  })

  it('marks a build off main with -dev', () => {
    expect(versionFrom('9.9.9', { base: '1.0.0', count: 12, onMain: false })).toBe('1.0.12-dev')
  })

  it('uses the base from package.json with -dev without git', () => {
    expect(versionFrom('1.0.0', null)).toBe('1.0.0-dev')
  })

  it('refuses a base that is not major.minor.patch', () => {
    expect(() => versionFrom('1.0', null)).toThrow(/major\.minor\.patch/)
    expect(() => versionFrom('1.0.0-beta', null)).toThrow(/major\.minor\.patch/)
  })
})
