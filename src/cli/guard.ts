// hecaton-guard: keeps a team's agents in their checkout (#300,
// docs/wiki/security.md). Claude Code runs it as a PreToolUse hook before
// each Edit, Write and NotebookEdit, with the tool call as JSON on standard
// input. An edit outside the team's checkout, the temp folder and ~/.claude is
// refused with its reason, never turned into a permission prompt, and written
// to the team's event log for the timeline. Every other edit it leaves alone,
// to the session's permission mode. When it cannot tell, it refuses: exit 2
// blocks the edit and shows the message to the agent.

import { closeSync, constants, openSync, readFileSync, realpathSync, writeSync } from 'node:fs'
import { homedir, tmpdir } from 'node:os'
import { join } from 'node:path'
import type { AppEventLine } from '../shared/events'
import { parseOrExit } from './command'
import { GUARD_USAGE, parseGuardArgs } from './guard-args'
import { editOf, guardDecision, type RealPath } from './guard-decision'

const realPath: RealPath = (path) => {
  try {
    return realpathSync.native(path)
  } catch {
    return null
  }
}

function main(argv: string[]): number {
  const parsed = parseOrExit(argv, {
    name: 'hecaton-guard',
    usage: GUARD_USAGE,
    parse: parseGuardArgs
  })
  if (typeof parsed === 'number') return parsed

  let input: unknown
  try {
    input = JSON.parse(readFileSync(0, 'utf8'))
  } catch {
    process.stderr.write('hecaton-guard: the tool call on standard input is not JSON.\n')
    return 2
  }
  const edit = editOf(input)
  if ('error' in edit) {
    process.stderr.write(`hecaton-guard: ${edit.error}\n`)
    return 2
  }
  const decision = guardDecision(
    edit,
    { checkout: parsed.checkout, temp: [tmpdir(), '/tmp'], claude: join(homedir(), '.claude') },
    realPath
  )
  // Nothing printed: the session goes on as it would with no guard.
  if (decision.allowed) return 0

  const answer = {
    hookSpecificOutput: {
      hookEventName: 'PreToolUse',
      permissionDecision: 'deny',
      permissionDecisionReason: decision.reason
    }
  }
  process.stdout.write(`${JSON.stringify(answer)}\n`)
  blocked(parsed.log, parsed.agent, decision.path)
  return 0
}

/**
 * Writes the refused edit to the team's event log, as the app's line under
 * its agent, for the timeline. One write in append mode, as the report
 * command's. The edit is refused whether or not this works.
 */
function blocked(log: string, agent: string, path: string): void {
  const line: AppEventLine = {
    agent,
    path,
    time: new Date().toISOString(),
    by: 'app',
    type: 'edit-blocked'
  }
  let fd: number | undefined
  try {
    fd = openSync(log, constants.O_WRONLY | constants.O_APPEND | constants.O_CREAT, 0o600)
    writeSync(fd, `${JSON.stringify(line)}\n`)
  } catch (error) {
    process.stderr.write(`hecaton-guard: could not write to ${log}: ${String(error)}\n`)
  } finally {
    if (fd !== undefined) closeSync(fd)
  }
}

process.exitCode = main(process.argv.slice(2))
