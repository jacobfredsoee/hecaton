// Whether `gh` is signed in, for the environment check when a project opens.

import { CommandError, run } from '../platform/exec'
import { notInstalled } from '../platform/tools'

export async function ghSignedIn(): Promise<{ ok: true } | { ok: false; reason: string }> {
  try {
    // Only github.com: a stale login to another host must not count against it.
    await run('gh', ['auth', 'status', '--hostname', 'github.com'], { timeoutMs: 15_000 })
    return { ok: true }
  } catch (error) {
    if (error instanceof CommandError && error.kind === 'not-found') {
      return { ok: false, reason: notInstalled('gh') }
    }
    return { ok: false, reason: 'gh is not signed in. Run gh auth login in a terminal.' }
  }
}
