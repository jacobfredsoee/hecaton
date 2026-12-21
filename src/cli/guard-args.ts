// Parsing and checking the guard command's arguments (#300). Pure, so every
// rule is unit tested. The app writes them into a session's settings, so a
// mistake here is the app's: the guard then refuses the edit.

import { isAbsolute } from 'node:path'
import { NAME } from '../shared/events'
import { readFlags } from './command'

export interface ParsedGuard {
  /** The team's event log, where a refused edit is written for the timeline. */
  log: string
  /** The agent whose edits are guarded. */
  agent: string
  /** The team's checkout, or null for a team with none. */
  checkout: string | null
}

export const GUARD_USAGE = `Usage: hecaton-guard --log <path> --agent <id> [--checkout <path>]
Claude Code runs it before each Edit, Write and NotebookEdit of a team's agent,
with the tool call as JSON on standard input. It refuses an edit outside the
team's checkout, the temp folder and ~/.claude, and leaves every other edit to
the session's permission mode.`

/** Checks the arguments. Returns them, or a message that says what is wrong. */
export function parseGuardArgs(argv: readonly string[]): ParsedGuard | { error: string } {
  const read = readFlags(argv, ['log', 'agent', 'checkout'])
  if ('error' in read) return read
  const { values, positionals } = read
  if (positionals.length > 0) {
    return { error: `Unexpected argument ${JSON.stringify(positionals[0])}.` }
  }
  const log = values.get('log')
  const agent = values.get('agent')
  const checkout = values.get('checkout') ?? null
  if (!log) return { error: '--log is required.' }
  if (!agent) return { error: '--agent is required.' }
  if (!isAbsolute(log)) return { error: `--log must be an absolute path, not "${log}".` }
  if (!NAME.test(agent)) {
    return { error: `--agent must be lower-case letters, digits and dashes, not "${agent}".` }
  }
  if (checkout !== null && !isAbsolute(checkout)) {
    return { error: `--checkout must be an absolute path, not "${checkout}".` }
  }
  return { log, agent, checkout }
}
