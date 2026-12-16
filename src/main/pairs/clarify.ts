// What a team that clarifies its issue (#206) needs next: docs/wiki/teams.md.
// Pure, like decideCleanup: from what is true now it returns the steps still
// to do. Once its planner reports `planned`, the app stops its session,
// keeping the conversation, and marks the team done. A step cut off halfway
// runs again on the next run.

import type { TeamEvent } from '../events/log'
import type { SessionFact } from './cleanup'

export interface ClarifyState {
  /** The team's event log, as read so far. */
  events: readonly TeamEvent[]
  /** The team's started sessions, as the session list shows them. */
  sessions: { sessionId: string; state: SessionFact }[]
}

export type ClarifyStep = { type: 'stop-sessions'; sessionIds: string[] } | { type: 'mark-done' }

/**
 * Whether the planner said it is done: an accepted `planned` report. Only a
 * role at the before step may send one (#205), so a report from anyone else
 * is rejected and does not count.
 */
export function hasPlanned(events: readonly TeamEvent[]): boolean {
  return events.some(
    (event) => event.kind === 'agent' && event.rejected === null && event.line.type === 'planned'
  )
}

export function decideClarify(state: ClarifyState): ClarifyStep[] {
  if (!hasPlanned(state.events)) return []
  // Until the session list has loaded, a session is not known to be stopped.
  if (state.sessions.some((session) => session.state === 'unknown')) return []
  const steps: ClarifyStep[] = []
  const running = state.sessions.filter((session) => session.state === 'running')
  // Stopped, not removed, so the conversation is kept.
  if (running.length > 0) {
    steps.push({ type: 'stop-sessions', sessionIds: running.map((session) => session.sessionId) })
  }
  steps.push({ type: 'mark-done' })
  return steps
}
