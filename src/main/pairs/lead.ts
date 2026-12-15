// The before step of a team led by a role at the lead step (#211, decisions
// 27 and 34): the team's agents at build wait until it is settled. The lead
// settles it with a request, which the app answers in the log (#208): a skip
// settles it at once, and a start brings in the role at before, whose
// `planned` report settles it. Pure, and the one rule for it: decideTeam,
// which starts the agents at build, and describePair, which says "deciding",
// both walk the log with `nextBeforeStep`, so they always agree. A team with
// no agent at lead never waits for it: its callers ask only for a led team.

import { inTimeOrder, type TeamEvent } from '../events/log'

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
