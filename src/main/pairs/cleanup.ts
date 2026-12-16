// Step 7 of the reconciler, after a merge (docs/wiki/reconciler.md). Pure: from what
// is true now it returns the steps still to do, so a clean-up that was cut off
// halfway simply runs again and skips what is already done.

export type SessionFact = 'running' | 'stopped' | 'gone' | 'unknown'

export interface CleanupState {
  /** The team's started sessions, as the session list shows them. */
  sessions: { sessionId: string; state: SessionFact }[]
  /** Whether the slot is still held for this pair. */
  slotHeld: boolean
  /** Whether the `cleaned` event is written. */
  cleaned: boolean
}

export type CleanupStep =
  | { type: 'stop-sessions'; sessionIds: string[] }
  | { type: 'release-slot' }
  | { type: 'write-cleaned' }
  | { type: 'mark-done' }

export function decideCleanup(state: CleanupState): CleanupStep[] {
  // Until the session list has loaded, a session is not known to be stopped.
  if (state.sessions.some((session) => session.state === 'unknown')) return []
  const steps: CleanupStep[] = []
  const running = state.sessions.filter((session) => session.state === 'running')
  // Stopped, not removed, so their conversations are kept.
  if (running.length > 0) {
    steps.push({ type: 'stop-sessions', sessionIds: running.map((session) => session.sessionId) })
  }
  if (state.slotHeld) steps.push({ type: 'release-slot' })
  if (!state.cleaned) steps.push({ type: 'write-cleaned' })
  steps.push({ type: 'mark-done' })
  return steps
}
