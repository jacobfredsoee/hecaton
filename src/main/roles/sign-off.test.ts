import { describe, expect, it } from 'vitest'
import type { Step } from './format'
import { chooseSignOff, type SignOffInput } from './sign-off'

const REPORT = "node '/app/out/cli/report.cjs' --log '/data/events/app/pair-1.jsonl'"

function input(step: Step | null, change: Partial<SignOffInput> = {}): SignOffInput {
  // A made-up name: nothing signs off by being called worker or reviewer.
  return {
    role: { name: 'zebra', step },
    librarian: true,
    approval: true,
    repo: 'o/app',
    report: REPORT,
    defaultBranch: 'trunk',
    wikiFolder: 'handbook',
    ...change
  }
}

describe('chooseSignOff (#215)', () => {
  it('asks the role at build to post its sign-off on the approval, with a librarian on', () => {
    expect(chooseSignOff(input('build'))).toEqual({
      kind: 'comment',
      role: 'zebra',
      when: 'approved',
      repo: 'o/app',
      report: REPORT,
      defaultBranch: 'trunk',
      wikiFolder: 'handbook'
    })
  })

  it('asks it to sign off on its pull request in a team where no approval counts', () => {
    expect(chooseSignOff(input('build', { approval: false }))).toMatchObject({
      kind: 'comment',
      when: 'pr-reported'
    })
  })

  it('asks the role at review to end an approving verdict with it', () => {
    expect(chooseSignOff(input('review'))).toEqual({ kind: 'in-verdict', role: 'zebra' })
    expect(chooseSignOff(input('review', { approval: false }))).toEqual({
      kind: 'in-verdict',
      role: 'zebra'
    })
  })

  it('asks no other role', () => {
    for (const step of ['lead', 'before', 'after', null] as const) {
      expect(chooseSignOff(input(step))).toBeNull()
    }
  })

  it('asks nobody with no librarian on', () => {
    for (const step of ['build', 'review', 'after'] as const) {
      expect(chooseSignOff(input(step, { librarian: false }))).toBeNull()
    }
  })

  it('goes by the step, never by the name', () => {
    expect(
      chooseSignOff(input('build', { role: { name: 'reviewer', step: 'build' } }))
    ).toMatchObject({ kind: 'comment', role: 'reviewer' })
    expect(chooseSignOff(input(null, { role: { name: 'worker', step: null } }))).toBeNull()
  })
})
