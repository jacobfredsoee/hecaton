// The app's version, worked out from git when the app is built (#142,
// docs/wiki/stack-and-tooling.md).
//
//   node scripts/version.mjs            prints the version of this repo
//   node scripts/version.mjs <folder>   prints the version of the repo in <folder>
//
// package.json holds the base version, such as 1.0.0. A commit on main gets the
// base plus the number of commits on main's first-parent history since the
// commit that last changed the version in package.json: the commit that sets
// 1.0.0 is 1.0.0, the next merge 1.0.1. Anything else (a branch, a worktree, a
// run from source with changes) gets the version of the newest commit on main
// in its history, then -dev. Where git or its history is not there (a shallow
// checkout, a folder that is not a repo), it is the base from package.json,
// then -dev.
//
// It runs at build time, in the build tooling, never in the app, so it runs git
// itself, with an argument array.

import { execFileSync } from 'node:child_process'
import { readFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const REPO_ROOT = fileURLToPath(new URL('..', import.meta.url))

/** The refs that are "main", the first one that exists wins. */
const MAIN_REFS = ['refs/remotes/origin/main', 'refs/heads/main']

/**
 * The version line of package.json, for `git log -G`. Only the top-level field,
 * indented by two spaces as Prettier writes it, so a `"version"` key nested
 * deeper does not count as a change of the version.
 */
const VERSION_LINE = '^  "version":'

/**
 * What git says about a build, or null when git or its history is not there.
 * @typedef {object} GitFacts
 * @property {string} base The version in package.json at the newest commit on main in HEAD's history.
 * @property {number} count Commits on main's first-parent history from the one that set `base` to that commit.
 * @property {boolean} onMain Whether the build is that commit, with no changes to tracked files.
 */

/**
 * The version for a build: a pure function of the base in package.json and what git says.
 * @param {string} packageVersion The version in the package.json being built.
 * @param {GitFacts | null} git
 * @returns {string}
 */
export function versionFrom(packageVersion, git) {
  if (!git) return `${bump(packageVersion, 0)}-dev`
  const version = bump(git.base, git.count)
  return git.onMain ? version : `${version}-dev`
}

/**
 * The version of the repo in `folder`. Never fails for want of git: it falls
 * back to the base in package.json, then -dev.
 * @param {string} [folder] The repo's root folder, where package.json is. Defaults to this repo.
 * @returns {string}
 */
export function appVersion(folder = REPO_ROOT) {
  const { version } = JSON.parse(readFileSync(join(folder, 'package.json'), 'utf8'))
  let git = null
  try {
    git = gitFacts(folder)
  } catch {
    // No git, not a repo, no common history with main: the fallback.
  }
  return versionFrom(version, git)
}

/**
 * @param {string} folder
 * @returns {GitFacts | null}
 */
function gitFacts(folder) {
  const git = (...args) =>
    execFileSync('git', args, {
      cwd: folder,
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'ignore']
    }).trim()

  // A shallow checkout, as in CI, has too little history to count.
  if (git('rev-parse', '--is-shallow-repository') !== 'false') return null
  const main = MAIN_REFS.find((ref) => {
    try {
      git('rev-parse', '--verify', '--quiet', `${ref}^{commit}`)
      return true
    } catch {
      return false
    }
  })
  if (!main) return null

  const head = git('rev-parse', 'HEAD')
  // The newest commit on main in HEAD's history. It is HEAD itself on main.
  const fork = git('merge-base', 'HEAD', main)
  const baseCommit = git(
    'log',
    '-1',
    '--first-parent',
    '--format=%H',
    `-G${VERSION_LINE}`,
    fork,
    '--',
    'package.json'
  )
  if (!baseCommit) return null
  const count = Number(git('rev-list', '--count', '--first-parent', `${baseCommit}..${fork}`))
  const base = JSON.parse(git('show', `${fork}:./package.json`)).version
  const changed = git('status', '--porcelain', '--untracked-files=no') !== ''
  return { base, count, onMain: fork === head && !changed }
}

/**
 * `major.minor.patch` with `count` added to the patch.
 * @param {string} version
 * @param {number} count
 * @returns {string}
 */
function bump(version, count) {
  const match = /^(\d+)\.(\d+)\.(\d+)$/.exec(String(version))
  if (!match) {
    throw new Error(
      `The version in package.json must be major.minor.patch, such as 1.0.0: ${version}`
    )
  }
  return `${match[1]}.${match[2]}.${Number(match[3]) + count}`
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const folder = process.argv[2] ? resolve(process.argv[2]) : REPO_ROOT
  process.stdout.write(`${appVersion(folder)}\n`)
}
