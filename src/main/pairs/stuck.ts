// Whether a pair is stuck (#88): its pull request is open and cannot merge,
// every agent is idle, and nobody has acted on it for a few minutes. The after
// step's hold (#217) counts like a closed gate after the gates, so an agent at
// that step that never reports is noticed. Pure: the executor keeps the times
// and passes them in.

import type { Gate, MergeHold, PairStuck } from '../../shared/pairs'

/** What a stuck pair names when the after step's hold holds it (#217). */
export const AFTER_STEP_LABEL = 'After step'

/** How long a closed gate may go with nobody acting on it before the pair is stuck. */
export const STUCK_AFTER_MS = 5 * 60_000

/**
 * How long a gate that something is still settling (checks or a run that are
 * still going, a blocker another pair works on) may stay closed before the
 * pair counts as stuck all the same: CI that never finishes holds it for ever.
 */
export const STUCK_IN_PROGRESS_MS = 30 * 60_000

export interface StuckInput {
  /** Whether every agent of the pair that was started is idle, with at least one started. */
  allIdle: boolean
  /** Whether something about the pair already needs you: a question, a failure, an alert. */
  needsYou: boolean
  /** Whether the pull request is open, as GitHub last showed it. */
  pullRequestOpen: boolean
  /** The merge gates in order, each closed one with the time it was first seen closed. */
  gates: { gate: Gate; closedSince: number | null }[]
  /** The after step's hold (#217), with the time it was first seen, or null. */
  hold?: { hold: MergeHold; since: number | null } | null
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
  const first = holder(input)
  if (!first) return null
  const since = Math.max(first.closedSince ?? input.now, input.lastActivityAt)
  const limit = first.inProgress ? Math.max(after, STUCK_IN_PROGRESS_MS) : after
  if (input.now - since < limit) return null
  return { ...first.stuck, since }
}

/** What holds the pair back: the first closed gate in order, else the after step's hold. */
function holder(
  input: StuckInput
): { stuck: Omit<PairStuck, 'since'>; closedSince: number | null; inProgress: boolean } | null {
  const closed = input.gates.find(({ gate }) => !gate.open)
  if (closed) {
    const { gate } = closed
    return {
      stuck: {
        gate: gate.name,
        label: gate.label,
        reason: gate.reason,
        ...(gate.link ? { link: gate.link } : {})
      },
      closedSince: closed.closedSince,
      inProgress: gate.inProgress === true
    }
  }
  if (!input.hold) return null
  return {
    stuck: { gate: 'after-step', label: AFTER_STEP_LABEL, reason: input.hold.hold.reason },
    closedSince: input.hold.since,
    inProgress: false
  }
}
