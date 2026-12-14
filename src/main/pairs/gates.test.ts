import { describe, expect, it } from 'vitest'
import type { BlockerView } from '../../shared/issues'
import { ALL_GATES_ON } from '../../shared/projects'
import type { TeamEvent } from '../events/log'
import type { ChecksSummary, CheckRun, PullRequestInfo, Review } from '../forge/forge'
import { clockTime, computeGates, NO_CHECKS_WAIT_MS, type GatesInput } from './gates'

const HEAD = 'def5678901234567890123456789012345678901'
const NOW = Date.UTC(2026, 11, 12, 18, 37)
const OLD = 'abc1234901234567890123456789012345678901'

const pr: PullRequestInfo = {
  number: 12,
  state: 'open',
  headBranch: 'hecaton/3-x',
  headSha: HEAD,
  draft: false,
  conflicts: 'none',
  url: 'https://github.com/o/app/pull/12'
}

function run(name: string, bucket: CheckRun['bucket']): CheckRun {
  return { name, bucket, state: bucket.toUpperCase(), workflow: 'CI', url: '' }
}

const passed: ChecksSummary = {
  summary: 'passed',
  requiredOnly: true,
  checks: [run('Checks', 'pass'), run('Lint', 'pass')]
}

let clock = 0
function verdict(
  verdict: 'approve' | 'request-changes',
  sha: string,
  change: { agent?: string; rejected?: string } = {}
): TeamEvent {
  clock += 1
  const agent = change.agent ?? 'reviewer-1'
  return {
    kind: 'agent',
    line: {
      time: new Date(Date.UTC(2026, 11, 11, 18, 0, clock)).toISOString(),
      agent,
      role: agent.split('-')[0] ?? '',
      type: 'verdict',
      verdict,
      sha
    },
    rejected: (change.rejected ?? null) as never
  }
}

function review(author: string, state: string, commit: string, minute: number): Review {
  return {
    author,
    state,
    commit,
    submittedAt: `2026-12-11T18:${String(minute).padStart(2, '0')}:00Z`
  }
}

const agents = [
  { id: 'worker-1', role: 'worker', approvalCounts: false },
  { id: 'reviewer-1', role: 'reviewer', approvalCounts: true }
]

function input(change: Partial<GatesInput>): GatesInput {
  return {
    pullRequest: pr,
    checks: passed,
    reviews: null,
    events: [verdict('approve', HEAD)],
    agents,
    review: { kind: 'comment' },
    blockers: [],
    pipeline: { status: 'passed', headSha: 'aaa', url: 'u' },
    headSeenAt: NOW - 60 * 60_000,
    now: NOW,
    defaultBranch: 'main',
    switches: ALL_GATES_ON,
    ...change
  }
}

function gateOf(name: string, change: Partial<GatesInput>) {
  const found = computeGates(input(change)).find((candidate) => candidate.name === name)
  return { open: found?.open, reason: found?.reason }
}

describe('computeGates', () => {
  it('opens all four gates when everything holds', () => {
    expect(computeGates(input({}))).toEqual([
      {
        name: 'approved',
        label: 'Approved',
        open: true,
        reason: 'Approved by the reviewer on the head commit.'
      },
      {
        name: 'checks',
        label: 'Checks',
        open: true,
        reason: 'All 2 required checks passed, and there are no conflicts.'
      },
      { name: 'blockers', label: 'Blockers', open: true, reason: 'Not blocked by any issue.' },
      {
        name: 'main-healthy',
        label: 'Main healthy',
        open: true,
        reason: 'The latest run on main passed.'
      }
    ])
  })

  it('says so when the pull request could not be read', () => {
    const gates = computeGates(input({ pullRequest: { number: 12, unreadable: true } }))
    expect(gates.filter((g) => !g.open).map((g) => [g.name, g.reason])).toEqual([
      ['approved', 'PR #12 could not be read.'],
      ['checks', 'PR #12 could not be read.']
    ])
  })

  it('closes every gate that needs a pull request when there is none', () => {
    const gates = computeGates(input({ pullRequest: null }))
    expect(gates.filter((g) => !g.open).map((g) => [g.name, g.reason])).toEqual([
      ['approved', 'No pull request yet.'],
      ['checks', 'No pull request yet.']
    ])
  })

  describe('Approved, with a review account', () => {
    const account = { kind: 'review-account', account: 'hansi-bot' } as const
    it.each([
      [
        'an approval on the head commit',
        [review('hansi-bot', 'APPROVED', HEAD, 1)],
        true,
        'Approved by hansi-bot on the head commit.'
      ],
      [
        'an approval made on an older commit',
        [review('hansi-bot', 'APPROVED', OLD, 1)],
        false,
        'hansi-bot approved an older commit (abc1234), not the head (def5678).'
      ],
      [
        'an approval by another account',
        [review('someone-else', 'APPROVED', HEAD, 1)],
        false,
        'No review from hansi-bot yet.'
      ],
      [
        'changes requested after an earlier approval',
        [
          review('hansi-bot', 'APPROVED', HEAD, 1),
          review('hansi-bot', 'CHANGES_REQUESTED', HEAD, 2)
        ],
        false,
        'hansi-bot requested changes.'
      ],
      [
        'a comment after an approval',
        [review('hansi-bot', 'APPROVED', HEAD, 1), review('hansi-bot', 'COMMENTED', HEAD, 2)],
        true,
        'Approved by hansi-bot on the head commit.'
      ],
      [
        'the account named in another case',
        [review('Hansi-Bot', 'APPROVED', HEAD, 1)],
        true,
        'Approved by hansi-bot on the head commit.'
      ],
      ['reviews that could not be read', null, false, 'The reviews could not be read.']
    ])('%s', (_, reviews, open, reason) => {
      // A verdict event does not count with a review account: GitHub decides.
      expect(gateOf('approved', { review: account, reviews, events: [] })).toEqual({ open, reason })
    })
  })

  describe('Approved, without a review account', () => {
    it.each([
      [
        'a valid approve event on the head commit',
        [verdict('approve', HEAD)],
        true,
        'Approved by the reviewer on the head commit.'
      ],
      [
        'a short head commit in the event',
        [verdict('approve', 'def5678')],
        true,
        'Approved by the reviewer on the head commit.'
      ],
      [
        'an approve event with a rejected token',
        [verdict('approve', HEAD, { rejected: 'wrong-token' })],
        false,
        'No verdict from the reviewer yet.'
      ],
      [
        'an approval made on an older commit',
        [verdict('approve', OLD)],
        false,
        'The reviewer approved an older commit (abc1234), not the head (def5678).'
      ],
      [
        'changes requested after an earlier approval',
        [verdict('approve', HEAD), verdict('request-changes', HEAD)],
        false,
        'The reviewer requested changes.'
      ],
      [
        'an approval after changes were requested',
        [verdict('request-changes', OLD), verdict('approve', HEAD)],
        true,
        'Approved by the reviewer on the head commit.'
      ],
      ['no verdict at all', [], false, 'No verdict from the reviewer yet.']
    ])('%s', (_, events, open, reason) => {
      expect(gateOf('approved', { events })).toEqual({ open, reason })
    })

    it('needs every role whose approval counts, for a team of any size', () => {
      const team = [...agents, { id: 'tester-1', role: 'tester', approvalCounts: true }]
      expect(gateOf('approved', { agents: team, events: [verdict('approve', HEAD)] })).toEqual({
        open: false,
        reason: 'No verdict from the tester yet.'
      })
      expect(
        gateOf('approved', {
          agents: team,
          events: [verdict('approve', HEAD), verdict('approve', HEAD, { agent: 'tester-1' })]
        })
      ).toEqual({ open: true, reason: 'Approved by the reviewer and tester on the head commit.' })
    })
  })

  describe('Checks', () => {
    it.each([
      [
        'checks running',
        {
          checks: {
            summary: 'running',
            requiredOnly: true,
            checks: [run('Checks', 'pending'), run('Lint', 'pass')]
          }
        },
        false,
        'Still running: Checks.'
      ],
      [
        'a failed check',
        {
          checks: {
            summary: 'failed',
            requiredOnly: false,
            checks: [run('Checks', 'fail'), run('E2E', 'cancel')]
          }
        },
        false,
        'Failed: Checks, E2E.'
      ],
      ['checks that could not be read', { checks: null }, false, 'The checks could not be read.'],
      [
        'a conflict',
        { pullRequest: { ...pr, conflicts: 'conflicting' } },
        false,
        'The pull request has conflicts.'
      ],
      [
        'conflicts not worked out yet',
        { pullRequest: { ...pr, conflicts: 'unknown' } },
        false,
        'GitHub is still working out whether the pull request has conflicts.'
      ],
      [
        'a closed pull request',
        { pullRequest: { ...pr, state: 'closed' } },
        false,
        'PR #12 is closed.'
      ],
      [
        'a draft pull request',
        { pullRequest: { ...pr, draft: true } },
        false,
        'PR #12 is a draft.'
      ],
      [
        'every check, with no required ones',
        { checks: { summary: 'passed', requiredOnly: false, checks: [run('Checks', 'pass')] } },
        true,
        'The one check passed, and there are no conflicts.'
      ]
    ] as [string, Partial<GatesInput>, boolean, string][])('%s', (_, change, open, reason) => {
      expect(gateOf('checks', change)).toEqual({ open, reason })
    })
  })

  describe('Checks with no checks at all (decided on #20)', () => {
    const none: ChecksSummary = { summary: 'none', requiredOnly: false, checks: [] }

    it('waits five minutes from when the head commit was first seen, and says until when', () => {
      const seen = NOW - 2 * 60_000
      expect(gateOf('checks', { checks: none, headSeenAt: seen })).toEqual({
        open: false,
        reason: `No checks have reported on the head commit yet. Waiting until ${clockTime(seen + NO_CHECKS_WAIT_MS)}.`
      })
    })

    it('counts no checks as passed after five minutes', () => {
      expect(gateOf('checks', { checks: none, headSeenAt: NOW - NO_CHECKS_WAIT_MS })).toEqual({
        open: true,
        reason: 'No checks ran on the head commit, so there is nothing to wait for.'
      })
    })

    it('still waits for an old commit that was only just seen: its own date does not count', () => {
      // The input has no commit date at all: only when the app first saw it.
      expect(gateOf('checks', { checks: none, headSeenAt: NOW }).open).toBe(false)
      expect(gateOf('checks', { checks: none, headSeenAt: null }).open).toBe(false)
    })

    it('handles a check that appears within the five minutes as usual', () => {
      const seen = NOW - 60_000
      expect(
        gateOf('checks', {
          headSeenAt: seen,
          checks: { summary: 'running', requiredOnly: false, checks: [run('CI', 'pending')] }
        })
      ).toEqual({ open: false, reason: 'Still running: CI.' })
      expect(
        gateOf('checks', {
          headSeenAt: seen,
          checks: { summary: 'passed', requiredOnly: false, checks: [run('CI', 'pass')] }
        })
      ).toEqual({ open: true, reason: 'The one check passed, and there are no conflicts.' })
    })

    it('keeps the conflict rules after the five minutes', () => {
      expect(
        gateOf('checks', { checks: none, pullRequest: { ...pr, conflicts: 'conflicting' } })
      ).toEqual({ open: false, reason: 'The pull request has conflicts.' })
    })
  })

  describe('Blockers', () => {
    const blocker = (key: string, state: 'open' | 'closed', unreadable = false): BlockerView => ({
      key,
      url: '',
      state,
      unreadable
    })
    it.each([
      [
        'an open blocker in another repo',
        [blocker('o/other#7', 'open'), blocker('o/app#2', 'closed')],
        false,
        'Blocked by o/other#7 (open).'
      ],
      [
        'an unreadable blocker',
        [blocker('secret/repo#1', 'open', true)],
        false,
        'Blocked by secret/repo#1 (cannot be read).'
      ],
      [
        'every blocker closed',
        [blocker('o/app#2', 'closed')],
        true,
        'Every issue it is blocked by is closed.'
      ],
      [
        'an issue not in the list',
        null,
        false,
        'The issue is not in the issue list, so its blockers are not known.'
      ]
    ] as [string, BlockerView[] | null, boolean, string][])('%s', (_, blockers, open, reason) => {
      expect(gateOf('blockers', { blockers })).toEqual({ open, reason })
    })
  })

  describe('Main healthy', () => {
    it.each([
      [
        'the default branch failed',
        { status: 'failed', headSha: 'a', url: 'u' },
        false,
        'The latest run on trunk failed.'
      ],
      [
        'the default branch still running',
        { status: 'running', headSha: 'a', url: 'u' },
        false,
        'The latest run on trunk is still running.'
      ],
      [
        'no runs at all',
        { status: 'none', headSha: null, url: null },
        true,
        'trunk has no pipeline runs.'
      ],
      [
        'a pipeline that could not be read',
        null,
        false,
        'The latest run on trunk could not be read.'
      ]
    ] as [string, GatesInput['pipeline'], boolean, string][])('%s', (_, pipeline, open, reason) => {
      expect(gateOf('main-healthy', { pipeline, defaultBranch: 'trunk' })).toEqual({ open, reason })
    })
  })

  describe('what is still in progress, and the run to open (#88)', () => {
    const closed = (change: Partial<GatesInput>) =>
      computeGates(input(change))
        .filter((gate) => !gate.open)
        .map(({ name, inProgress, link }) => ({ name, inProgress, link }))

    it('marks a gate in progress while something under way will settle it', () => {
      const running: ChecksSummary = {
        ...passed,
        summary: 'running',
        checks: [run('CI', 'pending')]
      }
      expect(closed({ checks: running })).toEqual([
        { name: 'checks', inProgress: true, link: undefined }
      ])
      const failedRunning: ChecksSummary = {
        ...passed,
        summary: 'failed',
        checks: [run('Lint', 'fail'), run('CI', 'pending')]
      }
      expect(closed({ checks: failedRunning })[0]?.inProgress).toBe(true)
      expect(closed({ pullRequest: { ...pr, conflicts: 'unknown' } })[0]?.inProgress).toBe(true)
      const none: ChecksSummary = { summary: 'none', requiredOnly: false, checks: [] }
      expect(closed({ checks: none, headSeenAt: NOW })[0]?.inProgress).toBe(true)
    })

    it('leaves a gate nobody is settling plain: failed checks, a conflict, a review', () => {
      const failed: ChecksSummary = { ...passed, summary: 'failed', checks: [run('Lint', 'fail')] }
      expect(closed({ checks: failed })).toEqual([
        { name: 'checks', inProgress: undefined, link: undefined }
      ])
      expect(closed({ pullRequest: { ...pr, conflicts: 'conflicting' } })[0]?.inProgress).toBe(
        undefined
      )
      expect(closed({ events: [] })[0]).toMatchObject({ name: 'approved', inProgress: undefined })
    })

    it('counts a blocker as in hand only while a running pair works on every open one', () => {
      const blockers: BlockerView[] = [
        { key: 'o/app#5', url: '', state: 'open', unreadable: false },
        { key: 'o/lib#2', url: '', state: 'open', unreadable: false }
      ]
      expect(closed({ blockers, activeIssues: new Set(['o/app#5']) })[0]?.inProgress).toBe(
        undefined
      )
      expect(
        closed({ blockers, activeIssues: new Set(['o/app#5', 'o/lib#2']) })[0]?.inProgress
      ).toBe(true)
    })

    it('links the default branch run on GitHub, and nothing else', () => {
      const url = 'https://github.com/o/app/actions/runs/42'
      expect(closed({ pipeline: { status: 'failed', headSha: 'a', url } })).toEqual([
        { name: 'main-healthy', inProgress: undefined, link: url }
      ])
      expect(closed({ pipeline: { status: 'running', headSha: 'a', url } })).toEqual([
        { name: 'main-healthy', inProgress: true, link: url }
      ])
      for (const other of ['javascript:alert(1)', 'https://evil.example/runs/1', 'u']) {
        expect(
          closed({ pipeline: { status: 'failed', headSha: 'a', url: other } })[0]?.link
        ).toBeUndefined()
      }
    })
  })

  describe('what a closed gate waits for, for the badges (#89)', () => {
    const waiting = (change: Partial<GatesInput>) =>
      computeGates(input(change))
        .filter((gate) => !gate.open)
        .map(({ name, waitingFor }) => [name, waitingFor])

    it('says checks for the Checks gate, whatever closes it', () => {
      const running: ChecksSummary = {
        ...passed,
        summary: 'running',
        checks: [run('CI', 'pending')]
      }
      expect(waiting({ checks: running })).toEqual([['checks', ['checks']]])
      expect(waiting({ pullRequest: { ...pr, conflicts: 'conflicting' } })).toEqual([
        ['checks', ['checks']]
      ])
    })

    it("names the open blockers: by number in the pair's repo, by key in another", () => {
      const blockers: BlockerView[] = [
        { key: 'o/app#5', url: '', state: 'open', unreadable: false },
        { key: 'o/lib#2', url: '', state: 'open', unreadable: false },
        { key: 'o/app#6', url: '', state: 'closed', unreadable: false }
      ]
      expect(waiting({ blockers, repo: 'o/app' })).toEqual([['blockers', ['#5', 'o/lib#2']]])
      expect(waiting({ blockers })).toEqual([['blockers', ['o/app#5', 'o/lib#2']]])
      expect(waiting({ blockers: null })).toEqual([['blockers', ['blockers']]])
    })

    it('names the default branch for Main healthy', () => {
      expect(
        waiting({ pipeline: { status: 'running', headSha: 'a', url: 'u' }, defaultBranch: 'trunk' })
      ).toEqual([['main-healthy', ['trunk']]])
      expect(waiting({ pipeline: null })).toEqual([['main-healthy', ['main']]])
    })

    it('says nothing for an open gate', () => {
      expect(computeGates(input({})).map((gate) => gate.waitingFor)).toEqual([
        undefined,
        undefined,
        undefined,
        undefined
      ])
    })
  })

  describe('a switch per gate (#197)', () => {
    const names = (change: Partial<GatesInput>) => computeGates(input(change)).map((g) => g.name)
    const on = { approved: true, checks: true, blockers: true, mainHealthy: true }

    it('keeps all four gates, as before, with every switch on', () => {
      expect(names({ switches: on })).toEqual(['approved', 'checks', 'blockers', 'main-healthy'])
    })

    it('leaves out each gate that is off, also one that would be closed', () => {
      const closedEverywhere: Partial<GatesInput> = {
        events: [verdict('request-changes', HEAD)],
        blockers: [{ key: 'o/app#5', url: '', state: 'open', unreadable: false }],
        pipeline: { status: 'failed', headSha: 'a', url: 'u' }
      }
      expect(names({ ...closedEverywhere, switches: { ...on, approved: false } })).toEqual([
        'checks',
        'blockers',
        'main-healthy'
      ])
      expect(names({ ...closedEverywhere, switches: { ...on, blockers: false } })).toEqual([
        'approved',
        'checks',
        'main-healthy'
      ])
      expect(names({ ...closedEverywhere, switches: { ...on, mainHealthy: false } })).toEqual([
        'approved',
        'checks',
        'blockers'
      ])
      expect(
        computeGates(
          input({
            ...closedEverywhere,
            switches: { approved: false, checks: true, blockers: false, mainHealthy: false }
          })
        )
      ).toEqual([
        {
          name: 'checks',
          label: 'Checks',
          open: true,
          reason: 'All 2 required checks passed, and there are no conflicts.'
        }
      ])
    })

    it('needs no verdict with Approved off, also while changes are requested or none is given', () => {
      for (const events of [[], [verdict('request-changes', HEAD)], [verdict('approve', OLD)]]) {
        const gates = computeGates(input({ events, switches: { ...on, approved: false } }))
        expect(gates.every((gate) => gate.open)).toBe(true)
      }
    })

    describe('Checks off: Conflicts in its place', () => {
      const off = { ...on, checks: false }
      const failed: ChecksSummary = {
        summary: 'failed',
        requiredOnly: true,
        checks: [run('Checks', 'fail')]
      }

      it('is open with no conflicts, whatever the checks say, and does not read them', () => {
        for (const checks of [passed, failed, null]) {
          expect(computeGates(input({ checks, switches: off }))[1]).toEqual({
            name: 'conflicts',
            label: 'Conflicts',
            open: true,
            reason: 'No conflicts with main.'
          })
        }
        expect(gateOf('conflicts', { switches: off, defaultBranch: 'trunk' })).toEqual({
          open: true,
          reason: 'No conflicts with trunk.'
        })
      })

      it('does not wait five minutes for a head commit with no checks', () => {
        const none: ChecksSummary = { summary: 'none', requiredOnly: false, checks: [] }
        expect(gateOf('conflicts', { checks: none, headSeenAt: NOW, switches: off })).toEqual({
          open: true,
          reason: 'No conflicts with main.'
        })
      })

      it.each([
        [
          'a conflict',
          { ...pr, conflicts: 'conflicting' as const },
          'The pull request has conflicts.'
        ],
        [
          'GitHub still working out whether there is one',
          { ...pr, conflicts: 'unknown' as const },
          'GitHub is still working out whether the pull request has conflicts.'
        ],
        ['a draft', { ...pr, draft: true }, 'PR #12 is a draft.'],
        ['a closed pull request', { ...pr, state: 'closed' as const }, 'PR #12 is closed.'],
        ['a merged pull request', { ...pr, state: 'merged' as const }, 'PR #12 is merged.'],
        ['no pull request', null, 'No pull request yet.'],
        [
          'one that could not be read',
          { number: 12, unreadable: true as const },
          'PR #12 could not be read.'
        ]
      ])('still stops the merge on %s', (_, pullRequest, reason) => {
        expect(gateOf('conflicts', { pullRequest, checks: passed, switches: off })).toEqual({
          open: false,
          reason
        })
      })

      it('waits for conflicts, and marks what GitHub is still working out as in progress', () => {
        const gates = computeGates(
          input({ pullRequest: { ...pr, conflicts: 'unknown' }, switches: off })
        )
        expect(gates[1]).toMatchObject({ inProgress: true, waitingFor: ['conflicts'] })
        const conflicting = computeGates(
          input({ pullRequest: { ...pr, conflicts: 'conflicting' }, switches: off })
        )
        expect(conflicting[1]?.inProgress).toBeUndefined()
      })
    })

    describe('nobody in the team gives approvals, with Approved on', () => {
      const workerOnly = [{ id: 'worker-1', role: 'worker', approvalCounts: false }]
      const yours = {
        name: 'approved',
        label: 'Approved',
        open: true,
        reason: 'Nobody in this team gives approvals. Your click on Merge is the approval.'
      }

      it('is open: your click on Merge is the approval', () => {
        expect(computeGates(input({ agents: workerOnly, events: [] }))[0]).toEqual(yours)
      })

      it('is the same with a review account, which it does not read', () => {
        expect(
          computeGates(
            input({
              agents: workerOnly,
              events: [],
              review: { kind: 'review-account', account: 'hansi-bot' },
              reviews: null
            })
          )[0]
        ).toEqual(yours)
      })

      it('is left out with Approved off', () => {
        expect(
          names({ agents: workerOnly, events: [], switches: { ...on, approved: false } })
        ).toEqual(['checks', 'blockers', 'main-healthy'])
      })
    })
  })
})
