// Runs the built guard command (#300) as Claude Code runs a PreToolUse hook:
// the tool call as JSON on standard input, the answer on standard output.

import { spawnSync } from 'node:child_process'
import { existsSync, mkdirSync, readFileSync, realpathSync, symlinkSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { parseEventLog } from '../src/main/events/log'
import { buildCommands } from './helpers/cli'
import { tempFolder } from './helpers/git'
import { expectMode } from './helpers/modes'

let out: { path: string; cleanup(): void }
let folder: { path: string; cleanup(): void }
let script: string
let checkout: string
let logs: string

beforeAll(async () => {
  out = await buildCommands()
  script = join(out.path, 'guard.cjs')
  folder = tempFolder('hecaton-guard-')
  checkout = join(realpathSync(folder.path), 'checkout')
  logs = join(realpathSync(folder.path), 'events')
  mkdirSync(join(checkout, 'src'), { recursive: true })
  mkdirSync(logs)
  // A link in the checkout to a folder outside it, outside the temp folders
  // too. Not on Windows, where a link needs an administrator or developer mode.
  if (process.platform !== 'win32') symlinkSync('/usr', join(checkout, 'system'))
}, 60_000)

afterAll(() => {
  out?.cleanup()
  folder?.cleanup()
})

/** A file outside the checkout and the temp folders, as the system writes it. */
const OUTSIDE = resolve('/usr/hecaton-guard-test.txt')

/** Runs the guard on a Write of `path`, as Claude Code would. */
function guard(path: string, log: string, input?: string) {
  const call = { cwd: checkout, tool_name: 'Write', tool_input: { file_path: path, content: 'x' } }
  return spawnSync(
    process.execPath,
    [script, '--log', log, '--agent', 'worker-1', '--checkout', checkout],
    { input: input ?? JSON.stringify(call), encoding: 'utf8' }
  )
}

const agents = { 'worker-1': { role: 'worker', token: '0123456789abcdef', step: 'build' as const } }

describe('hecaton-guard, built', () => {
  it('says nothing to an edit inside the checkout, and writes nothing', () => {
    const log = join(logs, 'inside.jsonl')
    const run = guard(join(checkout, 'src', 'main.ts'), log)
    expect(run.status).toBe(0)
    expect(run.stdout).toBe('')
    expect(existsSync(log)).toBe(false)
  })

  it("refuses an edit outside the checkout with its reason, and writes the app's line under the agent", () => {
    const log = join(logs, 'outside.jsonl')
    const run = guard(OUTSIDE, log)
    expect(run.status).toBe(0)
    expect(JSON.parse(run.stdout)).toEqual({
      hookSpecificOutput: {
        hookEventName: 'PreToolUse',
        permissionDecision: 'deny',
        permissionDecisionReason: `Hecaton keeps this team's agents in their checkout. ${OUTSIDE} is outside ${checkout}. Edit only inside ${checkout}, or ask a question if the change belongs elsewhere.`
      }
    })
    const { events, badLines } = parseEventLog(readFileSync(log, 'utf8'), agents)
    expect(badLines).toBe(0)
    expect(events).toEqual([
      {
        kind: 'app',
        line: {
          agent: 'worker-1',
          path: OUTSIDE,
          time: expect.any(String),
          by: 'app',
          type: 'edit-blocked'
        }
      }
    ])
    expectMode(log, 0o600)
  })

  // The link is made only on macOS and Linux.
  it.skipIf(process.platform === 'win32')(
    'refuses an edit through a link out of the checkout, and names the path the link leads to',
    () => {
      const log = join(logs, 'link.jsonl')
      const run = guard(join(checkout, 'system', 'notes.txt'), log)
      expect(JSON.parse(run.stdout).hookSpecificOutput.permissionDecisionReason).toContain(
        '/usr/notes.txt is outside'
      )
    }
  )

  it('still refuses when the log cannot be written', () => {
    const run = guard(OUTSIDE, join(logs, 'missing', 'pair-1.jsonl'))
    expect(run.status).toBe(0)
    expect(JSON.parse(run.stdout).hookSpecificOutput.permissionDecision).toBe('deny')
    expect(run.stderr).toContain('hecaton-guard: could not write to')
  })

  it('blocks the edit with exit 2 when it cannot read the tool call', () => {
    const log = join(logs, 'unreadable.jsonl')
    const run = guard('', log, 'not json')
    expect(run.status).toBe(2)
    expect(run.stderr).toBe('hecaton-guard: the tool call on standard input is not JSON.\n')
    const noPath = guard('', log, JSON.stringify({ cwd: checkout, tool_input: {} }))
    expect(noPath.status).toBe(2)
    expect(noPath.stderr).toBe(
      'hecaton-guard: The tool call names no file_path or notebook_path.\n'
    )
    expect(existsSync(log)).toBe(false)
  })
})
