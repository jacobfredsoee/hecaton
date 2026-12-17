// The agent commands, for the tests that run them or read what they parse.

import { join, resolve } from 'node:path'
import { build } from 'vite'
import { tempFolder } from './git'

const root = resolve(__dirname, '..', '..')

/**
 * Builds the commands with Vite, as `vite.cli.config.mts` says, into a
 * temporary folder: `report.cjs`, `request.cjs` and the others are in `path`.
 * Call it in a `beforeAll` with a long timeout, and `cleanup()` in `afterAll`.
 */
export async function buildCommands(): Promise<{ path: string; cleanup(): void }> {
  const out = tempFolder('hecaton-cli-')
  await build({
    configFile: join(root, 'vite.cli.config.mts'),
    root,
    logLevel: 'silent',
    build: { outDir: out.path }
  })
  return out
}

/** What a parser returned, when it had to succeed: throws the parser's message when it did not. */
export function parsed<T extends object>(result: T | { error: string }): T {
  if ('error' in result) throw new Error(result.error)
  return result
}

/** The message of what a parser refused: throws when it accepted. */
export function parseError(result: object): string {
  if (!('error' in result)) throw new Error('expected an error')
  return String(result.error)
}
