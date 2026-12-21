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
      cwd: text(record['cwd']) ?? '',
      sessionId: text(record['sessionId']) ?? '',
      startedAt: time(record['startedAt']),
      pid: typeof record['pid'] === 'number' ? record['pid'] : null
    })
  }
  return sessions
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
