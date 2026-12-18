// The before step of a team led by a role at the lead step (#211, decisions
// 27 and 34): the team's agents at build wait until it is settled. The lead
// settles it with a request, which the app answers in the log (#208): a skip
// settles it at once, and a start brings in the role at before, whose
// `planned` report settles it. Pure, and the one rule for it: decideTeam,
// which starts the agents at build, and describePair, which says "deciding",
// both walk the log with `nextBeforeStep`, so they always agree. A team with
// no agent at lead never waits for it: its callers ask only for a led team.
// The decision at the start and the after step (#219) are the places a led
// team still waits for its lead (decision 25), so a lead that stays silent
// there needs you (#212).

import type { PairAttention } from '../../shared/pairs'
import { issueRef } from '../../shared/issues'
import { inTimeOrder, type TeamEvent } from '../events/log'
import type { TeamAgentFacts } from './team'

/**
 * Where a led team's before step stands: `deciding` until the app has
 * carried out the lead's request about it, `planning` while the role at
 * before that the request started plans the issue, and `settled` after.
 */
export type BeforeStep = 'deciding' | 'planning' | 'settled'

/**
 * The before step after one more event of the log, taken in the order they
 * happened. A skip of it, or a start of the build step itself, settles it;
 * a start of it, or bringing its agent back, makes it planning; an accepted
 * `planned` report, which only a role at before may send, settles a step
 * that is planning. A request the app refused changes nothing, and once
 * settled it stays so.
 */
export function nextBeforeStep(before: BeforeStep, event: TeamEvent): BeforeStep {
  if (before === 'settled') return before
  if (event.kind === 'agent') {
    return event.rejected === null && event.line.type === 'planned' && before === 'planning'
      ? 'settled'
      : before
  }
  const { type, step, outcome } = event.line
  if (type !== 'request-done') return before
  if (step === 'build' && outcome === 'started') return 'settled'
  if (step !== 'before') return before
  if (outcome === 'skipped') return 'settled'
  if (outcome === 'started' || outcome === 'brought-back') return 'planning'
  return before
}

/** Where a led team's before step stands, from its whole log. */
export function beforeStep(events: readonly TeamEvent[]): BeforeStep {
  return inTimeOrder(events).reduce<BeforeStep>(nextBeforeStep, 'deciding')
}

/**
 * How long a lead may sit idle without deciding before it needs you: after
 * its start (#212), after the line that told it of a question (#213), or
 * after the line that asked it about the after step (#219). It is also how
 * long a librarian started for a question may sit idle after its start.
 */
export const SILENT_AFTER_MS = 5 * 60_000

/**
 * Whether the lead has stayed silent: its session is listed as idle, and the
 * wait has passed since `since`, in milliseconds. A lead at work, on a
 * permission prompt, stopped, gone, or not listed yet is not silent.
 */
export function silentSince(
  session: TeamAgentFacts['session'] | 'unknown',
  since: number,
  now: number,
  waitMs: number = SILENT_AFTER_MS
): boolean {
  if (session === null || session === 'unlisted' || session === 'unknown') return false
  return session.status === 'idle' && now - since >= waitMs
}

/**
 * The latest line the app accepted from an agent, in the order things
 * happened: a line it refused (a wrong token, say) is skipped, and so is
 * another agent's. Undefined when it has none. The lead's latest line is what
 * the decisions that wait for the lead read: whether it is silent, whether it
 * failed.
 */
export function latestLine(
  events: readonly TeamEvent[],
  agentId: string
): Extract<TeamEvent, { kind: 'agent' }>['line'] | undefined {
  for (const event of inTimeOrder(events).reverse()) {
    if (event.kind === 'agent' && event.rejected === null && event.line.agent === agentId) {
      return event.line
    }
  }
  return undefined
}

export interface SilentLeadInput {
  agents: readonly TeamAgentFacts[]
  events: readonly TeamEvent[]
  /** The issue's key, which the message names. */
  issueKey: string
  /** False until the session list has loaded once: until then no session is known to be idle. */
  sessionsKnown: boolean
  now: number
  /** SILENT_AFTER_MS unless a test shortens it. */
  silentAfterMs?: number
}

/**
 * What needs you about a lead that stays silent (#212): its session is idle,
 * it was started at least the wait ago, and the app has carried out no
 * request of it about the before step, which is still deciding. Null as soon
 * as it makes its request, or when it asked you something or failed, which
 * needs you already: its latest report, with no request after it. A lead at
 * work, on a permission prompt, stopped or gone is not silent. Nothing is
 * typed into it: you decide what to say to it.
 */
export function decideSilentLead(input: SilentLeadInput): PairAttention | null {
  const lead = input.agents.find((agent) => agent.step === 'lead')
  if (!lead || !input.sessionsKnown || lead.startedAt === null) return null
  if (!silentSince(lead.session, lead.startedAt, input.now, input.silentAfterMs)) return null
  if (beforeStep(input.events) !== 'deciding') return null
  const latest = latestLine(input.events, lead.id)
  if (latest?.type === 'needs-you' || latest?.type === 'failed') return null
  return {
    kind: 'lead-silent',
    message: `The ${lead.role} has not decided whether ${issueRef(input.issueKey, input.issueKey)} is planned first. Ask it in its terminal, or stop the team.`
  }
}
