// Parsers for what the `claude` command prints. Pure, so they are unit tested
// on sample output. Formats verified in docs/wiki/claude-code-sessions.md.

import type { SessionInfo } from './runner'

// eslint-disable-next-line no-control-regex -- terminal escape codes
const ESCAPES = /\x1b\[[0-9;?]*[A-Za-z]|\x1b\][^\x07]*\x07/g

/**
 * The id and name from `claude --bg` output: `backgrounded · <id> · <name>`.
 * Without a prompt the line ends in a note: `<name> (idle — send a prompt to start)`.
 */
export function parseStartOutput(output: string): { id: string; name: string } | null {
  const match = /backgrounded\s+·\s+([0-9a-f]{8})\s+·\s+(\S+)/m.exec(output.replace(ESCAPES, ''))
  return match ? { id: match[1] ?? '', name: match[2] ?? '' } : null
}

/** The folder from Claude Code's "Workspace not trusted" refusal, or null. */
export function parseNotTrusted(output: string): string | null {
  const match = /Workspace not trusted\.\s+Run `?claude`? in (.+?) once and accept/s.exec(
    output.replace(ESCAPES, '')
  )
  return match ? (match[1] ?? '').trim() : null
}

/**
 * The background sessions in `claude agents --json` output: a JSON array.
 * Interactive sessions have no id and are left out. Fields the app does not
 * know are ignored; values it does not know are kept as they are.
 */
export function parseAgentsJson(output: string): SessionInfo[] {
  const parsed: unknown = JSON.parse(output)
  if (!Array.isArray(parsed)) {
    throw new Error('claude agents --json did not print a JSON array')
  }
  const sessions: SessionInfo[] = []
  for (const entry of parsed) {
    if (typeof entry !== 'object' || entry === null) continue
    const record = entry as Record<string, unknown>
    const id = text(record['id'])
    if (!id) continue
    sessions.push({
      id,
      name: text(record['name']) ?? '',
      kind: text(record['kind']) ?? '',
      status: text(record['status']),
      state: text(record['state']),
      waitingFor: text(record['waitingFor']),
      // Not in the listing: the runner reads it for a failed session (#574).
      failure: null,
      cwd: text(record['cwd']) ?? '',
      sessionId: text(record['sessionId']) ?? '',
      startedAt: time(record['startedAt']),
      pid: typeof record['pid'] === 'number' ? record['pid'] : null
    })
  }
  return sessions
}

/**
 * The session a background session was copied from, by its session id, from
 * its job state, `~/.claude/jobs/<id>/state.json`: `copiedFromSessionId`,
 * which a copy started with --resume keeps until its first message (#573).
 * Null when it names none. Throws for text that is not a JSON object, and for
 * a value that is not text, so that a job state the app does not understand
 * never reads as one with no source.
 */
export function parseCopiedFrom(stateJson: string): string | null {
  const parsed: unknown = JSON.parse(stateJson)
  if (typeof parsed !== 'object' || parsed === null || Array.isArray(parsed)) {
    throw new Error('The job state is not a JSON object')
  }
  const source = (parsed as Record<string, unknown>)['copiedFromSessionId']
  if (source === undefined || source === null) return null
  if (typeof source !== 'string') {
    throw new Error(`The job state's copiedFromSessionId is not text: ${JSON.stringify(source)}`)
  }
  return source
}

/**
 * Why Claude Code could not start a session, from its job state,
 * `~/.claude/jobs/<id>/state.json` (#574): its `detail`, when its `state` is
 * `failed`. Null for a job state that does not say it failed, or that is not
 * what it should be. The reason is only ever shown as text.
 */
export function parseFailure(stateJson: string): string | null {
  let parsed: unknown
  try {
    parsed = JSON.parse(stateJson)
  } catch {
    return null
  }
  if (typeof parsed !== 'object' || parsed === null || Array.isArray(parsed)) return null
  const record = parsed as Record<string, unknown>
  if (record['state'] !== 'failed') return null
  const detail = record['detail']
  return typeof detail === 'string' && detail.trim() !== '' ? detail.trim() : null
}

/** A string as is, any other present value as its JSON, and null for nothing. */
function text(value: unknown): string | null {
  if (value === undefined || value === null) return null
  return typeof value === 'string' ? value : JSON.stringify(value)
}

function time(value: unknown): number | null {
  if (typeof value === 'number' && Number.isFinite(value)) return value
  if (typeof value === 'string') {
    const parsed = Date.parse(value)
    return Number.isNaN(parsed) ? null : parsed
  }
  return null
}

// Terminal escape codes: CSI, OSC, a character set, and any other ESC pair.
const ALL_ESCAPES =
  // eslint-disable-next-line no-control-regex -- terminal escape codes
  /\x1b\[[0-?]*[ -/]*[@-~]|\x1b\][^\x07\x1b]*(?:\x07|\x1b\\)?|\x1b[()][0-9A-Za-z]|\x1b[0-~]/g
// eslint-disable-next-line no-control-regex -- control characters other than a tab and a new line
const CONTROLS = /[\x00-\x08\x0b-\x1f\x7f]/g

/**
 * The text of `claude logs <id>` output, a session's recent terminal output
 * (docs/wiki/claude-code-sessions.md), with its escape codes taken out (#305).
 * A carriage return starts a new line, and other control characters go.
 */
export function logsText(output: string): string {
  return output.replace(ALL_ESCAPES, '').replace(/\r\n?/g, '\n').replace(CONTROLS, '')
}
