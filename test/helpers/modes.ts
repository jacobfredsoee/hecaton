// Permission bits in tests (#463).

import { statSync } from 'node:fs'
import { expect } from 'vitest'

/**
 * Expects `path` to have the permission bits `mode`, such as 0o600 for a file
 * only you can read and write. Not on Windows, which has no permission bits:
 * its mode says only whether a file is read-only, so it says nothing about
 * who can read it (#460).
 */
export function expectMode(path: string, mode: number): void {
  if (process.platform === 'win32') return
  expect(statSync(path).mode & 0o777).toBe(mode)
}
