// The after step's merge hold (#217, design section 15). In a team with an
// agent at the after step, the merge waits from Start until each such agent
// has reported its push (`pr-updated`) or that it found nothing to file
// (`nothing-to-file`). Then the gates decide as always. It is not a gate with
// a switch: whether the team has the step was settled at Start, by the role's
// own switch. Pure, from the team's agents and its log, never from a role's
// name.

import type { MergeHold } from '../../shared/pairs'
import type { TeamEvent } from '../events/log'
import type { Step } from '../roles/format'

/** Reports after which the merge no longer waits for an agent at the after step. */
const DONE = new Set(['pr-updated', 'nothing-to-file'])

/** What holds the merge back for the after step, or null when nothing does. */
export function mergeHold(
  agents: readonly { id: string; role: string; step: Step | null }[],
  events: readonly TeamEvent[]
): MergeHold | null {
  const done = new Set(
    events.flatMap((event) =>
      event.kind === 'agent' && event.rejected === null && DONE.has(event.line.type)
        ? [event.line.agent]
        : []
    )
  )
  const waiting = agents.find((agent) => agent.step === 'after' && !done.has(agent.id))
  return waiting ? { role: waiting.role, reason: `Waiting for the ${waiting.role}.` } : null
}
