// The after step in a team led by a role at the lead step (#219, decision
// 25): once it is due, the app asks the lead whether it runs, with one line,
// instead of starting the agents at after itself. The lead answers with a
// request to start the step or skip it (#208). A lead that sits idle the wait
// of a silent lead (#212) after the line, or cannot decide at all, its
// session stopped or gone or its latest line a failure, does not hold the
// issue up: the step runs, as in a team with no lead. Pure, from the lead,
// the team's log and the time, never from a role's name: decideTeam, which
// types the line or starts the step, and mergeHold, which says the merge
// waits for the lead, both read it, so they always agree.

import type { AppEventLine } from '../../shared/events'
import { inTimeOrder, type TeamEvent } from '../events/log'
import { silentSince } from './lead'
import { leadGone } from './questions'
import type { TeamAgentFacts } from './team'

/**
 * What a led team does with its after step once it is due: `ask` the lead
 * with the line, wait for its request (`waiting`), leave the step out
 * (`skipped`), or start it all the same, since the lead did not decide
 * (`undecided`).
 */
export type AfterStepCall = 'ask' | 'waiting' | 'skipped' | 'undecided'

export interface AfterStepInput {
  /** The team's agent at the lead step. */
  lead: TeamAgentFacts
  events: readonly TeamEvent[]
  /** The pull request the step is due on: the line is typed once per pull request. */
  pr: number
  /** False until the session list has loaded once: until then the lead is not known to be gone. */
  sessionsKnown: boolean
  now: number
  /** SILENT_AFTER_MS unless a test shortens it. */
  waitMs?: number
}

/** The source of the line that asks the lead whether the after step runs, as its hand-off records it. */
export function afterStepSource(pr: number): string {
  return `app after-step ${pr}`
}

/** Whether the app carried out a request to skip the after step: it is left out (#219). */
export function afterStepSkipped(events: readonly TeamEvent[]): boolean {
  return events.some((event) => event.kind === 'app' && skipsAfter(event.line))
}

function skipsAfter(line: AppEventLine): boolean {
  return line.type === 'request-done' && line['step'] === 'after' && line['outcome'] === 'skipped'
}

/**
 * What a led team does with its due after step. A skip stands once the app
 * carried it out. Otherwise a lead that cannot decide lets the step run at
 * once, before or after the line; the line is typed once per pull request;
 * and once it was, an idle lead that has not decided within the wait lets the
 * step run too. A start the lead asked for needs nothing here: the app
 * carries it out, and the step is no longer due.
 */
export function afterStepCall(input: AfterStepInput): AfterStepCall {
  const { lead, events, pr, now } = input
  if (afterStepSkipped(events)) return 'skipped'
  const ordered = inTimeOrder(events)
  const latest = ordered
    .filter((event) => event.kind === 'agent' && event.rejected === null)
    .findLast((event) => event.kind === 'agent' && event.line.agent === lead.id)
  const failed = latest?.kind === 'agent' && latest.line.type === 'failed'
  const session = input.sessionsKnown || lead.session === null ? lead.session : 'unknown'
  if (failed || leadGone({ ...lead, session }, now)) return 'undecided'
  const source = afterStepSource(pr)
  const asked = ordered.find(
    (event) =>
      event.kind === 'app' &&
      event.line.type === 'handoff-delivered' &&
      event.line['source'] === source &&
      event.line['to'] === lead.id
  )
  if (!asked) return 'ask'
  return silentSince(session, Date.parse(asked.line.time), now, input.waitMs)
    ? 'undecided'
    : 'waiting'
}
