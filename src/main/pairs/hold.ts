// The after step's merge hold (#217, docs/wiki/merge-gates.md). In a team with
// an agent at the after step, the merge waits from Start until each such agent
// has reported its push (`pr-updated`) or that it found nothing to file
// (`nothing-to-file`). After a conflict in code and in docs (#218) it waits
// again, from that hand-off until an agent at the after step has reported
// again, having redone its changes to the docs. Then the gates decide as
// always. It is not a gate with a switch: whether the team has the step was
// settled at Start, by the role's own switch. In a team led by an agent at
// the lead step (#219), the lead decides whether the step runs: the merge
// waits for the lead until an agent at after is started, and a skip the app
// carried out lets it go. Pure, from the team's agents and its log, never from
// a role's name.

import type { MergeHold } from '../../shared/pairs'
import type { TeamEvent } from '../events/log'
import type { Step } from '../roles/format'
import { afterStepSkipped } from './after'

/** Reports after which the merge no longer waits for an agent at the after step. */
const DONE = new Set(['pr-updated', 'nothing-to-file'])

type Agents = readonly {
  id: string
  role: string
  step: Step | null
  /** Its session, null until it is started. */
  sessionId: string | null
}[]

/** A hand-off of a conflict in code and in docs (#218) that still owes the redo. */
export interface OwedRedo {
  /** `app conflict <pr> <sha>`, with the head that conflicted. */
  source: string
  /** The agent it was handed to. */
  to: string
  /** Whether that agent has reported a push since. */
  pushed: boolean
}

/**
 * The latest hand-off of a conflict in code and in docs (#218) that still
 * owes the redo of the agents at the after step: none of them has reported
 * its push or nothing-to-file since it was delivered. Read in the order of
 * the log, so it holds across a restart. Null when none is owed.
 */
export function owedRedo(agents: Agents, events: readonly TeamEvent[]): OwedRedo | null {
  const filers = new Set(agents.filter((agent) => agent.step === 'after').map((agent) => agent.id))
  let owed: OwedRedo | null = null
  for (const event of events) {
    if (event.kind === 'app') {
      const { type, source, to, conflict } = event.line
      if (type !== 'handoff-delivered' || conflict !== 'both') continue
      if (typeof source === 'string' && typeof to === 'string') owed = { source, to, pushed: false }
    } else if (owed && event.rejected === null) {
      const { agent, type } = event.line
      if (filers.has(agent) && DONE.has(type)) owed = null
      else if (agent === owed.to && type === 'pr-updated') owed.pushed = true
    }
  }
  return owed
}

/** What holds the merge back for the after step, or null when nothing does. */
export function mergeHold(agents: Agents, events: readonly TeamEvent[]): MergeHold | null {
  const done = new Set(
    events.flatMap((event) =>
      event.kind === 'agent' && event.rejected === null && DONE.has(event.line.type)
        ? [event.line.agent]
        : []
    )
  )
  const atAfter = agents.filter((agent) => agent.step === 'after')
  // A led team (#219): until an agent at after is started, the lead decides.
  const lead = agents.find((agent) => agent.step === 'lead')
  if (lead && atAfter.length > 0 && atAfter.every((agent) => agent.sessionId === null)) {
    return afterStepSkipped(events)
      ? null
      : { role: lead.role, reason: `Waiting for the ${lead.role}.` }
  }
  const waiting =
    atAfter.find((agent) => !done.has(agent.id)) ??
    (owedRedo(agents, events) ? atAfter[0] : undefined)
  return waiting ? { role: waiting.role, reason: `Waiting for the ${waiting.role}.` } : null
}
