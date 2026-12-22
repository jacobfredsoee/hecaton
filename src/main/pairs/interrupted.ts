// An agent whose turn broke off before it reported (#518): Claude Code lost
// its connection to the API, say, or hit the usage limit. Its session is idle,
// but it still owes a report: (a) its latest accepted report is a report of
// work, or (b) the app delivered it a hand-off that asks it to act, every one
// but a verdict that approves, and it has not reported since. In case (a) its
// badge says "interrupted" (describe.ts). Once it has sat idle the wait owing
// the report, the app types one fixed line into it as a hand-off (team.ts),
// once per report or hand-off it follows, and while the subscription's usage
// is used up the line waits for the reset. If it sits idle the wait again
// after the line with no report, nothing more is typed and the team needs
// you. Only the agents at build, review and after owe reports this way: the
// planner reports `planning` and waits for your answers in its terminal on
// purpose, the lead's waits are its own (#212, #213, #219), and a librarian
// the lead asked a question (#220) is at no step and has its own wait. Pure.

import type { PairAttention } from '../../shared/pairs'
import type { TeamEvent } from '../events/log'
import type { Step } from '../roles/format'
import { continueLine } from '../roles/builtin'
import type { TeamAgentFacts } from './team'

/** Reports of work: an agent whose latest report is one of them is at work on something. */
export const WORKING: ReadonlySet<string> = new Set([
  'implementing',
  'checks',
  'addressing-feedback',
  'reviewing',
  'planning',
  'filing'
])

/** How a continue line's `source` begins, which no other hand-off uses. */
const SOURCE = 'app continue'

/**
 * Whether an agent at this step owes the app a report whenever its turn ends
 * (#518): the agents at build, review and after. Not the planner, which waits
 * for your answers on purpose, nor the lead, nor an agent at no step.
 */
export function owesReports(step: Step | null): boolean {
  return step === 'build' || step === 'review' || step === 'after'
}

/** Whether a hand-off's `source` names a continue line (#518). */
export function isContinueSource(source: string): boolean {
  return source.startsWith(`${SOURCE} `)
}

type AgentLine = Extract<TeamEvent, { kind: 'agent' }>['line']

/** What an agent owes the app: the report or hand-off it has not answered. */
export interface Owed {
  /** The time of the report or hand-off it follows, as the log has it. */
  follows: string
  /** When the continue line for it was delivered, or null before it was. */
  continuedAt: string | null
}

/**
 * What an agent owes, from the team's log in time order, or null when it owes
 * nothing: its latest accepted report is not a report of work, and no
 * hand-off that asks it to act was delivered to it since.
 */
export function owedReport(ordered: readonly TeamEvent[], agentId: string): Owed | null {
  /** Each accepted report by its source, `<agent> <type> <time>`: a hand-off names the one it passes on. */
  const reports = new Map<string, AgentLine>()
  let latest: AgentLine | undefined
  let handedAt: string | null = null
  let continuedAt: string | null = null
  for (const event of ordered) {
    if (event.kind === 'agent') {
      if (event.rejected !== null) continue
      const { line } = event
      reports.set(`${line.agent} ${line.type} ${line.time}`, line)
      // A request asks the app for something: it says nothing of where its agent stands.
      if (line.agent !== agentId || line.type === 'request') continue
      latest = line
      handedAt = null
      continuedAt = null
      continue
    }
    const { type, source, to, time } = event.line
    if (type !== 'handoff-delivered' || to !== agentId || typeof source !== 'string') continue
    if (isContinueSource(source)) {
      continuedAt = time
      continue
    }
    // After a verdict that approves, a worker or a librarian rightly stops with no report.
    const passed = reports.get(source)
    if (passed?.type === 'verdict' && passed.verdict === 'approve') continue
    handedAt = time
    continuedAt = null
  }
  const follows = handedAt ?? (latest && WORKING.has(latest.type) ? latest.time : null)
  return follows === null ? null : { follows, continuedAt }
}

export interface ContinueInput {
  agents: readonly TeamAgentFacts[]
  /** The team's log, in time order. */
  ordered: readonly TeamEvent[]
  /** False until the session list has loaded once: until then no session is known to be idle. */
  sessionsKnown: boolean
  now: number
  /** How long an agent may sit idle owing a report before it is told to continue. */
  waitMs: number
  /** While the subscription's usage is used up, when it resets, in milliseconds; else null. */
  usedUpUntil: number | null
}

export interface ContinueDecision {
  /** The continue lines due now, at most one per agent, as hand-offs. */
  handoffs: { source: string; to: string; line: string }[]
  /** An agent that sat idle the wait again after its continue line, with no report. */
  attention: PairAttention | null
}

/**
 * Which agents to tell to continue now, and which did not go on after they
 * were told. The wait counts from the latest of the report or hand-off it
 * follows, the continue line, and when its session was first seen idle.
 */
export function decideContinue(input: ContinueInput): ContinueDecision {
  const handoffs: ContinueDecision['handoffs'] = []
  let attention: PairAttention | null = null
  if (!input.sessionsKnown) return { handoffs, attention }
  for (const agent of input.agents) {
    if (!owesReports(agent.step)) continue
    const { session } = agent
    if (session === null || session === 'unlisted' || session.status !== 'idle') continue
    const owed = owedReport(input.ordered, agent.id)
    if (!owed) continue
    const since = Math.max(
      Date.parse(owed.follows),
      owed.continuedAt === null ? -Infinity : Date.parse(owed.continuedAt),
      agent.idleSince ?? -Infinity
    )
    if (input.now - since < input.waitMs) continue
    if (owed.continuedAt !== null) {
      attention ??= {
        kind: 'did-not-continue',
        agent: agent.id,
        message: `The ${agent.role} stopped before it reported, and did not go on after the app told it to continue. Look in its terminal.`
      }
      continue
    }
    // Typed while the limit holds, it would fail on the limit again.
    if (input.usedUpUntil !== null && input.now < input.usedUpUntil) continue
    handoffs.push({
      source: `${SOURCE} ${agent.id} ${owed.follows}`,
      to: agent.id,
      line: continueLine()
    })
  }
  return { handoffs, attention }
}
