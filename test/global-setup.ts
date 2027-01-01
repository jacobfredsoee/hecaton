// The global setup of both test runs, `npm run test` and `npm run e2e` (#333).
// It removes the temporary folders that runs which were cut short left behind,
// gives this run a temp folder of its own, and fails the run when a test
// leaves a folder in it. It also drops the variables that tell git where the
// repository is, which a run started by git has (#508).

import { lstatSync, mkdtempSync, readdirSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { GIT_REPO_VARIABLES } from './helpers/git'

/** Every temporary folder a test makes has a name that starts with this. */
export const TEST_FOLDER_PREFIX = 'hecaton-'

/** No run lasts a day, so a test folder older than that is no running test's. */
export const STALE_AFTER_MS = 24 * 60 * 60 * 1000

/**
 * The variables `os.tmpdir()` and the programs a test starts read the temp
 * folder from: TMPDIR on macOS and Linux, TEMP and TMP on Windows, which does
 * not read TMPDIR (#582).
 */
export const TEMP_VARIABLES: readonly string[] =
  process.platform === 'win32' ? ['TMPDIR', 'TEMP', 'TMP'] : ['TMPDIR']

/** Points every temp folder variable at `folder`. Returns what puts them back. */
export function useTempFolder(folder: string): () => void {
  const before = TEMP_VARIABLES.map((name) => [name, process.env[name]] as const)
  for (const name of TEMP_VARIABLES) process.env[name] = folder
  return () => {
    for (const [name, value] of before) {
      if (value === undefined) delete process.env[name]
      else process.env[name] = value
    }
  }
}

export interface TempEntry {
  name: string
  folder: boolean
  /** When the entry last changed, which is never before it was made. */
  modifiedMs: number
}

/**
 * The test folders no run can still be using: those that last changed more
 * than a day before `now`. A newer one may be another run's, such as another
 * team's on the same Mac, so it is left alone.
 */
export function staleFolders(entries: TempEntry[], now: number): string[] {
  return entries
    .filter(
      (entry) =>
        entry.folder &&
        entry.name.startsWith(TEST_FOLDER_PREFIX) &&
        now - entry.modifiedMs > STALE_AFTER_MS
    )
    .map((entry) => entry.name)
}

/** The entries directly in `folder` named as a test folder is, files among them. */
export function testFolders(folder: string): TempEntry[] {
  const entries: TempEntry[] = []
  for (const name of readdirSync(folder)) {
    if (!name.startsWith(TEST_FOLDER_PREFIX)) continue
    try {
      const stats = lstatSync(join(folder, name))
      entries.push({ name, folder: stats.isDirectory(), modifiedMs: stats.mtimeMs })
    } catch {
      // Another run removed it meanwhile.
    }
  }
  return entries
}

/** Removes the stale test folders in `temp`. One that cannot be removed is left. */
export function removeStaleFolders(temp: string, now: number): void {
  for (const name of staleFolders(testFolders(temp), now)) {
    try {
      rmSync(join(temp, name), { recursive: true, force: true, maxRetries: 5 })
    } catch {
      // Another user's, or another run removes it at the same time.
    }
  }
}

/**
 * The folders a run left behind, counted by the prefix their test gave them,
 * such as `hecaton-h-* (110)`. `mkdtemp` adds six characters to the prefix.
 */
export function leftBehind(names: string[]): string {
  const counts = new Map<string, number>()
  for (const name of [...names].sort()) {
    const prefix = `${name.slice(0, -6)}*`
    counts.set(prefix, (counts.get(prefix) ?? 0) + 1)
  }
  return [...counts].map(([prefix, count]) => `${prefix} (${count})`).join(', ')
}

/**
 * Starts a run: removes the stale test folders in the temp folder, and makes
 * the run a temp folder of its own, which every test, fake and launched app
 * of the run gets as `TMPDIR`, or `TEMP` on Windows, so what the run makes is
 * told apart from what other runs on the same computer make. Returns the
 * teardown, which removes the run's folder and throws when a test left a
 * folder in it.
 *
 * A run started by `git bisect run`, `git rebase --exec` or a hook has
 * GIT_DIR, and every git call of the code under test, such as a worktree
 * `SlotManager` adds, would act on that repository. The run drops it and the
 * other variables that say where the repository is, for good (#508).
 */
export default function globalSetup(): () => void {
  for (const name of GIT_REPO_VARIABLES) delete process.env[name]
  const temp = tmpdir()
  removeStaleFolders(temp, Date.now())
  const run = mkdtempSync(join(temp, `${TEST_FOLDER_PREFIX}run-`))
  const restore = useTempFolder(run)
  return () => {
    restore()
    const left = testFolders(run)
      .filter((entry) => entry.folder)
      .map((entry) => entry.name)
    rmSync(run, { recursive: true, force: true, maxRetries: 5 })
    if (left.length > 0) {
      throw new Error(
        `The tests left temporary folders behind: ${leftBehind(left)}. Remove each one ` +
          'where the test or helper that made it ends, also when the test fails, as an ' +
          'afterEach does (#333). A test that failed may have left its own.'
      )
    }
  }
}
