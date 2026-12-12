// Types for scripts/version.mjs, which the build config and the tests import.

/** What git says about a build. */
export interface GitFacts {
  /** The version in package.json at the newest commit on main in HEAD's history. */
  base: string
  /** Commits on main's first-parent history from the one that set `base` to that commit. */
  count: number
  /** Whether the build is that commit, with no changes to tracked files. */
  onMain: boolean
}

/** The version for a build: a pure function of the base in package.json and what git says. */
export function versionFrom(packageVersion: string, git: GitFacts | null): string

/** The version of the repo in `folder` (default: this repo). Falls back to the base, then -dev. */
export function appVersion(folder?: string): string
