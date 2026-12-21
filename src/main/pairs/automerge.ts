// Step 6 of the reconciler (docs/wiki/reconciler.md and docs/wiki/merging.md). Pure:
// whether a pair with auto-merge on is to be merged now. Never past a closed
// gate or while the merge waits for the after step (#217), never a pair whose
// approval is your click on Merge (#197), and never a pair that needs you, hit
// the round limit or plans (#207, #211, #212), failed or was stopped, or has
// an open question, also one with the role that leads the issue (#213). The
// lead's own question holds it only until the before step is settled (#507).

import type { Approver } from '../../shared/approval'
import type {
  Gate,
  MergeHold,
  PairAttention,
  PairDescription,
  PairStatus
} from '../../shared/pairs'

/** Why a team where nobody gives approvals is never merged by the app (#197). */
export const NO_AUTO_MERGE = 'No auto-merge: your click on Merge is the approval.'

export interface AutoMergeState {
  /** The pair's own switch. */
  autoMerge: boolean
  /** Who approves the pair's pull request, from `whoApproves` (#197). */
  approver: Approver
  status: PairStatus
  attention: PairAttention | null
  description: PairDescription
  /** The merge gates, or null before a pull request is reported. */
  gates: Gate[] | null
  /** What holds the merge back for the after step (#217), or null. */
  hold: MergeHold | null
}

export type AutoMergeDecision = { merge: true } | { merge: false; reason: string }

const HOLDING: Partial<Record<PairDescription['phase'], string>> = {
  'needs you': 'An agent needs you.',
  'permission prompt': 'An agent is waiting on a permission prompt.',
  'session gone': "An agent's session is gone.",
  failed: 'An agent failed.',
  'round limit': 'The round limit is reached.',
  // A planning round (#207), also one the team's lead began (#212), and the
  // before step of a led team, which plans (#211).
  planning: 'A planning round runs.'
}

/** Whether a pair's phase is one that needs you, and holds auto-merge back. */
export function needsYouPhase(phase: PairDescription['phase']): boolean {
  return HOLDING[phase] !== undefined
}

export function decideAutoMerge(state: AutoMergeState): AutoMergeDecision {
  const hold = (reason: string): AutoMergeDecision => ({ merge: false, reason })
  if (!state.autoMerge) return hold('Auto-merge is off.')
  // Also when its record says auto-merge is on.
  if (state.approver === 'you') return hold(NO_AUTO_MERGE)
  if (state.status !== 'running') return hold(`The team is ${state.status}.`)
  if (state.attention) return hold(state.attention.message)
  const phase = HOLDING[state.description.phase]
  if (phase) return hold(phase)
  // A question with the lead does not need you, but holds the merge all the
  // same. The lead's own past the before step holds nothing (#507).
  if (state.description.questions.some((question) => question.holds)) {
    return hold('An agent has an open question.')
  }
  if (!state.gates) return hold('No pull request yet.')
  const closed = state.gates.find((gate) => !gate.open)
  if (closed) return hold(`Not ready to merge. ${closed.label}: ${closed.reason}`)
  if (state.hold) return hold(`Not ready to merge. ${state.hold.reason}`)
  return { merge: true }
}
