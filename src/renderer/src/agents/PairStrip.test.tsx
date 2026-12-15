import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import type { PairAgentsView } from '../../../shared/agents'
import type { MergeView } from '../../../shared/pairs'
import { PairStrip } from './PairStrip'

function pair(change: Partial<PairAgentsView> = {}): PairAgentsView {
  return {
    pairId: 'pair-1',
    issueKey: 'o/app#3',
    clarify: false,
    repo: 'o/app',
    issueNumber: 3,
    title: 'Mirror figure',
    branch: 'hecaton/3-mirror-figure',
    status: 'running',
    agents: [],
    description: {
      phase: 'in review',
      label: 'in review',
      agents: [],
      question: null,
      pullRequest: 12,
      round: { current: 1, max: 3 },
      timeline: [],
      rejected: 0
    },
    attention: null,
    merge: null,
    autoMerge: false,
    approver: 'team',
    ...change
  }
}

const html = (change: Partial<PairAgentsView> = {}) =>
  renderToStaticMarkup(createElement(PairStrip, { projectId: 'app', pair: pair(change) }))

describe('the pair strip (#197)', () => {
  it('has the Auto-merge switch for a team whose agents approve, or with Approved off', () => {
    for (const approver of ['team', 'nobody'] as const) {
      const markup = html({ approver })
      expect(markup).toContain('type="checkbox"')
      expect(markup).toContain('Auto-merge')
      expect(markup).not.toContain('No auto-merge')
    }
  })

  it('says why there is no auto-merge in its place when your click on Merge is the approval', () => {
    const markup = html({ approver: 'you', autoMerge: true })
    expect(markup).toContain('No auto-merge: your click on Merge is the approval.')
    expect(markup).not.toContain('type="checkbox"')
  })

  it('draws the gates it is sent, and the checks only when they were read', () => {
    const pullRequest = { number: 12, url: 'u', conflicts: 'none' as const }
    const merge: MergeView = {
      pullRequest,
      gates: [
        { name: 'conflicts', label: 'Conflicts', open: true, reason: 'No conflicts with main.' },
        { name: 'blockers', label: 'Blockers', open: false, reason: 'Blocked by #5.' }
      ]
    }
    const markup = html({ merge })
    expect(markup).toContain('Conflicts:</span> No conflicts with main.')
    expect(markup).toContain('Not ready: Blockers')
    expect(markup).not.toContain('Approved')
    expect(markup).not.toMatch(/Checks (passed|failed|running|not known)|No checks yet/)
    expect(markup).toContain('No conflicts')

    const withChecks = html({
      merge: { ...merge, pullRequest: { ...pullRequest, checks: 'failed' } }
    })
    expect(withChecks).toContain('Checks failed')
  })

  it('shows the round of a team with a review step, and none for a team without (#198)', () => {
    expect(html()).toContain('round 1 of 3')
    const alone = pair()
    const markup = html({
      approver: 'you',
      description: {
        ...alone.description,
        phase: 'waiting to merge',
        label: 'waiting for checks',
        round: null
      }
    })
    expect(markup).toContain('#3: waiting for checks')
    expect(markup).not.toContain('round')
    expect(markup).not.toContain('in review')
  })

  it('disables Merge and says why while the merge waits for the after step (#217)', () => {
    const open: MergeView = {
      pullRequest: { number: 12, url: 'u', conflicts: 'none' },
      gates: [{ name: 'approved', label: 'Approved', open: true, reason: 'Approved.' }]
    }
    const held = html({
      merge: { ...open, hold: { role: 'librarian', reason: 'Waiting for the librarian.' } }
    })
    expect(held).toMatch(/<button type="button" disabled="">Merge<\/button>/)
    expect(held).toContain('Waiting for the librarian.')
    expect(held).not.toContain('Not ready')

    const ready = html({ merge: open })
    expect(ready).toMatch(/<button type="button">Merge<\/button>/)
    expect(ready).not.toContain('Waiting for the librarian.')
  })

  it('shows a planner team its question, phase and timeline, with no pull request, round or merge (#206)', () => {
    const alone = pair()
    for (const approver of ['team', 'you'] as const) {
      const markup = html({
        clarify: true,
        approver,
        branch: null,
        description: {
          ...alone.description,
          phase: 'needs you',
          label: 'needs you',
          agents: [{ id: 'planner-1', role: 'planner', state: { kind: 'working' }, label: '' }],
          question: { agent: 'planner-1', text: 'Archive or delete?' },
          pullRequest: null,
          round: null,
          timeline: [{ time: '2026-12-15T10:00:00Z', agent: 'planner-1', text: 'is planning' }]
        }
      })
      expect(markup).toContain('Planner asks: Archive or delete?')
      expect(markup).toContain('#3: needs you')
      expect(markup).toContain('is planning')
      expect(markup).not.toMatch(/PR #|round|uto-merge|type="checkbox"/)
    }
  })
})
