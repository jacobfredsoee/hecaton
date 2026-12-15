// Rounds of requested changes (design section 11, #207). A worker and a
// reviewer that keep disagreeing mean the issue was not well defined, so at
// the round limit the issue can go back to a planning round, and the count
// starts over once the planner is done. Pure, and the one rule for it:
// decideTeam, which hands off, and describePair, which shows the round, both
// walk the log with `nextRounds`, so they always agree.

import type { TeamEvent } from '../events/log'

export interface Rounds {
  /** The accepted `request-changes` verdicts since the team's latest accepted `planned` report. */
  count: number
  /**
   * The planning round that runs: the reason of the latest `planning-started`
   * the app wrote since the team's latest `planned` report, or null.
   */
  planning: { reason: string } | null
}

/** A team's rounds before its log says anything. */
export const NO_ROUNDS: Rounds = { count: 0, planning: null }

/**
 * The rounds after one more event of the log, taken in the order they
 * happened. A `planned` report ends the planning round and starts the count
 * over; a verdict that requests changes adds one. Rejected reports change
 * nothing.
 */
export function nextRounds(rounds: Rounds, event: TeamEvent): Rounds {
  if (event.kind === 'app') {
    return event.line.type === 'planning-started'
      ? { ...rounds, planning: { reason: String(event.line['reason']) } }
      : rounds
  }
  if (event.rejected !== null) return rounds
  const { line } = event
  if (line.type === 'planned') return NO_ROUNDS
  if (line.type === 'verdict' && line.verdict === 'request-changes') {
    return { ...rounds, count: rounds.count + 1 }
  }
  return rounds
}
