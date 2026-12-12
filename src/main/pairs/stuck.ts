// Whether a pair is stuck (#88): its pull request is open and cannot merge,
// every agent is idle, and nobody has acted on it for a few minutes. Pure: the
// executor keeps the times and passes them in.

import type { Gate, PairStuck } from '../../shared/pairs'

/** How long a closed gate may go with nobody acting on it before the pair is stuck. */
export const STUCK_AFTER_MS = 5 * 60_000

/**
 * How long a gate that something is still settling (checks or a run that are
 * still going, a blocker another pair works on) may stay closed before the
 * pair counts as stuck all the same: CI that never finishes holds it for ever.
 */
export const STUCK_IN_PROGRESS_MS = 30 * 60_000

export interface StuckInput {
  /** Whether every agent of the pair has a session, and each is idle. */
  allIdle: boolean
  /** Whether something about the pair already needs you: a question, a failure, an alert. */
  needsYou: boolean
  /** Whether the pull request is open, as GitHub last showed it. */
  pullRequestOpen: boolean
  /** The merge gates in order, each closed one with the time it was first seen closed. */
  gates: { gate: Gate; closedSince: number | null }[]
  /**
   * The last time anyone in the pair acted: an agent's report, a hand-off, or
   * an agent seen at work. In milliseconds.
   */
  lastActivityAt: number
  now: number
  /** STUCK_AFTER_MS unless a test shortens it. */
  stuckAfterMs?: number
}

/** The gate a stuck pair waits on, or null when it is not stuck. */
export function decideStuck(input: StuckInput): PairStuck | null {
  if (!input.allIdle || input.needsYou || !input.pullRequestOpen) return null
  const after = input.stuckAfterMs ?? STUCK_AFTER_MS
  // The first closed gate in order is the one that holds the pair back.
  const first = input.gates.find(({ gate }) => !gate.open)
  if (!first) return null
  const since = Math.max(first.closedSince ?? input.now, input.lastActivityAt)
  const limit = first.gate.inProgress ? Math.max(after, STUCK_IN_PROGRESS_MS) : after
  if (input.now - since < limit) return null
  const { gate } = first
  return {
    gate: gate.name,
    label: gate.label,
    reason: gate.reason,
    since,
    ...(gate.link ? { link: gate.link } : {})
  }
}
