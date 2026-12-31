import { describe, expect, it } from 'vitest'
import { agentEvent, appEvent, askedLibrarian, ledApproval } from '../../../test/helpers/events'
import type { Gate, GateName } from '../../shared/pairs'
import { requestSource } from '../../shared/events'
import type { RejectReason, TeamEvent } from '../events/log'
import {
  describePair,
  pastGrace,
  UNLISTED_GRACE_MS,
  type DescribeAgent,
  type DescribeMerge
} from './describe'

const STARTED = Date.UTC(2026, 11, 11, 18, 0, 0)
const NOW = STARTED + 5 * 60_000
const busy = { status: 'busy', waitingFor: null }
const idle = { status: 'idle', waitingFor: null }

function agents(change: Partial<Record<string, Partial<DescribeAgent>>> = {}): DescribeAgent[] {
  return [
    {
      id: 'worker-1',
      role: 'worker',
      step: 'build',
      startedAt: STARTED,
      session: idle,
      ...change['worker-1']
    },
    {
      id: 'reviewer-1',
      role: 'reviewer',
      step: 'review',
      session: idle,
      startedAt: STARTED,
      ...change['reviewer-1']
    }
  ]
}

let clock = 0
function at(): string {
  clock += 1
  return new Date(Date.UTC(2026, 11, 11, 18, 0, clock)).toISOString()
}

const report = (
  agent: string,
  type: string,
  fields: Record<string, unknown> = {},
  rejected: RejectReason | null = null
) => agentEvent(at(), agent, type, fields, rejected)
const app = (type: string, fields: Record<string, unknown> = {}): TeamEvent =>
  appEvent(at(), type, fields)

/** An open question that needs you, as the describer lists it (#213). */
const withYou = (agent: string, text: string): unknown =>
  expect.objectContaining({ agent, text, open: true, state: 'with-you', label: 'with you' })

describe('describePair', () => {
  it('describes a pair that has just started', () => {
    const description = describePair({
      now: NOW,
      agents: agents({ 'reviewer-1': { session: null }, 'worker-1': { session: busy } }),
      events: [app('started'), report('worker-1', 'implementing')],
      maxRounds: 3
    })
    expect(description).toMatchObject({
      phase: 'implementing',
      questions: [],
      pullRequest: null,
      round: { current: 1, max: 3 },
      rejected: 0
    })
    expect(description.agents.map((agent) => agent.label)).toEqual(['working', 'not started'])
    expect(description.timeline.map((entry) => [entry.agent, entry.text])).toEqual([
      [null, 'Team started'],
      ['worker-1', 'started working']
    ])
  })

  it('says first on the timeline that auto queue queued the team (#430)', () => {
    const description = describePair({
      now: NOW,
      agents: agents({ 'reviewer-1': { session: null } }),
      events: [app('auto-queued', { issue: 'o/app#3' }), app('started')],
      maxRounds: 3
    })
    expect(description.timeline.map((entry) => [entry.agent, entry.text])).toEqual([
      [null, 'Queued by auto queue'],
      [null, 'Team started']
    ])
  })

  it("shows an edit the guard refused under its agent, and leaves the agent's badge as it was (#300)", () => {
    const description = describePair({
      now: NOW,
      agents: agents({ 'reviewer-1': { session: null }, 'worker-1': { session: busy } }),
      events: [
        app('started'),
        report('worker-1', 'implementing'),
        app('edit-blocked', { agent: 'worker-1', path: '/code/app/src/main.ts' })
      ],
      maxRounds: 3
    })
    expect(description.timeline.map((entry) => [entry.agent, entry.text])).toEqual([
      [null, 'Team started'],
      ['worker-1', 'started working'],
      ['worker-1', 'Blocked an edit outside the checkout: /code/app/src/main.ts']
    ])
    expect(description.phase).toBe('implementing')
    expect(description.agents.map((agent) => agent.label)).toEqual(['working', 'not started'])
  })

  it("says with the clean-up whether the repo's own folder was updated, and if not why (#578)", () => {
    const folder = { repo: 'o/app', defaultBranch: 'main' }
    const cleaned = (fields: Record<string, unknown>): TeamEvent =>
      app('cleaned', { branch: 'hecaton/3-x', branchDeleted: true, ...fields })
    const description = describePair({
      now: NOW,
      agents: agents(),
      events: [
        cleaned({ folder: { ...folder, updated: true } }),
        cleaned({ folder: { ...folder, updated: false, reason: 'branch', branch: 'my-work' } }),
        cleaned({ folder: { ...folder, updated: false, reason: 'branch', branch: null } }),
        cleaned({ folder: { ...folder, updated: false, reason: 'changes' } }),
        cleaned({
          folder: {
            ...folder,
            updated: false,
            reason: 'refused',
            error: 'fatal: Not possible to fast-forward, aborting.'
          }
        }),
        // After a team in the main checkout, and in a log from before #578.
        cleaned({ folder: null }),
        cleaned({})
      ],
      maxRounds: 3
    })
    expect(description.timeline.map((entry) => [entry.agent, entry.text])).toEqual([
      [null, 'Cleaned up. Updated the folder of o/app to the merged main.'],
      [null, 'Cleaned up. Left the folder of o/app as it is: it is on branch my-work, not main.'],
      [null, 'Cleaned up. Left the folder of o/app as it is: it is on a detached HEAD, not main.'],
      [null, 'Cleaned up. Left the folder of o/app as it is: it has changes not committed.'],
      [
        null,
        'Cleaned up. Left the folder of o/app as it is: git could not fast-forward it: fatal: Not possible to fast-forward, aborting.'
      ],
      [null, 'Cleaned up'],
      [null, 'Cleaned up']
    ])
  })

  it('follows a pull request through review, changes and approval', () => {
    const events = [
      report('worker-1', 'implementing'),
      report('worker-1', 'pr-opened', { pr: 12, sha: 'aaa1111' }),
      report('worker-1', 'waiting')
    ]
    let d = describePair({ now: NOW, agents: agents(), events, maxRounds: 3 })
    expect(d).toMatchObject({ phase: 'in review', pullRequest: 12 })
    expect(d.agents[0]?.label).toBe('waiting for reviewer')

    events.push(report('reviewer-1', 'reviewing'))
    events.push(report('reviewer-1', 'verdict', { verdict: 'request-changes', sha: 'aaa1111' }))
    events.push(report('reviewer-1', 'waiting'))
    d = describePair({ now: NOW, agents: agents(), events, maxRounds: 3 })
    expect(d).toMatchObject({ phase: 'changes requested', round: { current: 2, max: 3 } })
    expect(d.agents[1]?.label).toBe('waiting for worker')

    events.push(report('worker-1', 'addressing-feedback'))
    const atWork = agents({ 'worker-1': { session: busy } })
    expect(describePair({ now: NOW, agents: atWork, events, maxRounds: 3 }).agents[0]?.label).toBe(
      'working'
    )

    events.push(report('worker-1', 'pr-updated', { pr: 12, sha: 'bbb2222' }))
    expect(describePair({ now: NOW, agents: agents(), events, maxRounds: 3 }).phase).toBe(
      'in review'
    )

    events.push(report('reviewer-1', 'verdict', { verdict: 'approve', sha: 'bbb2222' }))
    d = describePair({ now: NOW, agents: agents(), events, maxRounds: 3 })
    expect(d).toMatchObject({ phase: 'approved', round: { current: 2 } })
    expect(d.timeline.at(-1)).toMatchObject({ agent: 'reviewer-1', text: 'approved' })
  })

  it('says a planner is working while it plans, and words its reports on the timeline (#205)', () => {
    const planner: DescribeAgent[] = [
      { id: 'planner-1', role: 'planner', step: 'before', startedAt: STARTED, session: idle }
    ]
    const events = [report('planner-1', 'planning')]
    let d = describePair({ now: NOW, agents: planner, events, maxRounds: 3 })
    expect(d.agents.map((agent) => agent.label)).toEqual(['working'])

    events.push(report('planner-1', 'needs-you', { question: 'Archive or delete?' }))
    d = describePair({ now: NOW, agents: planner, events, maxRounds: 3 })
    expect(d).toMatchObject({
      phase: 'needs you',
      questions: [withYou('planner-1', 'Archive or delete?')]
    })

    events.push(report('planner-1', 'planning'), report('planner-1', 'planned'))
    d = describePair({ now: NOW, agents: planner, events, maxRounds: 3 })
    expect(d.questions.map((question) => [question.open, question.label])).toEqual([
      [false, 'closed']
    ])
    expect(d.timeline.map((entry) => [entry.agent, entry.text])).toEqual([
      ['planner-1', 'is planning'],
      ['planner-1', 'asks: Archive or delete?'],
      ['planner-1', 'is planning'],
      ['planner-1', 'updated the issue']
    ])
  })

  it('says a planner alone on its issue is planning, then planned, with no pull request or round (#206)', () => {
    const planner: DescribeAgent[] = [
      { id: 'planner-1', role: 'planner', step: 'before', startedAt: STARTED, session: idle }
    ]
    const events = [app('started'), report('planner-1', 'planning')]
    let d = describePair({ now: NOW, agents: planner, events, maxRounds: 3 })
    expect(d).toMatchObject({
      phase: 'planning',
      label: 'planning',
      pullRequest: null,
      round: null
    })

    events.push(report('planner-1', 'needs-you', { question: 'Archive or delete?' }))
    d = describePair({ now: NOW, agents: planner, events, maxRounds: 3 })
    expect(d.phase).toBe('needs you')

    events.push(report('planner-1', 'planned'))
    d = describePair({ now: NOW, agents: planner, events, maxRounds: 3 })
    expect(d).toMatchObject({ phase: 'planned', pullRequest: null, round: null })
  })

  it('shows the question when an agent needs you', () => {
    const d = describePair({
      now: NOW,
      agents: agents(),
      events: [report('worker-1', 'needs-you', { question: 'Include archived rows?' })],
      maxRounds: 3
    })
    expect(d).toMatchObject({
      phase: 'needs you',
      questions: [withYou('worker-1', 'Include archived rows?')]
    })
    expect(d.agents[0]?.label).toBe('needs you')
  })

  it('lets a permission prompt win over the last reported state', () => {
    const d = describePair({
      now: NOW,
      agents: agents({
        'worker-1': { session: { status: 'waiting', waitingFor: 'permission prompt' } }
      }),
      events: [report('worker-1', 'needs-you', { question: 'x?' })],
      maxRounds: 3
    })
    expect(d.phase).toBe('permission prompt')
    expect(d.agents[0]?.label).toBe('permission prompt')
  })

  it('ignores rejected reports, and counts them', () => {
    const d = describePair({
      now: NOW,
      agents: agents(),
      events: [
        report('worker-1', 'implementing'),
        report('worker-1', 'verdict', { verdict: 'approve', sha: 'x' }, 'not-allowed'),
        report('reviewer-1', 'pr-opened', { pr: 99, sha: 'x' }, 'wrong-token')
      ],
      maxRounds: 3
    })
    expect(d).toMatchObject({ phase: 'implementing', pullRequest: null, rejected: 2 })
    expect(d.timeline).toHaveLength(1)
  })

  it('orders reports by when they were made, not when they were read', () => {
    const opened = report('worker-1', 'pr-opened', { pr: 7, sha: 'a' })
    const started = report('worker-1', 'implementing')
    // `started` was made after `opened`, but read first.
    const d = describePair({ now: NOW, agents: agents(), events: [started, opened], maxRounds: 3 })
    expect(d.timeline.map((entry) => entry.text)).toEqual(['opened PR #7', 'started working'])
    // Idle after its latest report, a report of work, it is interrupted (#518).
    expect(d.agents[0]?.label).toBe('interrupted')
  })

  it('shows a failed agent and a stopped session', () => {
    const d = describePair({
      now: NOW,
      agents: agents({ 'reviewer-1': { session: { status: null, waitingFor: null } } }),
      events: [report('worker-1', 'failed', { reason: 'No simulator' })],
      maxRounds: 3
    })
    expect(d.phase).toBe('failed')
    expect(d.agents.map((agent) => agent.label)).toEqual(['failed', 'stopped'])
  })

  it('shows a busy session as working, whatever it last reported (#88)', () => {
    const events = [
      report('worker-1', 'pr-opened', { pr: 12, sha: 'aaa1111' }),
      report('worker-1', 'waiting')
    ]
    const label = (session: DescribeAgent['session']): string | undefined =>
      describePair({ now: NOW, agents: agents({ 'worker-1': { session } }), events, maxRounds: 3 })
        .agents[0]?.label
    expect(label(idle)).toBe('waiting for reviewer')
    expect(label(busy)).toBe('working')
    // Until the session list has loaded, the reports decide.
    expect(label('unknown')).toBe('waiting for reviewer')
  })

  it('stops saying an agent waits for the other once it was handed something (#88)', () => {
    const events = [
      report('worker-1', 'pr-opened', { pr: 12, sha: 'aaa1111' }),
      report('worker-1', 'waiting'),
      report('reviewer-1', 'verdict', { verdict: 'approve', sha: 'aaa1111' }),
      report('reviewer-1', 'waiting'),
      app('handoff-delivered', { source: 'reviewer-1 verdict x', to: 'worker-1' })
    ]
    const labels = (worker: DescribeAgent['session']): (string | undefined)[] =>
      describePair({
        now: NOW,
        agents: agents({ 'worker-1': { session: worker } }),
        events,
        maxRounds: 3
      }).agents.map((agent) => agent.label)
    // The worker read the approval and stopped, as its role says.
    expect(labels(idle)).toEqual(['idle', 'waiting for worker'])
    expect(labels(busy)).toEqual(['working', 'waiting for worker'])

    // A fix asked for by the app, too, and its next report counts again.
    events.push(
      app('handoff-delivered', { source: 'app checks-failed 12 aaa1111', to: 'worker-1' })
    )
    expect(labels(idle)[0]).toBe('idle')
    events.push(report('worker-1', 'pr-updated', { pr: 12, sha: 'bbb2222' }))
    expect(labels(idle)[0]).toBe('waiting for reviewer')
  })

  it('keeps a question the pair as a whole needs you for while the session finishes its turn', () => {
    const d = describePair({
      now: NOW,
      agents: agents({ 'worker-1': { session: busy } }),
      events: [report('worker-1', 'needs-you', { question: 'Squash or not?' })],
      maxRounds: 3
    })
    // Its badge is honest, and nothing merges meanwhile.
    expect(d.agents[0]?.label).toBe('working')
    expect(d).toMatchObject({
      phase: 'needs you',
      questions: [withYou('worker-1', 'Squash or not?')]
    })
  })

  it('words waiting from the roles waited for, for a team of any size', () => {
    const team: DescribeAgent[] = [
      ...agents(),
      // At review, whether or not its approval counts (#198).
      {
        id: 'tester-1',
        role: 'tester',
        step: 'review',
        session: idle,
        startedAt: STARTED
      }
    ]
    const d = describePair({
      now: NOW,
      agents: team,
      events: [report('worker-1', 'pr-opened', { pr: 3, sha: 'a' })],
      maxRounds: 5
    })
    expect(d.agents[0]?.label).toBe('waiting for reviewer and tester')
  })

  it('never shows a round past the maximum', () => {
    const events = [1, 2, 3, 4].map(() =>
      report('reviewer-1', 'verdict', { verdict: 'request-changes', sha: 'a' })
    )
    expect(describePair({ now: NOW, agents: agents(), events, maxRounds: 3 }).round).toEqual({
      current: 3,
      max: 3
    })
  })

  it('counts a session not listed yet as working, just after its start', () => {
    const d = describePair({
      now: STARTED + UNLISTED_GRACE_MS - 1,
      agents: agents({ 'worker-1': { session: 'unlisted' } }),
      events: [],
      maxRounds: 3
    })
    expect(d.phase).toBe('implementing')
    expect(d.agents[0]?.state).toEqual({ kind: 'working' })
  })

  it('shows a session missing from the list past the grace as gone, whatever was last reported', () => {
    const d = describePair({
      now: STARTED + UNLISTED_GRACE_MS,
      agents: agents({ 'worker-1': { session: 'unlisted' } }),
      events: [report('worker-1', 'implementing')],
      maxRounds: 3
    })
    expect(d.phase).toBe('session gone')
    expect(d.agents[0]).toMatchObject({ state: { kind: 'vanished' }, label: 'session gone' })
  })

  it('shows an unlisted session with no start time as gone', () => {
    const d = describePair({
      now: NOW,
      agents: agents({ 'worker-1': { session: 'unlisted', startedAt: null } }),
      events: [],
      maxRounds: 3
    })
    expect(d.agents[0]?.label).toBe('session gone')
  })

  it('shows the round limit once changes were requested maxRounds times', () => {
    const d = describePair({
      now: NOW,
      agents: agents(),
      events: [
        report('worker-1', 'pr-opened', { pr: 12, sha: 'a' }),
        report('reviewer-1', 'verdict', { verdict: 'request-changes', sha: 'a' })
      ],
      maxRounds: 1
    })
    expect(d).toMatchObject({ phase: 'round limit', round: { current: 1, max: 1 } })
  })

  describe('a planning round at the round limit (#207)', () => {
    const team = (planner: Partial<DescribeAgent> | null = null): DescribeAgent[] => [
      ...agents(),
      ...(planner
        ? [
            {
              id: 'planner-1',
              role: 'planner',
              step: 'before' as const,
              startedAt: STARTED,
              session: busy,
              ...planner
            }
          ]
        : [])
    ]
    const atLimit = (): TeamEvent[] => [
      report('worker-1', 'pr-opened', { pr: 12, sha: 'a' }),
      report('worker-1', 'waiting'),
      report('reviewer-1', 'verdict', { verdict: 'request-changes', sha: 'a' }),
      report('reviewer-1', 'waiting')
    ]

    it('shows the round limit with the planner off, as before', () => {
      const d = describePair({ now: NOW, agents: team(), events: atLimit(), maxRounds: 1 })
      expect(d).toMatchObject({ phase: 'round limit', label: 'round limit' })
    })

    it('is planning with the planner on, before its round has begun and while it runs', () => {
      const events = atLimit()
      let d = describePair({
        now: NOW,
        agents: team(),
        events,
        maxRounds: 1,
        beforeStepOn: true
      })
      expect(d).toMatchObject({ phase: 'planning', label: 'planning', round: { current: 1 } })

      events.push(app('planning-started', { reason: 'round-limit', agent: 'planner-1' }))
      events.push(report('planner-1', 'planning'))
      // Begun, it runs on also with the planner switched off meanwhile.
      for (const beforeStepOn of [true, false]) {
        d = describePair({ now: NOW, agents: team({}), events, maxRounds: 1, beforeStepOn })
        expect(d).toMatchObject({ phase: 'planning', label: 'planning' })
      }
      expect(d.timeline.map((entry) => entry.text)).toContain('Planning round started')
    })

    it('has the worker and the reviewer wait for the planner, while it plans and while it asks', () => {
      const events = [
        ...atLimit(),
        app('planning-started', { reason: 'round-limit', agent: 'planner-1' }),
        report('planner-1', 'planning')
      ]
      let d = describePair({ now: NOW, agents: team({}), events, maxRounds: 1 })
      expect(d.agents.map((agent) => [agent.id, agent.label])).toEqual([
        ['worker-1', 'waiting for planner'],
        ['reviewer-1', 'waiting for planner'],
        ['planner-1', 'working']
      ])

      events.push(report('planner-1', 'needs-you', { question: 'Which colour?' }))
      d = describePair({ now: NOW, agents: team({ session: idle }), events, maxRounds: 1 })
      expect(d).toMatchObject({
        phase: 'needs you',
        questions: [withYou('planner-1', 'Which colour?')]
      })
      expect(d.agents.map((agent) => agent.label)).toEqual([
        'waiting for planner',
        'waiting for planner',
        'needs you'
      ])
    })

    it('starts the count over at planned: round 1 again', () => {
      const events = [
        ...atLimit(),
        app('planning-started', { reason: 'round-limit', agent: 'planner-1' }),
        report('planner-1', 'planned'),
        app('handoff-delivered', { source: 'planner-1 planned', to: 'worker-1' })
      ]
      const d = describePair({
        now: NOW,
        agents: team({ session: idle }),
        events,
        maxRounds: 1,
        beforeStepOn: true
      })
      expect(d).toMatchObject({ phase: 'changes requested', round: { current: 1, max: 1 } })
      expect(d.agents.map((agent) => agent.label)).toEqual(['idle', 'waiting for worker', 'idle'])

      // maxRounds more change requests reach the limit again.
      events.push(report('worker-1', 'pr-updated', { pr: 12, sha: 'b' }))
      events.push(report('reviewer-1', 'verdict', { verdict: 'request-changes', sha: 'b' }))
      expect(
        describePair({ now: NOW, agents: team({ session: idle }), events, maxRounds: 1 }).phase
      ).toBe('round limit')
      expect(
        describePair({
          now: NOW,
          agents: team({ session: idle }),
          events,
          maxRounds: 1,
          beforeStepOn: true
        }).phase
      ).toBe('planning')
    })
  })

  it('goes by the reports while the session list has not loaded, and shows no session as gone', () => {
    const d = describePair({
      now: NOW,
      agents: agents({ 'worker-1': { session: 'unknown' }, 'reviewer-1': { session: 'unknown' } }),
      events: [report('worker-1', 'pr-opened', { pr: 12, sha: 'a' })],
      maxRounds: 3
    })
    expect(d.phase).toBe('in review')
    expect(d.agents.map((agent) => agent.label)).toEqual(['waiting for reviewer', 'working'])
  })

  describe('once approved (#89)', () => {
    const LABELS: Record<GateName, string> = {
      approved: 'Approved',
      checks: 'Checks',
      conflicts: 'Conflicts',
      blockers: 'Blockers',
      'main-healthy': 'Main healthy'
    }
    /** Every gate of a project with all four on. */
    const ALL_ON: GateName[] = ['approved', 'checks', 'blockers', 'main-healthy']
    /** The gates `on`, open unless named with what they wait for. */
    function gates(closed: Partial<Record<GateName, string[]>> = {}, on = ALL_ON): Gate[] {
      return on.map((name) => {
        const waitingFor = closed[name]
        return waitingFor
          ? { name, label: LABELS[name], open: false, reason: 'Closed.', waitingFor }
          : { name, label: LABELS[name], open: true, reason: 'Open.' }
      })
    }
    function merge(change: Partial<DescribeMerge> = {}): DescribeMerge {
      return {
        gates: gates(),
        autoMerge: false,
        held: false,
        merging: false,
        merged: false,
        ...change
      }
    }
    // The worker opened PR #12, the reviewer approved it, and the worker was
    // handed the verdict and stopped, as its role says.
    function approvedEvents(): TeamEvent[] {
      return [
        report('worker-1', 'pr-opened', { pr: 12, sha: 'aaa1111' }),
        report('worker-1', 'waiting'),
        report('reviewer-1', 'verdict', { verdict: 'approve', sha: 'aaa1111' }),
        report('reviewer-1', 'waiting'),
        app('handoff-delivered', { source: 'reviewer-1 verdict x', to: 'worker-1' })
      ]
    }
    function describeWith(
      change: Partial<DescribeMerge> | null,
      events = approvedEvents(),
      team = agents()
    ) {
      return describePair({
        now: NOW,
        agents: team,
        events,
        maxRounds: 3,
        merge: change === null ? null : merge(change)
      })
    }
    const labels = (d: ReturnType<typeof describePair>) => d.agents.map((agent) => agent.label)

    it('says approved, and what it waits for, while a gate is closed', () => {
      const cases: [Partial<Record<GateName, string[]>>, string][] = [
        [{ checks: ['checks'] }, 'approved, waiting for checks'],
        [{ blockers: ['#12'] }, 'approved, waiting for #12'],
        [{ 'main-healthy': ['main'] }, 'approved, waiting for main'],
        [{ blockers: ['#12', 'o/lib#2'] }, 'approved, waiting for #12 and o/lib#2'],
        [
          { checks: ['checks'], blockers: ['#12'], 'main-healthy': ['main'] },
          'approved, waiting for checks, #12 and main'
        ]
      ]
      for (const [closed, label] of cases) {
        const d = describeWith({ gates: gates(closed) })
        expect(d).toMatchObject({ phase: 'approved', label })
        expect(labels(d)).toEqual([label, label])
        expect(d.agents[1]?.state).toEqual({
          kind: 'approved',
          waitingFor: label.replace('approved, waiting for ', '').split(/, | and /)
        })
      }
    })

    it('names a closed gate by its label when it does not say what it waits for', () => {
      const closed = gates().map((gate) =>
        gate.name === 'checks' ? { ...gate, open: false } : gate
      )
      expect(describeWith({ gates: closed }).label).toBe('approved, waiting for checks')
    })

    it('waits for no gate the project has off (#197)', () => {
      const without = (...off: GateName[]) => ALL_ON.filter((name) => !off.includes(name))
      // Checks off: Conflicts in its place.
      const conflicts = gates({ conflicts: ['conflicts'] }, [
        'approved',
        'conflicts',
        'blockers',
        'main-healthy'
      ])
      expect(describeWith({ gates: conflicts }).label).toBe('approved, waiting for conflicts')
      expect(
        describeWith({ gates: gates({ blockers: ['#12'] }, without('main-healthy')) }).label
      ).toBe('approved, waiting for #12')
      expect(describeWith({ gates: gates({}, without('blockers', 'main-healthy')) }).label).toBe(
        'ready to merge'
      )
    })

    it('says ready to merge with the Approved gate off, once the gates it has are open (#197)', () => {
      const d = describeWith({ gates: gates({}, ['checks', 'blockers', 'main-healthy']) })
      expect(d).toMatchObject({ phase: 'ready to merge', label: 'ready to merge' })
      expect(labels(d)).toEqual(['ready to merge', 'ready to merge'])
      expect(
        describeWith({ gates: gates({ checks: ['checks'] }, ['checks', 'blockers']) }).label
      ).toBe('approved, waiting for checks')
    })

    it('says ready to merge once every gate is open and auto-merge is off', () => {
      const d = describeWith({})
      expect(d).toMatchObject({ phase: 'ready to merge', label: 'ready to merge' })
      expect(labels(d)).toEqual(['ready to merge', 'ready to merge'])
    })

    it('says merging once every gate is open and auto-merge is on', () => {
      const d = describeWith({ autoMerge: true })
      expect(d).toMatchObject({ phase: 'merging', label: 'merging' })
      expect(labels(d)).toEqual(['merging', 'merging'])
    })

    it('says ready to merge when auto-merge is on but something holds it back', () => {
      expect(describeWith({ autoMerge: true, held: true }).phase).toBe('ready to merge')
    })

    it('says ready to merge, not merging, while a question is open, also one with the lead (#213)', () => {
      const lead: DescribeAgent = {
        id: 'taskmaster-1',
        role: 'taskmaster',
        step: 'lead',
        startedAt: STARTED,
        session: busy
      }
      const skip = report('taskmaster-1', 'request', { request: 'skip-step', step: 'before' })
      const events = [
        skip,
        app('request-done', {
          request: requestSource(skip.line),
          step: 'before',
          outcome: 'skipped'
        }),
        ...approvedEvents(),
        report('reviewer-1', 'needs-you', { question: 'x?' })
      ]
      const d = describeWith({ autoMerge: true }, events, [lead, ...agents()])
      expect(d.phase).toBe('ready to merge')
      expect(d.agents.find((agent) => agent.id === 'reviewer-1')?.label).toBe(
        'asked the taskmaster'
      )
    })

    it('says merging while the app merges it from the button', () => {
      expect(labels(describeWith({ merging: true }))).toEqual(['merging', 'merging'])
    })

    it('says merged until it is cleaned up', () => {
      const d = describeWith({ merged: true, gates: null })
      expect(d).toMatchObject({ phase: 'merged', label: 'merged' })
      expect(labels(d)).toEqual(['merged', 'merged'])
    })

    it('goes back to the usual wording after a new push', () => {
      const events = approvedEvents()
      events.push(report('worker-1', 'pr-updated', { pr: 12, sha: 'bbb2222' }))
      // The gates may still read the old head for a moment: the log decides.
      const d = describeWith({}, events)
      expect(d).toMatchObject({ phase: 'in review', label: 'in review' })
      expect(labels(d)).toEqual(['waiting for reviewer', 'waiting for worker'])
    })

    it('goes back to the usual wording after changes are requested', () => {
      const events = approvedEvents()
      events.push(report('reviewer-1', 'verdict', { verdict: 'request-changes', sha: 'aaa1111' }))
      const d = describeWith({}, events)
      expect(d.phase).toBe('changes requested')
      expect(labels(d)).toEqual(['idle', 'waiting for worker'])
    })

    it('keeps the usual wording while the Approved gate does not agree', () => {
      // A push nobody reported yet: the approval is of an older commit.
      const d = describeWith({ gates: gates({ approved: ['approval'] }) })
      expect(d).toMatchObject({ phase: 'approved', label: 'approved' })
      expect(labels(d)).toEqual(['idle', 'waiting for worker'])
    })

    it('keeps the usual wording before the gates are gathered, or without them', () => {
      for (const change of [{ gates: null }, null]) {
        const d = describeWith(change)
        expect(d.label).toBe('approved')
        expect(labels(d)).toEqual(['idle', 'waiting for worker'])
      }
    })

    // #215: the worker posts its sign-off on the approval, reports it and stops.
    it('shows a sign-off as "signed off", and leaves the pair approved', () => {
      const events = [...approvedEvents(), report('worker-1', 'signed-off', { pr: 12 })]
      const before = describeWith(null, events)
      expect(before).toMatchObject({ phase: 'approved', label: 'approved', rejected: 0 })
      expect(before.timeline.at(-1)).toMatchObject({ agent: 'worker-1', text: 'signed off' })
      // Done with the pull request: idle, as a worker that stops on an approval is.
      expect(labels(before)).toEqual(['idle', 'waiting for worker'])
      const unknown = describeWith(null, events, agents({ 'worker-1': { session: 'unknown' } }))
      expect(labels(unknown)).toEqual(['idle', 'waiting for worker'])
      // The approved pair's own badges take over, as before.
      const gathered = describeWith({ gates: gates({ checks: ['checks'] }) }, events)
      expect(gathered).toMatchObject({ phase: 'approved', label: 'approved, waiting for checks' })
      expect(labels(gathered)).toEqual([
        'approved, waiting for checks',
        'approved, waiting for checks'
      ])
    })

    it('leaves an agent at work, or on a permission prompt, as it is', () => {
      const team = agents({
        'worker-1': { session: busy },
        'reviewer-1': { session: { status: 'waiting', waitingFor: 'permission prompt' } }
      })
      const d = describeWith({ gates: gates({ checks: ['checks'] }) }, approvedEvents(), team)
      expect(labels(d)).toEqual(['working', 'permission prompt'])
      // A permission prompt needs you first.
      expect(d.phase).toBe('permission prompt')

      const working = describeWith(
        { gates: gates({ checks: ['checks'] }) },
        approvedEvents(),
        agents({ 'worker-1': { session: busy } })
      )
      expect(labels(working)).toEqual(['working', 'approved, waiting for checks'])
      expect(working.label).toBe('approved, waiting for checks')
    })
  })

  describe('a team with no review step (#198)', () => {
    // A made-up name: nothing passes by being called worker.
    const alone = (change: Partial<DescribeAgent> = {}): DescribeAgent[] => [
      {
        id: 'zebra-1',
        role: 'zebra',
        step: 'build',
        startedAt: STARTED,
        session: idle,
        ...change
      }
    ]
    const opened = (): TeamEvent[] => [
      report('zebra-1', 'implementing'),
      report('zebra-1', 'pr-opened', { pr: 12, sha: 'aaa1111' }),
      report('zebra-1', 'waiting')
    ]
    const gate = (name: GateName, label: string, waitingFor?: string[]): Gate =>
      waitingFor
        ? { name, label, open: false, reason: 'Closed.', waitingFor }
        : { name, label, open: true, reason: 'Open.' }
    // With the Approved gate on, your click on Merge is the approval: it is open.
    const yourClick = gate('approved', 'Approved')
    function merge(change: Partial<DescribeMerge> = {}): DescribeMerge {
      return {
        gates: [yourClick, gate('checks', 'Checks'), gate('blockers', 'Blockers')],
        autoMerge: false,
        held: false,
        merging: false,
        merged: false,
        ...change
      }
    }
    const describeAlone = (change: Partial<DescribeMerge> | null, events = opened()) =>
      describePair({
        now: NOW,
        agents: alone(),
        events,
        maxRounds: 3,
        merge: change === null ? null : merge(change)
      })

    it('is implementing until the pull request, and has no rounds', () => {
      const d = describePair({
        now: NOW,
        agents: alone({ session: busy }),
        events: [report('zebra-1', 'implementing')],
        maxRounds: 3
      })
      expect(d).toMatchObject({ phase: 'implementing', label: 'implementing', round: null })
      expect(d.agents.map((agent) => agent.label)).toEqual(['working'])
    })

    it('waits for the closed gates once the pull request is reported, never in review', () => {
      const cases: [Gate[], string][] = [
        [
          [yourClick, gate('checks', 'Checks', ['checks']), gate('blockers', 'Blockers')],
          'waiting for checks'
        ],
        [
          [
            yourClick,
            gate('checks', 'Checks', ['checks']),
            gate('main-healthy', 'Main healthy', ['main'])
          ],
          'waiting for checks and main'
        ]
      ]
      for (const [gates, label] of cases) {
        const d = describeAlone({ gates })
        expect(d).toMatchObject({ phase: 'waiting to merge', label, pullRequest: 12, round: null })
        expect(d.agents.map((agent) => agent.label)).toEqual([label])
      }
    })

    it('says only that it waits while the gates are not read yet', () => {
      for (const change of [{ gates: null }, null]) {
        const d = describeAlone(change)
        expect(d).toMatchObject({ phase: 'waiting to merge', label: 'waiting to merge' })
        expect(d.agents.map((agent) => agent.label)).toEqual(['waiting'])
      }
    })

    it('says ready to merge once every gate is open, with the Approved gate on', () => {
      const d = describeAlone({})
      expect(d).toMatchObject({ phase: 'ready to merge', label: 'ready to merge' })
      expect(d.agents.map((agent) => agent.label)).toEqual(['ready to merge'])
    })

    it('goes from waiting to merging by itself with auto-merge on and the Approved gate off', () => {
      const off = (closed?: string[]) => [
        gate('checks', 'Checks', closed),
        gate('blockers', 'Blockers')
      ]
      expect(describeAlone({ autoMerge: true, gates: off(['checks']) }).label).toBe(
        'waiting for checks'
      )
      const d = describeAlone({ autoMerge: true, gates: off() })
      expect(d).toMatchObject({ phase: 'merging', label: 'merging' })
    })

    it('says merging while the app merges it, and merged until it is cleaned up', () => {
      expect(describeAlone({ merging: true })).toMatchObject({ phase: 'merging', label: 'merging' })
      expect(describeAlone({ merged: true, gates: null })).toMatchObject({
        phase: 'merged',
        label: 'merged'
      })
    })

    it('never says in review, approved or waiting for a reviewer, also after a push', () => {
      const events = opened()
      events.push(report('zebra-1', 'pr-updated', { pr: 12, sha: 'bbb2222' }))
      events.push(report('zebra-1', 'waiting'))
      for (const change of [null, { gates: null }, {}, { autoMerge: true }]) {
        const d = describeAlone(change, events)
        for (const text of [d.label, ...d.agents.map((agent) => agent.label)]) {
          expect(text).not.toMatch(/review|approved|changes requested/)
        }
      }
    })

    it('leaves an agent at work as it is', () => {
      const d = describePair({
        now: NOW,
        agents: alone({ session: busy }),
        events: opened(),
        maxRounds: 3,
        merge: merge({ gates: [yourClick, gate('checks', 'Checks', ['checks'])] })
      })
      expect(d.label).toBe('waiting for checks')
      expect(d.agents.map((agent) => agent.label)).toEqual(['working'])
    })
  })
})

// #217: the after step. A made-up name at after: nothing passes by being called librarian.
describe('describePair: the after step (#217)', () => {
  const heron = (change: Partial<DescribeAgent> = {}): DescribeAgent => ({
    id: 'heron-1',
    role: 'heron',
    step: 'after',
    startedAt: null,
    session: null,
    ...change
  })
  const open: Gate[] = [
    { name: 'approved', label: 'Approved', open: true, reason: 'Open.' },
    { name: 'checks', label: 'Checks', open: true, reason: 'Open.' }
  ]
  const hold = { role: 'heron', reason: 'Waiting for the heron.' }
  const merge = (change: Partial<DescribeMerge> = {}): DescribeMerge => ({
    gates: open,
    autoMerge: true,
    held: false,
    merging: false,
    merged: false,
    hold,
    ...change
  })
  function signedOff(): TeamEvent[] {
    return [
      report('worker-1', 'pr-opened', { pr: 12, sha: 'aaa1111' }),
      report('worker-1', 'waiting'),
      report('reviewer-1', 'verdict', { verdict: 'approve', sha: 'aaa1111' }),
      report('reviewer-1', 'waiting'),
      app('handoff-delivered', { source: 'reviewer-1 verdict x', to: 'worker-1' }),
      report('worker-1', 'signed-off', { pr: 12 })
    ]
  }
  const labels = (d: ReturnType<typeof describePair>) => d.agents.map((agent) => agent.label)

  it('waits for the agent at after, by its role, while the merge is held', () => {
    const d = describePair({
      now: NOW,
      agents: [...agents(), heron()],
      events: signedOff(),
      maxRounds: 3,
      merge: merge()
    })
    expect(d).toMatchObject({ phase: 'approved', label: 'approved, waiting for heron' })
    expect(labels(d)).toEqual([
      'approved, waiting for heron',
      'approved, waiting for heron',
      'not started'
    ])
    // Never "merging" while it is held, even with auto-merge on.
    expect(
      labels(
        describePair({
          now: NOW,
          agents: agents(),
          events: signedOff(),
          maxRounds: 3,
          merge: merge({ hold: null })
        })
      )
    ).toEqual(['merging', 'merging'])
  })

  it('names the hold after the closed gates', () => {
    const closed: Gate[] = [
      open[0] as Gate,
      { name: 'checks', label: 'Checks', open: false, reason: 'Running.', waitingFor: ['checks'] }
    ]
    const d = describePair({
      now: NOW,
      agents: [...agents(), heron()],
      events: signedOff(),
      maxRounds: 3,
      merge: merge({ gates: closed })
    })
    expect(d.label).toBe('approved, waiting for checks and heron')
  })

  it('shows its reports in the history, with the app starting it', () => {
    const events = [
      ...signedOff(),
      app('after-step-started', { agent: 'heron-1', pr: 12 }),
      report('heron-1', 'filing'),
      report('heron-1', 'nothing-to-file')
    ]
    const d = describePair({
      now: NOW,
      agents: [...agents(), heron({ startedAt: STARTED, session: busy })],
      events,
      maxRounds: 3
    })
    expect(d.timeline.slice(-3).map((entry) => [entry.agent, entry.text])).toEqual([
      [null, 'After step started'],
      ['heron-1', 'started on the wiki'],
      ['heron-1', 'found nothing to file']
    ])
    expect(d.rejected).toBe(0)
  })

  it('says in the history that the lead was asked, and that it did not decide (#219)', () => {
    const events = [
      ...signedOff(),
      app('handoff-delivered', { source: 'app after-step 12', to: 'falcon-1' }),
      app('after-step-started', { agent: 'heron-1', pr: 12, undecided: 'falcon', role: 'heron' })
    ]
    const d = describePair({ now: NOW, agents: [...agents(), heron()], events, maxRounds: 3 })
    expect(d.timeline.slice(-2)).toEqual([
      { time: events.at(-2)?.line.time, agent: null, text: 'After step put to falcon-1' },
      {
        time: events.at(-1)?.line.time,
        agent: null,
        text: 'The falcon did not decide. The heron runs.'
      }
    ])
  })

  it('says working while it files, interrupted if it rests there (#518), and idle once it found nothing to file', () => {
    const filing = [...signedOff(), report('heron-1', 'filing')]
    const atWork = [...agents(), heron({ startedAt: STARTED, session: busy })]
    expect(
      describePair({ now: NOW, agents: atWork, events: filing, maxRounds: 3 }).agents[2]?.label
    ).toBe('working')
    const agentsNow = [...agents(), heron({ startedAt: STARTED, session: idle })]
    expect(
      describePair({ now: NOW, agents: agentsNow, events: filing, maxRounds: 3 }).agents[2]?.label
    ).toBe('interrupted')
    const nothing = [...filing, report('heron-1', 'nothing-to-file')]
    expect(
      describePair({ now: NOW, agents: agentsNow, events: nothing, maxRounds: 3 }).agents[2]?.label
    ).toBe('idle')
  })

  it('puts the pair back in review on its push, and the reviewer waits for it, with no new round', () => {
    const events = [
      ...signedOff(),
      report('heron-1', 'filing'),
      report('heron-1', 'pr-updated', { pr: 12, sha: 'ccc3333' }),
      report('heron-1', 'waiting'),
      report('reviewer-1', 'verdict', { verdict: 'request-changes', sha: 'ccc3333' }),
      report('reviewer-1', 'waiting')
    ]
    const d = describePair({
      now: NOW,
      agents: [...agents(), heron({ startedAt: STARTED, session: idle })],
      events: events.slice(0, -2),
      maxRounds: 3
    })
    expect(d).toMatchObject({ phase: 'in review', round: { current: 1, max: 3 } })
    expect(d.agents[2]?.label).toBe('waiting for reviewer')
    const asked = describePair({
      now: NOW,
      agents: [...agents(), heron({ startedAt: STARTED, session: idle })],
      events,
      maxRounds: 3
    })
    expect(asked).toMatchObject({ phase: 'changes requested', round: { current: 2, max: 3 } })
    expect(asked.agents[1]?.label).toBe('waiting for heron')
  })
})

describe('describePair: requests (#208)', () => {
  it("shows a request and the app's answer on the timeline, and the request changes no badge", () => {
    clock = 0
    const lead: DescribeAgent = {
      id: 'taskmaster-1',
      role: 'taskmaster',
      step: 'lead',
      startedAt: STARTED,
      session: idle
    }
    const events = [
      report('worker-1', 'implementing'),
      report('worker-1', 'waiting'),
      report('taskmaster-1', 'request', { request: 'skip-step', step: 'before' }),
      app('request-done', {
        request: 'r',
        step: 'before',
        outcome: 'skipped',
        text: 'skipped the before step.'
      }),
      report('worker-1', 'request', { request: 'start-step', step: 'before' }),
      app('request-refused', {
        request: 'r',
        reason: 'Only the role that leads the issue can make a request.'
      })
    ]
    const d = describePair({ now: NOW, agents: [lead, ...agents()], events, maxRounds: 3 })
    expect(d.timeline.slice(2).map((entry) => [entry.agent, entry.text])).toEqual([
      ['taskmaster-1', 'asked to skip the before step'],
      [null, 'Done: skipped the before step.'],
      ['worker-1', 'asked to start the before step'],
      [null, 'Refused: Only the role that leads the issue can make a request.']
    ])
    // Its last report still says where the worker stands.
    expect(d.agents.find((agent) => agent.id === 'worker-1')?.label).toBe('waiting for reviewer')
    expect(d.phase).toBe('implementing')
  })

  // #432: what the lead chose, for which step, and what the app kept for whom.
  it("shows a choice of a model and effort and the app's answer, and the choice settles nothing", () => {
    clock = 0
    const lead: DescribeAgent = {
      id: 'taskmaster-1',
      role: 'taskmaster',
      step: 'lead',
      startedAt: STARTED,
      session: idle
    }
    const events = [
      report('taskmaster-1', 'request', {
        request: 'choose',
        step: 'build',
        model: 'sonnet',
        effort: 'high'
      }),
      app('request-done', {
        request: 'r',
        step: 'build',
        outcome: 'chose',
        model: 'sonnet',
        effort: 'high',
        text: 'chose sonnet, high effort for the Worker.'
      }),
      report('taskmaster-1', 'request', { request: 'choose', step: 'review', effort: 'max' })
    ]
    const d = describePair({ now: NOW, agents: [lead], events, maxRounds: 3 })
    expect(d.timeline.map((entry) => [entry.agent, entry.text])).toEqual([
      ['taskmaster-1', 'asked to choose sonnet, high effort for the build step'],
      [null, 'Done: chose sonnet, high effort for the Worker.'],
      ['taskmaster-1', 'asked to choose max effort for the review step']
    ])
    // A choice is no decision about the before step: the team is still deciding.
    expect(d.phase).toBe('deciding')
  })

  // #222: which role the lead picked, for which step, and the app's answer with its title.
  it("shows a pick of the role that runs a step and the app's answer, and the pick settles nothing", () => {
    clock = 0
    const lead: DescribeAgent = {
      id: 'taskmaster-1',
      role: 'taskmaster',
      step: 'lead',
      startedAt: STARTED,
      session: idle
    }
    const events = [
      report('taskmaster-1', 'request', { request: 'pick', step: 'build', name: 'game-dev' }),
      app('request-done', {
        request: 'r',
        step: 'build',
        outcome: 'picked',
        role: 'game-dev',
        text: 'picked Game dev for the build step.'
      })
    ]
    const d = describePair({ now: NOW, agents: [lead], events, maxRounds: 3 })
    expect(d.timeline.map((entry) => [entry.agent, entry.text])).toEqual([
      ['taskmaster-1', 'asked to pick game-dev for the build step'],
      [null, 'Done: picked Game dev for the build step.']
    ])
    // A pick is no decision about the before step: the team is still deciding.
    expect(d.phase).toBe('deciding')
  })
})

describe('describePair: answers (#209)', () => {
  it('shows an answer, the app saving it and its delivery on the timeline, with none of its text', () => {
    clock = 0
    const lead: DescribeAgent = {
      id: 'taskmaster-1',
      role: 'taskmaster',
      step: 'lead',
      startedAt: STARTED,
      session: idle
    }
    const file = '001-taskmaster-1-to-worker-1.md'
    const asked = [
      report('worker-1', 'implementing'),
      report('worker-1', 'needs-you', { question: 'Where is the date helper?' })
    ]
    const answer = report('taskmaster-1', 'request', {
      request: 'answer',
      to: 'worker-1',
      text: 'In src/shared/dates.ts.\n'
    })
    const events = [
      ...asked,
      answer,
      app('request-done', {
        request: requestSource(answer.kind === 'agent' ? answer.line : { agent: '', time: '' }),
        outcome: 'answered',
        agent: 'worker-1',
        fromRole: 'taskmaster',
        message: file,
        text: `saved ${file} for worker-1.`
      }),
      app('handoff-delivered', { source: 'r', to: 'worker-1', text: 'x', message: file }),
      app('handoff-delivered', { source: 'worker-1 pr-updated t', to: 'reviewer-1', text: 'x' })
    ]
    const d = describePair({ now: NOW, agents: [lead, ...agents()], events, maxRounds: 3 })
    expect(d.timeline.slice(2).map((entry) => [entry.agent, entry.text])).toEqual([
      ['taskmaster-1', 'answered worker-1'],
      [null, `Done: saved ${file} for worker-1.`],
      [null, 'Answer delivered to worker-1'],
      [null, 'Hand-off delivered']
    ])
    expect(JSON.stringify(d.timeline)).not.toContain('dates.ts')
    // The answer is for the worker, not you (#213): it is idle until it
    // reads it, and the Questions list has the answer in full.
    expect(d.agents.find((agent) => agent.id === 'worker-1')?.state.kind).toBe('idle')
    expect(d.phase).not.toBe('needs you')
    expect(d.questions).toEqual([
      expect.objectContaining({
        agent: 'worker-1',
        open: true,
        state: 'answered',
        label: 'answered',
        note: { role: 'taskmaster', text: 'In src/shared/dates.ts.\n' }
      })
    ])
  })
})

describe('describePair: a team led by a taskmaster (#211)', () => {
  const lead = (change: Partial<DescribeAgent> = {}): DescribeAgent => ({
    id: 'taskmaster-1',
    role: 'taskmaster',
    step: 'lead',
    startedAt: STARTED,
    session: idle,
    ...change
  })
  /** The worker and the reviewer, not started yet. */
  const notYet = () => agents({ 'worker-1': { session: null }, 'reviewer-1': { session: null } })
  const planner: DescribeAgent = {
    id: 'planner-1',
    role: 'planner',
    step: 'before',
    startedAt: STARTED,
    session: busy
  }
  function done(step: string, outcome: string): TeamEvent {
    return app('request-done', {
      request: 'r',
      step,
      outcome,
      text: `${outcome} the ${step} step.`
    })
  }
  const skipped = () => [
    app('started'),
    report('taskmaster-1', 'request', { request: 'skip-step', step: 'before' }),
    done('before', 'skipped')
  ]
  const describeLed = (team: DescribeAgent[], events: TeamEvent[]) =>
    describePair({ now: NOW, agents: team, events, maxRounds: 3 })
  const labelOf = (d: ReturnType<typeof describePair>, id: string) =>
    d.agents.find((agent) => agent.id === id)?.label

  it('is deciding until the before step is settled, its lead working while it decides', () => {
    clock = 0
    const d = describeLed([lead({ session: busy }), ...notYet()], [app('started')])
    expect(d.phase).toBe('deciding')
    expect(d.label).toBe('deciding')
    expect(labelOf(d, 'taskmaster-1')).toBe('working')
    expect(labelOf(d, 'worker-1')).toBe('not started')
    // At rest, it is idle.
    expect(labelOf(describeLed([lead(), ...notYet()], [app('started')]), 'taskmaster-1')).toBe(
      'idle'
    )
  })

  it('is planning while the planner it brought in plans, then says what it says today', () => {
    clock = 0
    const events = [
      app('started'),
      report('taskmaster-1', 'request', { request: 'start-step', step: 'before' }),
      done('before', 'started'),
      report('planner-1', 'planning')
    ]
    expect(describeLed([lead(), ...notYet(), planner], events).phase).toBe('planning')
    events.push(report('planner-1', 'planned'))
    const team = [lead(), ...agents({ 'reviewer-1': { session: null } }), planner]
    events.push(report('worker-1', 'implementing'))
    expect(describeLed(team, events).phase).toBe('implementing')
  })

  it('says what it says today once the lead skipped the before step', () => {
    clock = 0
    const events = [...skipped(), report('worker-1', 'implementing')]
    const team = [lead(), ...agents({ 'reviewer-1': { session: null } })]
    expect(describeLed(team, events).phase).toBe('implementing')
    events.push(report('worker-1', 'pr-opened', { pr: 12, sha: 'aaa1111' }))
    expect(describeLed([lead(), ...agents()], events).phase).toBe('in review')
  })

  it('never says waiting for on the lead badge, also once approved', () => {
    clock = 0
    const events = [
      ...skipped(),
      report('taskmaster-1', 'waiting'),
      report('worker-1', 'pr-opened', { pr: 12, sha: 'aaa1111' }),
      report('worker-1', 'waiting')
    ]
    const d = describeLed([lead(), ...agents()], events)
    expect(labelOf(d, 'worker-1')).toBe('waiting for reviewer')
    expect(labelOf(d, 'taskmaster-1')).toBe('idle')
    events.push(report('reviewer-1', 'verdict', { verdict: 'approve', sha: 'aaa1111' }))
    const approved = describePair({
      now: NOW,
      agents: [lead(), ...agents()],
      events,
      maxRounds: 3,
      merge: {
        gates: [
          {
            name: 'checks',
            label: 'Checks',
            open: false,
            reason: 'Running.',
            waitingFor: ['checks']
          }
        ],
        autoMerge: false,
        held: false,
        merging: false,
        merged: false
      }
    })
    expect(labelOf(approved, 'worker-1')).toBe('approved, waiting for checks')
    expect(labelOf(approved, 'taskmaster-1')).toBe('idle')
  })

  it('needs you with the lead question, until a request of its own after it', () => {
    clock = 0
    const question = report('taskmaster-1', 'needs-you', {
      question: 'This needs planning, and no planner is on. Which layout?'
    })
    const events = [app('started'), question]
    const asking = describeLed([lead(), ...notYet()], events)
    expect(asking.phase).toBe('needs you')
    expect(labelOf(asking, 'taskmaster-1')).toBe('needs you')
    events.push(
      report('taskmaster-1', 'request', { request: 'skip-step', step: 'before' }),
      done('before', 'skipped')
    )
    const after = describeLed([lead(), ...notYet()], events)
    expect(after.questions.filter((asked) => asked.open)).toEqual([])
    expect(labelOf(after, 'taskmaster-1')).toBe('idle')
  })

  // #507: you may settle the lead's own question elsewhere, such as in another
  // agent's terminal, and leave it no request to close it with.
  describe('its own question past the before step (#507)', () => {
    const OWN = 'Please type into reviewer-1 to review the new head.'
    const own = () => report('taskmaster-1', 'needs-you', { question: OWN })
    /** The lead asked its own question once the team was approved. */
    const asked = () => [...ledApproval(at()), own()]
    const checks = (open: boolean): Gate =>
      open
        ? { name: 'checks', label: 'Checks', open, reason: 'Open.' }
        : { name: 'checks', label: 'Checks', open, reason: 'Running.', waitingFor: ['checks'] }
    const describeMerge = (events: TeamEvent[], change: Partial<DescribeMerge> = {}) =>
      describePair({
        now: NOW,
        agents: [lead(), ...agents()],
        events,
        maxRounds: 3,
        merge: {
          gates: [
            { name: 'approved', label: 'Approved', open: true, reason: 'Open.' },
            checks(true)
          ],
          autoMerge: true,
          held: false,
          merging: false,
          merged: false,
          ...change
        }
      })

    it('holds nothing: the team reads as approved, the lead still needs you with its question', () => {
      clock = 0
      const events = asked()
      const merging = describeMerge(events)
      expect(merging.phase).toBe('merging')
      expect(merging.label).toBe('merging')
      expect(labelOf(merging, 'worker-1')).toBe('merging')
      expect(labelOf(merging, 'reviewer-1')).toBe('merging')
      expect(merging.agents[0]?.state).toEqual({ kind: 'needs-you', question: OWN })
      expect(merging.questions).toEqual([withYou('taskmaster-1', OWN)])
      expect(merging.questions[0]?.holds).toBe(false)

      expect(labelOf(describeMerge(events, { autoMerge: false }), 'worker-1')).toBe(
        'ready to merge'
      )
      const running = describeMerge(events, {
        gates: [{ name: 'approved', label: 'Approved', open: true, reason: 'Open.' }, checks(false)]
      })
      expect(running.phase).toBe('approved')
      expect(labelOf(running, 'reviewer-1')).toBe('approved, waiting for checks')
      expect(labelOf(running, 'taskmaster-1')).toBe('needs you')

      // A request of its own still closes it.
      events.push(report('taskmaster-1', 'request', { request: 'skip-step', step: 'after' }))
      const closed = describeMerge(events)
      expect(closed.questions.filter((question) => question.open)).toEqual([])
      expect(labelOf(closed, 'taskmaster-1')).toBe('idle')
    })

    it('holds the team as today until the before step is settled, then stops holding it', () => {
      clock = 0
      const deciding = describeLed([lead(), ...notYet()], [app('started'), own()])
      expect(deciding.phase).toBe('needs you')
      expect(deciding.questions[0]).toMatchObject({ open: true, holds: true })

      // Asked while the planner it brought in plans: it holds until the planner has planned.
      const events = [
        app('started'),
        report('taskmaster-1', 'request', { request: 'start-step', step: 'before' }),
        done('before', 'started'),
        report('planner-1', 'planning'),
        own()
      ]
      const planning = describeLed([lead(), ...notYet(), planner], events)
      expect(planning.phase).toBe('needs you')
      expect(planning.questions[0]).toMatchObject({ open: true, holds: true })
      events.push(report('planner-1', 'planned'))
      const settled = describeLed([lead(), ...notYet(), { ...planner, session: idle }], events)
      expect(settled.phase).toBe('implementing')
      expect(labelOf(settled, 'taskmaster-1')).toBe('needs you')
      expect(settled.questions[0]).toMatchObject({ open: true, state: 'with-you', holds: false })
    })

    it('still holds the team for a question it passed on to you', () => {
      clock = 0
      const events = [
        ...ledApproval(at()),
        report('worker-1', 'needs-you', { question: 'Squash or not?' }),
        report('taskmaster-1', 'needs-you', { question: 'Only the owner knows.' })
      ]
      const d = describeMerge(events)
      expect(d.phase).toBe('needs you')
      expect(labelOf(d, 'worker-1')).toBe('asked the taskmaster')
      expect(labelOf(d, 'taskmaster-1')).toBe('needs you')
      expect(d.questions).toMatchObject([
        { agent: 'worker-1', open: true, state: 'passed-on', holds: true }
      ])
    })
  })

  it('shows a failed or gone lead, and holds the team for it only until the before step is settled', () => {
    clock = 0
    const failed = report('taskmaster-1', 'failed', { reason: 'Cannot read the issue.' })
    const deciding = describeLed([lead(), ...notYet()], [app('started'), failed])
    expect(deciding.phase).toBe('failed')
    expect(labelOf(deciding, 'taskmaster-1')).toBe('failed')
    const gone = lead({ session: 'unlisted', startedAt: NOW - UNLISTED_GRACE_MS })
    expect(describeLed([gone, ...notYet()], [app('started')]).phase).toBe('session gone')

    // Past the before step, the team goes on: the lead shows it, the phase is the team's own.
    const events = [
      ...skipped(),
      report('worker-1', 'implementing'),
      report('taskmaster-1', 'failed', { reason: 'Cannot read the issue.' })
    ]
    const team = agents({ 'reviewer-1': { session: null } })
    const past = describeLed([lead(), ...team], events)
    expect(past.phase).toBe('implementing')
    expect(labelOf(past, 'taskmaster-1')).toBe('failed')
    const pastGone = describeLed(
      [gone, ...team],
      [...skipped(), report('worker-1', 'implementing')]
    )
    expect(pastGone.phase).toBe('implementing')
    expect(labelOf(pastGone, 'taskmaster-1')).toBe('session gone')
    const stopped = describeLed(
      [lead({ session: { status: null, waitingFor: null } }), ...team],
      [...skipped(), report('worker-1', 'implementing')]
    )
    expect(labelOf(stopped, 'taskmaster-1')).toBe('stopped')
  })

  // #212: the lead sends the issue back to planning later on.
  it('is planning again while a planner it brought in later plans, the others waiting for it, and keeps its round', () => {
    clock = 0
    const events = [
      ...skipped(),
      report('worker-1', 'pr-opened', { pr: 12, sha: 'aaa1111' }),
      report('worker-1', 'waiting'),
      report('reviewer-1', 'verdict', { verdict: 'request-changes', sha: 'aaa1111' }),
      report('reviewer-1', 'waiting'),
      report('taskmaster-1', 'request', { request: 'start-step', step: 'before' }),
      done('before', 'started'),
      report('planner-1', 'planning')
    ]
    const team = [lead(), ...agents(), planner]
    const planning = describeLed(team, events)
    expect(planning.phase).toBe('planning')
    expect(labelOf(planning, 'worker-1')).toBe('waiting for planner')
    expect(labelOf(planning, 'reviewer-1')).toBe('waiting for planner')
    expect(labelOf(planning, 'taskmaster-1')).toBe('idle')
    expect(planning.round).toEqual({ current: 2, max: 3 })

    // Once it planned, the team is where it was, and the count goes on.
    events.push(report('planner-1', 'planned'))
    const after = describeLed([lead(), ...agents(), { ...planner, session: idle }], events)
    expect(after.phase).toBe('changes requested')
    expect(after.round).toEqual({ current: 2, max: 3 })
  })

  it('ends a round a request began as one at the round limit when the limit is reached during it', () => {
    clock = 0
    const events = [
      ...skipped(),
      report('worker-1', 'pr-opened', { pr: 12, sha: 'aaa1111' }),
      report('reviewer-1', 'verdict', { verdict: 'request-changes', sha: 'aaa1111' }),
      report('worker-1', 'pr-updated', { pr: 12, sha: 'bbb2222' }),
      report('worker-1', 'waiting'),
      report('taskmaster-1', 'request', { request: 'start-step', step: 'before' }),
      done('before', 'started'),
      report('reviewer-1', 'verdict', { verdict: 'request-changes', sha: 'bbb2222' }),
      report('reviewer-1', 'waiting')
    ]
    const describeAt = (team: DescribeAgent[]) =>
      describePair({ now: NOW, agents: team, events, maxRounds: 2 })
    const during = describeAt([lead(), ...agents(), planner])
    expect(during.phase).toBe('planning')
    expect(during.round).toEqual({ current: 2, max: 2 })

    // Once it planned, the count starts over, as decideTeam has it: no longer planning.
    events.push(report('planner-1', 'planned'))
    const after = describeAt([lead(), ...agents(), { ...planner, session: idle }])
    expect(after.phase).toBe('changes requested')
    expect(after.round).toEqual({ current: 1, max: 2 })
  })

  it('says when the build step started, on the timeline', () => {
    clock = 0
    const d = describeLed(
      [lead(), ...notYet()],
      [...skipped(), app('build-step-started', { agent: 'worker-1' })]
    )
    expect(d.timeline.map((entry) => [entry.agent, entry.text])).toEqual([
      [null, 'Team started'],
      ['taskmaster-1', 'asked to skip the before step'],
      [null, 'Done: skipped the before step.'],
      [null, 'Build step started']
    ])
  })
})

describe('pastGrace', () => {
  it('counts a session with no start time as gone', () => {
    expect(pastGrace(null, NOW)).toBe(true)
  })

  it('counts a session just started as not gone yet', () => {
    expect(pastGrace(STARTED, STARTED)).toBe(false)
    expect(pastGrace(STARTED, STARTED + UNLISTED_GRACE_MS - 1)).toBe(false)
  })

  it('counts a session missing for the whole grace as gone', () => {
    expect(pastGrace(STARTED, STARTED + UNLISTED_GRACE_MS)).toBe(true)
  })

  it('counts a session missing for longer than the grace as gone', () => {
    expect(pastGrace(STARTED, STARTED + UNLISTED_GRACE_MS + 1)).toBe(true)
    expect(pastGrace(STARTED, NOW)).toBe(true)
  })
})

describe('describePair: questions (#213)', () => {
  const lead = (change: Partial<DescribeAgent> = {}): DescribeAgent => ({
    id: 'taskmaster-1',
    role: 'taskmaster',
    step: 'lead',
    startedAt: STARTED,
    session: idle,
    ...change
  })
  const planner: DescribeAgent = {
    id: 'planner-1',
    role: 'planner',
    step: 'before',
    startedAt: STARTED,
    session: idle
  }
  const team = (change: Partial<DescribeAgent> = {}) => [lead(change), ...agents()]
  const labelOf = (d: ReturnType<typeof describePair>, id: string) =>
    d.agents.find((agent) => agent.id === id)?.label
  const told = (question: TeamEvent) =>
    app('handoff-delivered', {
      source: `${question.line.agent} needs-you ${question.line.time}`,
      to: 'taskmaster-1',
      text: 'x'
    })
  /** The lead skipped the before step: the team is past deciding. */
  function skipped(): TeamEvent[] {
    const skip = report('taskmaster-1', 'request', { request: 'skip-step', step: 'before' })
    return [
      skip,
      app('request-done', {
        request: requestSource(skip.line),
        step: 'before',
        outcome: 'skipped'
      })
    ]
  }

  it('says the agent asked the taskmaster while its question is with it, and nothing needs you', () => {
    clock = 0
    const events = [...skipped(), report('worker-1', 'implementing')]
    const question = report('worker-1', 'needs-you', { question: 'Include archived rows?' })
    events.push(question, told(question))
    const d = describePair({ now: NOW, agents: team(), events, maxRounds: 3 })
    expect(labelOf(d, 'worker-1')).toBe('asked the taskmaster')
    expect(d.agents[1]?.state).toEqual({ kind: 'asked', to: 'taskmaster' })
    expect(d.phase).toBe('implementing')
    expect(d.questions).toMatchObject([
      {
        agent: 'worker-1',
        text: 'Include archived rows?',
        open: true,
        label: 'with the taskmaster'
      }
    ])
    expect(d.timeline.map((entry) => [entry.agent, entry.text]).slice(3)).toEqual([
      ['worker-1', 'asks: Include archived rows?'],
      [null, 'Question delivered to taskmaster-1']
    ])
    // A busy session says working, and the team still does not need you.
    const busyWorker = describePair({
      now: NOW,
      agents: [lead(), ...agents({ 'worker-1': { session: busy } })],
      events,
      maxRounds: 3
    })
    expect(labelOf(busyWorker, 'worker-1')).toBe('working')
    expect(busyWorker.phase).toBe('implementing')
  })

  // #544: you answer a question passed on where the taskmaster told you why.
  it('needs you on the lead once it passes the question on, the asker saying it asked the taskmaster', () => {
    clock = 0
    const events = [
      ...skipped(),
      report('worker-1', 'implementing'),
      report('worker-1', 'needs-you', { question: 'Include archived rows?' }),
      report('taskmaster-1', 'needs-you', { question: 'Only the owner knows.' })
    ]
    let d = describePair({ now: NOW, agents: team(), events, maxRounds: 3 })
    expect(d.phase).toBe('needs you')
    expect(d.agents[0]?.state).toEqual({ kind: 'needs-you', question: 'Only the owner knows.' })
    expect(labelOf(d, 'taskmaster-1')).toBe('needs you')
    expect(d.agents[1]?.state).toEqual({ kind: 'asked', to: 'taskmaster' })
    expect(labelOf(d, 'worker-1')).toBe('asked the taskmaster')
    expect(d.questions).toMatchObject([
      {
        agent: 'worker-1',
        open: true,
        holds: true,
        label: 'passed to you',
        note: { role: 'taskmaster', text: 'Only the owner knows.' }
      }
    ])
    // A busy lead says working, as any agent, and the question still needs you.
    const typing = describePair({
      now: NOW,
      agents: team({ session: busy }),
      events,
      maxRounds: 3
    })
    expect(labelOf(typing, 'taskmaster-1')).toBe('working')
    expect(labelOf(typing, 'worker-1')).toBe('asked the taskmaster')
    expect(typing.phase).toBe('needs you')

    // You answered in the taskmaster's terminal, and it passed your words on.
    const answer = report('taskmaster-1', 'request', {
      request: 'answer',
      to: 'worker-1',
      text: 'Yes, include them.'
    })
    const file = '001-taskmaster-1-to-worker-1.md'
    events.push(
      answer,
      app('request-done', {
        request: requestSource(answer.kind === 'agent' ? answer.line : { agent: '', time: '' }),
        outcome: 'answered',
        agent: 'worker-1',
        fromRole: 'taskmaster',
        message: file,
        text: `saved ${file} for worker-1.`
      })
    )
    d = describePair({ now: NOW, agents: team(), events, maxRounds: 3 })
    expect(d.phase).toBe('implementing')
    expect(labelOf(d, 'taskmaster-1')).toBe('idle')
    expect(labelOf(d, 'worker-1')).toBe('asked the taskmaster')
    expect(d.questions).toMatchObject([
      { open: true, label: 'answered', note: { role: 'taskmaster', text: 'Yes, include them.' } }
    ])

    // The worker read it and went on: the question is closed.
    events.push(report('worker-1', 'implementing'))
    d = describePair({ now: NOW, agents: team(), events, maxRounds: 3 })
    expect(d.phase).toBe('implementing')
    expect(labelOf(d, 'taskmaster-1')).toBe('idle')
    expect(d.questions.map((question) => [question.open, question.label])).toEqual([
      [false, 'answered']
    ])
  })

  it('closes a passed-on question when the asker reports again, also with no answer of the lead', () => {
    clock = 0
    const events = [
      ...skipped(),
      report('worker-1', 'needs-you', { question: 'Include archived rows?' }),
      report('taskmaster-1', 'needs-you', { question: 'Only the owner knows.' }),
      // You answered the worker in its own terminal, and it went on.
      report('worker-1', 'implementing')
    ]
    const d = describePair({ now: NOW, agents: team(), events, maxRounds: 3 })
    expect(d.phase).toBe('implementing')
    expect(labelOf(d, 'taskmaster-1')).toBe('idle')
    expect(d.questions.map((question) => [question.open, question.label])).toEqual([
      [false, 'passed to you']
    ])
  })

  it('keeps a passed-on question on the lead after its next request, until the question is closed', () => {
    clock = 0
    const events = [
      ...skipped(),
      report('worker-1', 'needs-you', { question: 'Include archived rows?' }),
      report('taskmaster-1', 'needs-you', { question: 'Only the owner knows.' }),
      report('taskmaster-1', 'request', { request: 'skip-step', step: 'after' })
    ]
    const d = describePair({ now: NOW, agents: team(), events, maxRounds: 3 })
    expect(d.agents[0]?.state).toEqual({ kind: 'needs-you', question: 'Only the owner knows.' })
    expect(labelOf(d, 'worker-1')).toBe('asked the taskmaster')
    expect(d.phase).toBe('needs you')
  })

  it('needs you on the asker for a passed-on question once the lead cannot act', () => {
    clock = 0
    const asked = [
      ...skipped(),
      report('worker-1', 'needs-you', { question: 'Include archived rows?' }),
      report('taskmaster-1', 'needs-you', { question: 'Only the owner knows.' })
    ]
    const stopped = describePair({
      now: NOW,
      agents: team({ session: { status: null, waitingFor: null } }),
      events: asked,
      maxRounds: 3
    })
    expect(labelOf(stopped, 'taskmaster-1')).toBe('stopped')
    expect(labelOf(stopped, 'worker-1')).toBe('needs you')
    expect(stopped.phase).toBe('needs you')
    const failed = describePair({
      now: NOW,
      agents: team(),
      events: [...asked, report('taskmaster-1', 'failed', { reason: 'x' })],
      maxRounds: 3
    })
    expect(labelOf(failed, 'taskmaster-1')).toBe('failed')
    expect(labelOf(failed, 'worker-1')).toBe('needs you')
    expect(failed.questions[0]).toMatchObject({ open: true, label: 'passed to you' })
  })

  it('needs you once the lead sat idle the wait after its line, and says why', () => {
    clock = 0
    const events = skipped()
    const question = report('worker-1', 'needs-you', { question: 'Include archived rows?' })
    events.push(question, told(question))
    const typedAt = Date.parse(events.at(-1)?.line.time ?? '')
    const after = (ms: number, questionWaitMs?: number) =>
      describePair({
        now: typedAt + ms,
        agents: team(),
        events,
        maxRounds: 3,
        ...(questionWaitMs ? { questionWaitMs } : {})
      })
    expect(after(60_000).phase).not.toBe('needs you')
    const late = after(5 * 60_000)
    expect(late.phase).toBe('needs you')
    // On the agent that asked: the lead is not acting on it (#544).
    expect(labelOf(late, 'worker-1')).toBe('needs you')
    expect(labelOf(late, 'taskmaster-1')).toBe('idle')
    expect(late.questions[0]).toMatchObject({
      label: 'with you',
      note: { role: null, text: 'The taskmaster did not answer.' }
    })
    // A test shortens the wait.
    expect(after(2_000, 2_000).phase).toBe('needs you')
  })

  it('needs you at once when the lead is stopped', () => {
    clock = 0
    const events = [...skipped(), report('worker-1', 'needs-you', { question: 'x?' })]
    const d = describePair({
      now: NOW,
      agents: team({ session: { status: null, waitingFor: null } }),
      events,
      maxRounds: 3
    })
    expect(d.phase).toBe('needs you')
    expect(labelOf(d, 'worker-1')).toBe('needs you')
    expect(labelOf(d, 'taskmaster-1')).toBe('stopped')
  })

  it('has the agent wait for the planner when its question went to planning, until it is told', () => {
    clock = 0
    const asked = report('taskmaster-1', 'request', { request: 'start-step', step: 'before' })
    const events = [
      report('worker-1', 'implementing'),
      report('worker-1', 'needs-you', { question: 'Round or square?' }),
      asked,
      app('request-done', {
        request: requestSource(asked.line),
        step: 'before',
        outcome: 'started',
        agent: 'planner-1'
      }),
      report('planner-1', 'planning')
    ]
    let d = describePair({ now: NOW, agents: [...team(), planner], events, maxRounds: 3 })
    expect(labelOf(d, 'worker-1')).toBe('waiting for planner')
    expect(d.phase).toBe('planning')
    expect(d.questions[0]).toMatchObject({ open: true, label: 'sent to planning', note: null })

    const done = report('planner-1', 'planned')
    events.push(
      done,
      app('handoff-delivered', { source: `planner-1 planned ${done.line.time}`, to: 'worker-1' })
    )
    d = describePair({ now: NOW, agents: [...team(), planner], events, maxRounds: 3 })
    expect(labelOf(d, 'worker-1')).toBe('idle')
  })

  it('lists every question, the newest first', () => {
    clock = 0
    const events = [
      ...skipped(),
      report('worker-1', 'needs-you', { question: 'First?' }),
      report('worker-1', 'implementing'),
      report('reviewer-1', 'needs-you', { question: 'Second?' })
    ]
    const d = describePair({ now: NOW, agents: team(), events, maxRounds: 3 })
    expect(d.questions.map((question) => [question.text, question.label])).toEqual([
      ['Second?', 'with the taskmaster'],
      ['First?', 'closed']
    ])
  })
})

describe('describePair: a question the lead asked a librarian about (#220)', () => {
  const lead: DescribeAgent = {
    id: 'taskmaster-1',
    role: 'taskmaster',
    step: 'lead',
    startedAt: STARTED,
    session: idle
  }
  const librarian = (session: DescribeAgent['session'] = idle): DescribeAgent => ({
    id: 'librarian-q1',
    role: 'librarian',
    step: null,
    startedAt: NOW - 1_000,
    session
  })
  const QUESTION = 'Why are archived rows kept?\n'
  const ANSWER = 'Since #41: the audit reads them.\n'

  it('keeps the asker on "asked the taskmaster", lists it with a librarian, then with what it found', () => {
    clock = 0
    const skip = report('taskmaster-1', 'request', { request: 'skip-step', step: 'before' })
    const events: TeamEvent[] = [
      skip,
      app('request-done', {
        request: requestSource(skip.line),
        step: 'before',
        outcome: 'skipped'
      }),
      report('worker-1', 'implementing'),
      report('worker-1', 'needs-you', { question: 'Include archived rows?' })
    ]
    const file = '001-taskmaster-1-to-librarian-q1.md'
    events.push(...askedLibrarian(at(), QUESTION, file))
    const d = describePair({
      now: NOW,
      agents: [lead, ...agents(), librarian({ status: 'busy', waitingFor: null })],
      events,
      maxRounds: 3
    })
    expect(d.agents.find((agent) => agent.id === 'worker-1')?.label).toBe('asked the taskmaster')
    expect(d.phase).toBe('implementing')
    expect(d.questions).toMatchObject([
      { agent: 'worker-1', open: true, label: 'with a librarian' }
    ])

    const answer = report('librarian-q1', 'request', {
      request: 'answer',
      to: 'taskmaster-1',
      text: ANSWER
    })
    const reply = '002-librarian-q1-to-taskmaster-1.md'
    events.push(
      answer,
      app('request-done', {
        request: requestSource(answer.line),
        outcome: 'answered',
        agent: 'taskmaster-1',
        fromRole: 'librarian',
        message: reply,
        text: `saved ${reply} for taskmaster-1.`
      }),
      app('handoff-delivered', {
        source: requestSource(answer.line),
        to: 'taskmaster-1',
        text: 'x',
        message: reply
      }),
      app('agent-stopped', {
        agent: 'librarian-q1',
        source: requestSource(answer.line)
      })
    )
    const after = describePair({
      now: NOW,
      agents: [lead, ...agents(), librarian({ status: null, waitingFor: null })],
      events,
      maxRounds: 3
    })
    expect(after.agents.find((agent) => agent.id === 'worker-1')?.label).toBe(
      'asked the taskmaster'
    )
    expect(after.questions).toEqual([
      expect.objectContaining({
        agent: 'worker-1',
        open: true,
        label: 'with the taskmaster',
        lookedUp: { role: 'librarian', text: ANSWER }
      })
    ])
    expect(after.timeline.slice(4).map((entry) => [entry.agent, entry.text])).toEqual([
      ['taskmaster-1', 'asked a librarian a question'],
      [null, `Done: asked librarian-q1 the question in ${file}.`],
      ['librarian-q1', 'answered taskmaster-1'],
      [null, `Done: saved ${reply} for taskmaster-1.`],
      [null, 'Answer delivered to taskmaster-1'],
      [null, 'Stopped librarian-q1']
    ])
    // The question and the answer are in their files, not on the timeline.
    expect(JSON.stringify(after.timeline)).not.toMatch(/archived rows kept|audit/)
  })
})

describe('describePair: an agent whose turn broke off before it reported (#518)', () => {
  const heron: DescribeAgent = {
    id: 'heron-1',
    role: 'heron',
    step: 'after',
    startedAt: STARTED,
    session: idle
  }
  const labelOf = (d: ReturnType<typeof describePair>, id: string) =>
    d.agents.find((agent) => agent.id === id)?.label

  it('says "interrupted" for an idle agent whose latest report is a report of work, and "working" while it is busy', () => {
    clock = 0
    const events = [report('worker-1', 'implementing')]
    const idleNow = describePair({ now: NOW, agents: agents(), events, maxRounds: 3 })
    expect(idleNow.agents[0]).toMatchObject({
      state: { kind: 'interrupted' },
      label: 'interrupted'
    })
    // Nothing else changes: the team is implementing, and nothing needs you.
    expect(idleNow.phase).toBe('implementing')
    const busyNow = describePair({
      now: NOW,
      agents: agents({ 'worker-1': { session: busy } }),
      events,
      maxRounds: 3
    })
    expect(labelOf(busyNow, 'worker-1')).toBe('working')
  })

  it('says so after every report of work, at build, review and after', () => {
    const work: [string, string][] = [
      ['worker-1', 'implementing'],
      ['worker-1', 'checks'],
      ['worker-1', 'addressing-feedback'],
      ['reviewer-1', 'reviewing'],
      ['heron-1', 'filing']
    ]
    for (const [agent, type] of work) {
      clock = 0
      const events = [
        report('worker-1', 'pr-opened', { pr: 12, sha: 'aaa1111' }),
        report(agent, type)
      ]
      const d = describePair({ now: NOW, agents: [...agents(), heron], events, maxRounds: 3 })
      expect([type, labelOf(d, agent)]).toEqual([type, 'interrupted'])
    }
  })

  it('leaves the planner "working" at rest after it reported planning: it waits for your answers', () => {
    clock = 0
    const planner: DescribeAgent = {
      id: 'planner-1',
      role: 'planner',
      step: 'before',
      startedAt: STARTED,
      session: idle
    }
    const d = describePair({
      now: NOW,
      agents: [planner],
      events: [report('planner-1', 'planning')],
      maxRounds: 3
    })
    expect(labelOf(d, 'planner-1')).toBe('working')
  })

  it('goes by the reports alone until the session list has loaded', () => {
    clock = 0
    const d = describePair({
      now: NOW,
      agents: agents({ 'worker-1': { session: 'unknown' } }),
      events: [report('worker-1', 'implementing')],
      maxRounds: 3
    })
    expect(labelOf(d, 'worker-1')).toBe('working')
  })

  it('says on the timeline that the app told it to continue', () => {
    clock = 0
    const reviewing = report('reviewer-1', 'reviewing')
    const events = [
      reviewing,
      app('handoff-delivered', {
        source: `app continue reviewer-1 ${reviewing.line.time}`,
        to: 'reviewer-1',
        text: 'Your turn ended before you reported. Continue where you left off. Your brief has the steps.'
      })
    ]
    const d = describePair({ now: NOW, agents: agents(), events, maxRounds: 3 })
    expect(d.timeline.map((entry) => [entry.agent, entry.text])).toEqual([
      ['reviewer-1', 'started reviewing'],
      [null, 'Told reviewer-1 to continue']
    ])
  })
})
