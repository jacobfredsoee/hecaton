// The agents pane's views, for the tests that need them.

import type { PairAgentsView } from '../../src/shared/agents'
import type { PairDescription, TeamQuestion } from '../../src/shared/pairs'

/** Where a team in review stands, with only the fields a test is about changed. */
export function pairDescription(change: Partial<PairDescription> = {}): PairDescription {
  return {
    phase: 'in review',
    label: 'in review',
    agents: [],
    questions: [],
    pullRequest: 12,
    round: { current: 1, max: 3 },
    timeline: [],
    rejected: 0,
    ...change
  }
}

/** A running team as the agents pane shows it, with only the fields a test is about changed. */
export function pairView(change: Partial<PairAgentsView> = {}): PairAgentsView {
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
    description: pairDescription(),
    attention: null,
    merge: null,
    autoMerge: false,
    approver: 'team',
    canExplain: true,
    ...change
  }
}

/** The worker's open question with the taskmaster, with only the fields a test is about changed. */
export function teamQuestion(change: Partial<TeamQuestion> = {}): TeamQuestion {
  return {
    agent: 'worker-1',
    role: 'worker',
    time: '2026-12-15T10:05:00Z',
    text: 'Include archived rows?',
    open: true,
    holds: true,
    state: 'with-lead',
    label: 'with the taskmaster',
    lead: 'taskmaster',
    note: null,
    ...change
  }
}
