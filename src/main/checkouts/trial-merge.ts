// The trial merge (#218, docs/wiki/checkout-slots.md): which files a pull
// request's head conflicts in with the default branch on origin. It runs in the
// repo's own folder, never in a team's checkout, and changes no working copy
// and no index: `git merge-tree --write-tree` only writes objects into the
// repo's object store. It needs git 2.38 or newer.

import { CommandError, run } from '../platform/exec'
import { errorMessage } from '../../shared/errors'

/** The files a trial merge found in conflict (none for a clean merge), or why it could not be done. */
export type TrialMerge = { files: string[] } | { error: string }

/** A full commit id, as GitHub gives the head of a pull request. */
const COMMIT = /^(?:[0-9a-f]{40}|[0-9a-f]{64})$/i

/**
 * Fetches from origin in the repo's folder, then merges `head` with the
 * default branch on origin on trial. `head` and the branch's name go to git
 * as arguments, never through a shell.
 */
export async function trialMerge(
  repoPath: string,
  defaultBranch: string,
  head: string
): Promise<TrialMerge> {
  if (!COMMIT.test(head)) return { error: `${head} is not a commit id.` }
  try {
    await run('git', ['fetch', '--quiet', 'origin'], { cwd: repoPath, timeoutMs: 120_000 })
    const known = await run('git', ['cat-file', '-e', `${head}^{commit}`], {
      cwd: repoPath,
      okExitCodes: [0, 1, 128]
    })
    if (known.code !== 0) return { error: `The commit ${head} is not in the repo after the fetch.` }
    // The merged tree's id, then each conflicting file, separated by NUL. It
    // exits with 1 when there is a conflict.
    const { stdout } = await run(
      'git',
      [
        'merge-tree',
        '--write-tree',
        '--name-only',
        '-z',
        '--no-messages',
        `origin/${defaultBranch}`,
        head
      ],
      { cwd: repoPath, okExitCodes: [0, 1] }
    )
    const [tree, ...files] = stdout.split('\0')
    if (!tree || !COMMIT.test(tree)) {
      return { error: `git merge-tree gave no merged tree: ${stdout.trim() || 'no output'}.` }
    }
    return { files: [...new Set(files.filter((file) => file !== ''))] }
  } catch (error) {
    if (error instanceof CommandError) {
      const stderr = error.details.stderr?.trim().split('\n')[0] ?? ''
      return { error: stderr ? `${error.message}: ${stderr}` : error.message }
    }
    return { error: errorMessage(error) }
  }
}
