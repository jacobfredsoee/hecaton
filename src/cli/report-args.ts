// Parsing and checking the report command's arguments. Pure, so every rule is
// unit tested. Messages say what to fix, because an agent reads them.

import nodePath, { type PlatformPath } from 'node:path'
import {
  AGENT_EVENT_TYPES,
  MAX_LINE_TEXT,
  NAME,
  REQUIRED_FIELDS,
  type AgentEventLine,
  type AgentEventType,
  type ReportField
} from '../shared/events'
import { readFlags } from './command'

export interface ParsedReport {
  log: string
  line: Omit<AgentEventLine, 'time'>
}

const FLAGS = [
  'log',
  'agent',
  'role',
  'token',
  'pr',
  'sha',
  'verdict',
  'question',
  'reason'
] as const

export const USAGE = `Usage: hecaton-report <type> [--pr <n>] [--sha <sha>] [--verdict approve|request-changes]
                     [--question "<one line>"] [--reason "<one line>"]
                     --log <path> --agent <id> --role <role> --token <token>
Types: ${AGENT_EVENT_TYPES.join(', ')}`

/** The four flags every agent command takes: the report command's, and the request command's (#208). */
export interface AgentIdentity {
  log: string
  agent: string
  role: string
  token: string
}

/**
 * Checks the four flags every agent command takes. `paths` are the system's
 * path functions, `node:path`; a test passes `win32` or `posix` to check the
 * rule of another system (#563).
 */
export function checkIdentity(
  values: ReadonlyMap<string, string>,
  paths: PlatformPath = nodePath
): AgentIdentity | { error: string } {
  for (const flag of ['log', 'agent', 'role', 'token'] as const) {
    if (!values.get(flag)) return { error: `--${flag} is required.` }
  }
  const log = values.get('log') ?? ''
  const agent = values.get('agent') ?? ''
  const role = values.get('role') ?? ''
  const token = values.get('token') ?? ''
  if (!paths.isAbsolute(log)) return { error: `--log must be an absolute path, not "${log}".` }
  if (!NAME.test(agent))
    return { error: `--agent must be lower-case letters, digits and dashes, not "${agent}".` }
  if (!NAME.test(role))
    return { error: `--role must be lower-case letters, digits and dashes, not "${role}".` }
  if (!/^[A-Za-z0-9_-]{8,128}$/.test(token))
    return { error: '--token is not a valid token. Copy it exactly from your brief.' }
  return { log, agent, role, token }
}

/** Checks the arguments. Returns the report, or a message that says what to fix. */
export function parseReportArgs(argv: readonly string[]): ParsedReport | { error: string } {
  const read = readFlags(argv, FLAGS)
  if ('error' in read) return read
  const { values, positionals } = read

  if (positionals.length === 0)
    return { error: `Give an event type first. Types: ${AGENT_EVENT_TYPES.join(', ')}.` }
  if (positionals.length > 1) {
    return {
      error: `Give exactly one event type, not ${positionals.map((p) => JSON.stringify(p)).join(' ')}. Put text in quotes.`
    }
  }
  const type = positionals[0] ?? ''
  if (!(AGENT_EVENT_TYPES as readonly string[]).includes(type)) {
    return { error: `Unknown event type "${type}". Types: ${AGENT_EVENT_TYPES.join(', ')}.` }
  }
  const eventType = type as AgentEventType

  const identity = checkIdentity(values)
  if ('error' in identity) return identity
  const { log, agent, role, token } = identity

  const required = REQUIRED_FIELDS[eventType]
  for (const field of [
    'pr',
    'sha',
    'verdict',
    'question',
    'reason'
  ] as const satisfies readonly ReportField[]) {
    const given = values.has(field)
    if (required.includes(field) && !given) return { error: `${eventType} needs --${field}.` }
    if (!required.includes(field) && given) {
      return { error: `${eventType} does not take --${field}.` }
    }
  }

  const line: ParsedReport['line'] = { agent, role, type: eventType, token }
  const pr = values.get('pr')
  if (pr !== undefined) {
    if (!/^[1-9]\d{0,8}$/.test(pr))
      return { error: `--pr must be a pull request number, not "${pr}".` }
    line.pr = Number(pr)
  }
  const sha = values.get('sha')
  if (sha !== undefined) {
    if (!/^[0-9a-f]{7,40}$/.test(sha))
      return { error: `--sha must be a commit hash (7 to 40 hex characters), not "${sha}".` }
    line.sha = sha
  }
  const verdict = values.get('verdict')
  if (verdict !== undefined) {
    if (verdict !== 'approve' && verdict !== 'request-changes') {
      return { error: `--verdict must be approve or request-changes, not "${verdict}".` }
    }
    line.verdict = verdict
  }
  for (const field of ['question', 'reason'] as const) {
    const text = values.get(field)
    if (text === undefined) continue
    const problem = checkLineText(text)
    if (problem) return { error: `--${field} ${problem}` }
    line[field] = text.trim()
  }
  return { log, line }
}

function checkLineText(text: string): string | null {
  if (text.trim() === '') return 'must not be empty.'
  if (/[\r\n]/.test(text)) return 'must be a single line.'
  if (text.length > MAX_LINE_TEXT)
    return `must be at most ${MAX_LINE_TEXT} characters, not ${text.length}.`
  return null
}
