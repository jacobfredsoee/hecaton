// Rounds of requested changes (docs/wiki/reconciler.md, and the planning round
// in design section 11, #207). A worker and a
// reviewer that keep disagreeing mean the issue was not well defined, so at
// the round limit the issue can go back to a planning round, and the count
// starts over once the planner is done. The team's lead can send the issue
// back to planning too (#212): that round runs the same way, and the count
// goes on after it, unless the limit is reached before it ends. Pure, and
// the one rule for it: decideTeam, which hands off, and describePair, which
// shows the round, both walk the log with `nextRounds`, so they always agree.

import type { TeamEvent } from '../events/log'

/** Why a planning round runs: the round limit (#207), or a request of the team's lead (#212). */
export type PlanningRoundReason = 'round-limit' | 'request'

export interface Rounds {
  /** The accepted `request-changes` verdicts since the count last started over. */
  count: number
  /**
   * The planning round that runs since the team's latest accepted `planned`
   * report, or null: at the round limit, begun by the latest
   * `planning-started` the app wrote; or begun by the app's answer to a
   * request that started the before step or brought its agent back. `since`
   * is the time of that line.
   */
  planning: { reason: PlanningRoundReason; since: string } | null
}

/** A team's rounds before its log says anything. */
export const NO_ROUNDS: Rounds = { count: 0, planning: null }

/**
 * The rounds after one more event of the log, taken in the order they
 * happened, for a team whose round limit is `maxRounds`. A planning round
 * begins at the round limit or with a request; a round at the limit that
 * runs already stays one. A round a request began is one at the round limit
 * too once the count reaches the limit, during it or already when it begins,
 * so the review held back at the limit is read when it ends (#212). A
 * `planned` report ends the round that runs, and starts the count over
 * unless a request began it below the limit; a verdict that requests changes
 * adds one. Rejected reports change nothing.
 */
export function nextRounds(rounds: Rounds, event: TeamEvent, maxRounds: number): Rounds {
  if (event.kind === 'app') {
    const { line } = event
    if (line.type === 'planning-started') {
      return { ...rounds, planning: { reason: 'round-limit', since: line.time } }
    }
    if (rounds.planning === null && bringsInBefore(line)) {
      return {
        ...rounds,
        planning: { reason: reasonAt(rounds.count, maxRounds), since: line.time }
      }
    }
    return rounds
  }
  if (event.rejected !== null) return rounds
  const { line } = event
  if (line.type === 'planned') {
    return rounds.planning?.reason === 'request' ? { ...rounds, planning: null } : NO_ROUNDS
  }
  if (line.type === 'verdict' && line.verdict === 'request-changes') {
    const count = rounds.count + 1
    const { planning } = rounds
    return {
      count,
      planning: planning && { ...planning, reason: reasonAt(count, maxRounds, planning.reason) }
    }
  }
  return rounds
}

/** A request round's reason at this count: the round limit once the count has reached it. */
function reasonAt(
  count: number,
  maxRounds: number,
  reason: PlanningRoundReason = 'request'
): PlanningRoundReason {
  return count >= maxRounds ? 'round-limit' : reason
}

/**
 * Whether the app's answer to a request started the before step or brought
 * its agent back (#208). It also sends the questions with the lead to
 * planning (#213).
 */
export function bringsInBefore(line: Extract<TeamEvent, { kind: 'app' }>['line']): boolean {
  return (
    line.type === 'request-done' &&
    line['step'] === 'before' &&
    (line['outcome'] === 'started' || line['outcome'] === 'brought-back')
  )
}
