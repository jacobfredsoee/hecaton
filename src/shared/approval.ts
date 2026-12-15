// Who approves a team's pull request (#197, decision 29). Pure, and shared by
// the main process and the window: the merge gates, auto-merge, the strip and
// the settings all ask this one function, so they never disagree. It reads no
// role name and not the review account.

/**
 * nobody: the project's Approved gate is off, so nothing has to approve.
 * team: the team's agents whose approval counts, as docs/wiki/approval.md says.
 * you: the gate is on and nobody in the team gives approvals, so your click
 * on Merge is the approval, and the app never merges the team by itself.
 */
export type Approver = 'nobody' | 'team' | 'you'

export interface ApproverInput {
  /** Whether the project's Approved gate is on. */
  approvedGate: boolean
  /** How many of the team's agents have a role whose approval counts. */
  approvers: number
}

export function whoApproves({ approvedGate, approvers }: ApproverInput): Approver {
  if (!approvedGate) return 'nobody'
  return approvers > 0 ? 'team' : 'you'
}
