// Step 6 of the reconciler (design sections 11 and 15). Pure: whether a pair
// with auto-merge on is to be merged now. Never past a closed gate, and never a
// pair that needs you, hit the round limit, failed or was stopped.

import type { Gate, PairAttention, PairDescription, PairStatus } from '../../shared/pairs'

export interface AutoMergeState {
  /** The pair's own switch. */
  autoMerge: boolean
  status: PairStatus
  attention: PairAttention | null
  description: PairDescription
  /** The merge gates, or null before a pull request is reported. */
  gates: Gate[] | null
}

export type AutoMergeDecision = { merge: true } | { merge: false; reason: string }

const HOLDING: Partial<Record<PairDescription['phase'], string>> = {
  'needs you': 'An agent needs you.',
  'permission prompt': 'An agent is waiting on a permission prompt.',
  'session gone': "An agent's session is gone.",
  failed: 'An agent failed.',
  'round limit': 'The round limit is reached.'
}

/** Whether a pair's phase is one that needs you, and holds auto-merge back. */
export function needsYouPhase(phase: PairDescription['phase']): boolean {
  return HOLDING[phase] !== undefined
}

export function decideAutoMerge(state: AutoMergeState): AutoMergeDecision {
  const hold = (reason: string): AutoMergeDecision => ({ merge: false, reason })
  if (!state.autoMerge) return hold('Auto-merge is off.')
  if (state.status !== 'running') return hold(`The pair is ${state.status}.`)
  if (state.attention) return hold(state.attention.message)
  const phase = HOLDING[state.description.phase]
  if (phase) return hold(phase)
  if (!state.gates) return hold('No pull request yet.')
  const closed = state.gates.find((gate) => !gate.open)
  if (closed) return hold(`Not ready to merge. ${closed.label}: ${closed.reason}`)
  return { merge: true }
}
