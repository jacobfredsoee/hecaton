// Whether `gh` is signed in, for the environment check when a project opens.

import { CommandError, run } from '../platform/exec'

export async function ghSignedIn(): Promise<{ ok: true } | { ok: false; reason: string }> {
  try {
    await run('gh', ['auth', 'status'], { timeoutMs: 15_000 })
    return { ok: true }
  } catch (error) {
    if (error instanceof CommandError && error.kind === 'not-found') {
      return { ok: false, reason: 'gh is not installed or not on the PATH.' }
    }
    return { ok: false, reason: 'gh is not signed in. Run gh auth login in a terminal.' }
  }
}
