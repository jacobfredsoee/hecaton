// Reading, following and writing a team's event log: docs/wiki/event-log.md.
// One log per team; every agent in the team writes to it with the report
// command, and the app writes its own events.

import { open, stat } from 'node:fs/promises'
import { watch, type FSWatcher } from 'node:fs'
import { z } from 'zod'
import { EFFORT_LEVELS } from '../../shared/effort'
import {
  AGENT_EVENT_TYPES,
  APP_EVENT_TYPES,
  ONLY_AT_STEP,
  PR_REPORTER_EVENT_TYPES,
  REQUEST_KINDS,
  REQUEST_STEPS,
  type AgentEventLine,
  type AppEventLine,
  type AppEventType
} from '../../shared/events'
import { appendPrivateFile } from '../platform/files'
import type { Step } from '../roles/format'

/** The agents of a team, as the team record lists them. */
export interface TeamAgents {
  [agentId: string]: {
    role: string
    token: string
    /**
     * This agent's role's step (a role fact). Only an agent at review may
     * report a verdict (#198), and only one at before that it planned (#205).
     */
    step: Step | null
  }
}

export type RejectReason = 'unknown-agent' | 'wrong-token' | 'wrong-role' | 'not-allowed'

export type TeamEvent =
  | { kind: 'agent'; line: Omit<AgentEventLine, 'token'>; rejected: RejectReason | null }
  | { kind: 'app'; line: AppEventLine }

/**
 * A team's events in the order they happened, as a copy (#261). Lines can be
 * in the log out of order: the time each was made decides, and lines with the
 * same time keep their order in the log, since the sort is stable.
 */
export function inTimeOrder(events: readonly TeamEvent[]): TeamEvent[] {
  return [...events].sort((a, b) => a.line.time.localeCompare(b.line.time))
}

/**
 * What the reader has learnt from the lines it read so far (#215): the agent
 * that reported the pull request, by the first accepted `pr-opened`. Only that
 * agent may report `signed-off`.
 */
export interface LogState {
  prReporter: string | null
}

export interface ParsedLog {
  events: TeamEvent[]
  /** Lines that were not a valid event. They are skipped, never fatal. */
  badLines: number
}

const agentLineSchema = z.object({
  time: z.string(),
  agent: z.string(),
  role: z.string(),
  // A report, or a request (#208).
  type: z.enum([...AGENT_EVENT_TYPES, 'request']),
  pr: z.number().int().positive().optional(),
  sha: z.string().optional(),
  verdict: z.enum(['approve', 'request-changes']).optional(),
  question: z.string().optional(),
  reason: z.string().optional(),
  request: z.enum(REQUEST_KINDS).optional(),
  step: z.enum(REQUEST_STEPS).optional(),
  // An answer (#209): the agent it is for, and its text.
  to: z.string().optional(),
  text: z.string().optional(),
  // A choice (#432). The app checks the model when it answers, as it checks
  // an answer's text.
  model: z.string().optional(),
  effort: z.enum(EFFORT_LEVELS).optional(),
  // A pick (#222): the name of the role picked. The app checks it when it answers.
  name: z.string().optional(),
  token: z.string()
})

const appLineSchema = z.looseObject({
  time: z.string(),
  by: z.literal('app'),
  type: z.enum(APP_EVENT_TYPES)
})

/**
 * Parses one line. Null for a line that is not a valid event. `state` is what
 * the lines before it told, and an accepted line adds to it.
 */
export function parseEventLine(
  text: string,
  agents: TeamAgents,
  state: LogState = { prReporter: null }
): TeamEvent | null {
  let json: unknown
  try {
    json = JSON.parse(text)
  } catch {
    return null
  }
  const app = appLineSchema.safeParse(json)
  if (app.success) return { kind: 'app', line: app.data as AppEventLine }
  const agent = agentLineSchema.safeParse(json)
  if (!agent.success) return null
  const { token, ...line } = agent.data
  const rejected = checkAgentLine(agent.data, token, agents, state)
  if (rejected === null && line.type === 'pr-opened') state.prReporter ??= line.agent
  return { kind: 'agent', line, rejected }
}

// The token guards against mistakes, such as a worker reporting a verdict. It
// is not a security boundary: everything runs as one user.
function checkAgentLine(
  line: AgentEventLine,
  token: string,
  agents: TeamAgents,
  state: LogState
): RejectReason | null {
  const agent = Object.hasOwn(agents, line.agent) ? agents[line.agent] : undefined
  if (!agent) return 'unknown-agent'
  if (agent.token !== token) return 'wrong-token'
  if (agent.role !== line.role) return 'wrong-role'
  // Who may make a request, and what it may ask, the app's answer says (#208).
  if (line.type === 'request') return null
  const step = ONLY_AT_STEP[line.type]
  if (step !== undefined && agent.step !== step) return 'not-allowed'
  if (PR_REPORTER_EVENT_TYPES.includes(line.type) && line.agent !== state.prReporter) {
    return 'not-allowed'
  }
  return null
}

/**
 * Parses a whole log, or the next part of one with the `state` the parts
 * before it left. Bad lines are counted and skipped.
 */
export function parseEventLog(
  text: string,
  agents: TeamAgents,
  state: LogState = { prReporter: null }
): ParsedLog {
  const events: TeamEvent[] = []
  let badLines = 0
  for (const line of text.split('\n')) {
    if (line.trim() === '') continue
    const event = parseEventLine(line, agents, state)
    if (event) events.push(event)
    else badLines++
  }
  return { events, badLines }
}

/** Appends one of the app's own events. The file is created with mode 0600. */
export async function appendAppEvent(
  path: string,
  type: AppEventType,
  details: Record<string, unknown> = {},
  now: () => Date = () => new Date()
): Promise<void> {
  const line: AppEventLine = { ...details, time: now().toISOString(), by: 'app', type }
  await appendPrivateFile(path, `${JSON.stringify(line)}\n`)
}

export interface FollowOptions {
  agents: TeamAgents | (() => TeamAgents)
  onEvents(events: TeamEvent[]): void
  onBadLines?(count: number): void
  /** How often to look for new lines when the file system gives no notice. */
  pollMs?: number
}

/**
 * Follows a log: reads what is there, then every line appended after. A line
 * is only read once it is complete. Returns a function that stops following.
 */
export function followEventLog(path: string, options: FollowOptions): () => void {
  let offset = 0
  // The bytes after the last newline: a line not finished yet. Kept as bytes,
  // since a write can stop in the middle of a multi-byte character.
  let partial: Buffer = Buffer.alloc(0)
  // What the lines read so far told, such as who reported the pull request.
  let state: LogState = { prReporter: null }
  let reading: Promise<void> | null = null
  let again = false
  let stopped = false
  const agents = (): TeamAgents =>
    typeof options.agents === 'function' ? options.agents() : options.agents

  const readNew = async (): Promise<void> => {
    let size: number
    try {
      size = (await stat(path)).size
    } catch {
      return // Not written yet.
    }
    if (size < offset) {
      // The file was replaced or cut. Start over.
      offset = 0
      partial = Buffer.alloc(0)
      state = { prReporter: null }
    }
    if (size === offset) return
    const handle = await open(path, 'r')
    try {
      const buffer = Buffer.alloc(size - offset)
      const { bytesRead } = await handle.read(buffer, 0, buffer.length, offset)
      offset += bytesRead
      const bytes = Buffer.concat([partial, buffer.subarray(0, bytesRead)])
      const end = bytes.lastIndexOf(0x0a)
      if (end === -1) {
        partial = bytes
        return
      }
      partial = bytes.subarray(end + 1)
      const parsed = parseEventLog(bytes.subarray(0, end).toString('utf8'), agents(), state)
      if (!stopped && parsed.events.length > 0) options.onEvents(parsed.events)
      if (!stopped && parsed.badLines > 0) options.onBadLines?.(parsed.badLines)
    } finally {
      await handle.close()
    }
  }

  // Reads never overlap; a change during a read means one more read after it.
  const check = (): void => {
    if (stopped) return
    if (reading) {
      again = true
      return
    }
    reading = readNew()
      .catch(() => {})
      .finally(() => {
        reading = null
        if (again) {
          again = false
          check()
        }
      })
  }

  let watcher: FSWatcher | undefined
  try {
    watcher = watch(path, () => check())
    watcher.on('error', () => {})
  } catch {
    // The file may not exist yet; polling covers it.
  }
  const timer = setInterval(check, options.pollMs ?? 500)
  check()

  return () => {
    stopped = true
    clearInterval(timer)
    watcher?.close()
  }
}
