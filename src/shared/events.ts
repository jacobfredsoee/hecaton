// The event log: design section 12. The report command, the request command
// (#208) and the app's reader share these definitions, so a line a command
// accepts is one the app reads.

/** Events agents report with `hecaton-report`. */
export const AGENT_EVENT_TYPES = [
  'implementing',
  'checks',
  'pr-opened',
  'addressing-feedback',
  'pr-updated',
  'reviewing',
  'verdict',
  'signed-off',
  'planning',
  'planned',
  'filing',
  'nothing-to-file',
  'waiting',
  'needs-you',
  'failed'
] as const

/** Events the app writes to the same log. */
export const APP_EVENT_TYPES = [
  'started',
  'reviewer-started',
  'after-step-started',
  'handoff-delivered',
  'merged',
  'cleaned',
  'stopped',
  'restarted',
  'model-changed',
  'planning-started',
  'request-done',
  'request-refused'
] as const

/**
 * What an agent asks the app with `hecaton-request` (#208): to start a step
 * of the issue's path, or to skip one. A merge is never a request.
 */
export const REQUEST_KINDS = ['start-step', 'skip-step'] as const
export type RequestKind = (typeof REQUEST_KINDS)[number]

/** The steps a request names: the issue's path, in the order it runs. */
export const REQUEST_STEPS = ['before', 'build', 'review', 'after'] as const
export type RequestStep = (typeof REQUEST_STEPS)[number]

export type AgentEventType = (typeof AGENT_EVENT_TYPES)[number]
export type AppEventType = (typeof APP_EVENT_TYPES)[number]

export type ReportField = 'pr' | 'sha' | 'verdict' | 'question' | 'reason'

/** The flags each agent event type requires. No other flags are allowed with it. */
export const REQUIRED_FIELDS: Record<AgentEventType, readonly ReportField[]> = {
  implementing: [],
  checks: [],
  'pr-opened': ['pr', 'sha'],
  'addressing-feedback': [],
  'pr-updated': ['pr', 'sha'],
  reviewing: [],
  verdict: ['verdict', 'sha'],
  'signed-off': ['pr'],
  planning: [],
  planned: [],
  filing: [],
  'nothing-to-file': [],
  waiting: [],
  'needs-you': ['question'],
  failed: ['reason']
}

/**
 * Event types only a role at one step may report (design section 12): a
 * verdict from a role at review (#198), that an issue is planned from a role
 * at before (#205), and the after step's own two (#217) from a role at after.
 * The rule reads the agent's step, never its role's name.
 */
export const ONLY_AT_STEP: Readonly<
  Partial<Record<AgentEventType, 'review' | 'before' | 'after'>>
> = {
  verdict: 'review',
  planned: 'before',
  filing: 'after',
  'nothing-to-file': 'after'
}

/**
 * Event types only the agent that reported the pull request may report: its
 * sign-off (design section 12, #215).
 */
export const PR_REPORTER_EVENT_TYPES: readonly AgentEventType[] = ['signed-off']

export type Verdict = 'approve' | 'request-changes'

/**
 * One agent's line in the log: a report, or a request (#208), which has the
 * type `request` and names what it asks for in `request` and `step`.
 */
export interface AgentEventLine {
  time: string
  agent: string
  role: string
  type: AgentEventType | 'request'
  pr?: number
  sha?: string
  verdict?: Verdict
  question?: string
  reason?: string
  request?: RequestKind
  step?: RequestStep
  token: string
}

/**
 * How the app's answer names the request it answers (#208), as a hand-off
 * names the report it passes on: `<agent> request <time>`.
 */
export function requestSource(line: Pick<AgentEventLine, 'agent' | 'time'>): string {
  return `${line.agent} request ${line.time}`
}

/**
 * What the app's answer to a request says (#208), as the request command
 * prints it and the team's timeline shows it: "Done: started the before
 * step." or "Refused: The build step cannot be skipped." Null for a line
 * that is not an answer.
 */
export function requestAnswerText(line: {
  type: string
  text?: unknown
  reason?: unknown
}): string | null {
  if (line.type === 'request-done' && typeof line.text === 'string') return `Done: ${line.text}`
  if (line.type === 'request-refused' && typeof line.reason === 'string') {
    return `Refused: ${line.reason}`
  }
  return null
}

/** One of the app's own events, as one JSON line in the log. */
export interface AppEventLine {
  time: string
  by: 'app'
  type: AppEventType
  /** Details, such as the agent a hand-off was delivered to. */
  [field: string]: unknown
}

export const MAX_LINE_TEXT = 300

/** Role names and agent ids: lower-case letters, digits and dashes. */
export const NAME = /^[a-z0-9][a-z0-9-]{0,63}$/
