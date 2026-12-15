import { describe, expect, it } from 'vitest'
import { whoApproves } from './approval'

describe('whoApproves (#197)', () => {
  it.each([
    { approvedGate: true, approvers: 0, answer: 'you' },
    { approvedGate: true, approvers: 1, answer: 'team' },
    { approvedGate: true, approvers: 2, answer: 'team' },
    { approvedGate: false, approvers: 0, answer: 'nobody' },
    { approvedGate: false, approvers: 1, answer: 'nobody' },
    { approvedGate: false, approvers: 2, answer: 'nobody' }
  ] as const)(
    'with the Approved gate $approvedGate and $approvers approvers: $answer',
    ({ approvedGate, approvers, answer }) => {
      expect(whoApproves({ approvedGate, approvers })).toBe(answer)
    }
  )
})
