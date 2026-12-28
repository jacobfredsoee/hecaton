import { readdirSync, readFileSync, statSync } from 'node:fs'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { pairDescription, pairView, teamQuestion } from '../../../test/helpers/agents'
import { agentEvent, ledApproval } from '../../../test/helpers/events'
import { tempFolder } from '../../../test/helpers/git'
import { expectMode } from '../../../test/helpers/modes'
import type { PairAgentsView } from '../../shared/agents'
import type { MergeView, PairStatus, TeamQuestion } from '../../shared/pairs'
import { formatTeamStatus, parseTeamStatus } from '../../shared/team-status'
import { describePair, type DescribeAgent } from './describe'
import {
  STATUS_REWRITE_MS,
  statusWriteDue,
  teamStatus,
  TeamStatusWriter,
  type TeamStatusSource
} from './team-status'

const MERGE: MergeView = {
  pullRequest: {
    number: 12,
    url: 'https://github.com/o/app/pull/12',
    checks: 'running',
    conflicts: 'none'
  },
  gates: [
    {
      name: 'approved',
      label: 'Approved',
      open: false,
      reason: 'Not reviewed yet.',
      waitingFor: ['approval']
    },
    {
      name: 'checks',
      label: 'Checks',
      open: false,
      reason: '1 check is still running.',
      inProgress: true
    },
    { name: 'blockers', label: 'Blockers', open: true, reason: 'No open blockers.' },
    {
      name: 'main-healthy',
      label: 'Main healthy',
      open: true,
      reason: 'The latest run on main passed.',
      link: 'https://github.com/o/app/actions/runs/1'
    }
  ]
}

/** A team in review as the window gets it, with its pull request and gates. */
function view(overrides: Partial<PairAgentsView> = {}): PairAgentsView {
  return pairView({
    description: pairDescription({
      agents: [
        {
          id: 'worker-1',
          role: 'worker',
          state: { kind: 'waiting', for: ['reviewer'] },
          label: 'waiting for reviewer'
        },
        { id: 'reviewer-1', role: 'reviewer', state: { kind: 'working' }, label: 'working' }
      ],
      timeline: [
        { time: '2026-12-14T10:01:12.000Z', agent: null, text: 'Team started' },
        { time: '2026-12-14T10:14:03.000Z', agent: 'worker-1', text: 'opened PR #12' }
      ]
    }),
    merge: MERGE,
    ...overrides
  })
}

const STEPS = { 'worker-1': 'build', 'reviewer-1': 'review' } as const

describe('teamStatus (#210)', () => {
  it('holds what the window shows: the issue, where the team stands, its agents, pull request, gates and timeline', () => {
    expect(teamStatus({ view: view(), steps: STEPS })).toEqual({
      version: 2,
      issue: { key: 'o/app#3', title: 'Mirror figure' },
      team: {
        id: 'pair-1',
        status: 'running',
        standing: 'in review',
        round: { current: 1, max: 3 }
      },
      agents: [
        { id: 'worker-1', role: 'worker', step: 'build', state: 'waiting for reviewer' },
        { id: 'reviewer-1', role: 'reviewer', step: 'review', state: 'working' }
      ],
      questions: [],
      attention: null,
      stuck: null,
      pullRequest: {
        number: 12,
        url: 'https://github.com/o/app/pull/12',
        checks: 'running',
        conflicts: 'none'
      },
      gates: [
        { name: 'approved', label: 'Approved', open: false, reason: 'Not reviewed yet.' },
        { name: 'checks', label: 'Checks', open: false, reason: '1 check is still running.' },
        { name: 'blockers', label: 'Blockers', open: true, reason: 'No open blockers.' },
        {
          name: 'main-healthy',
          label: 'Main healthy',
          open: true,
          reason: 'The latest run on main passed.'
        }
      ],
      hold: null,
      events: [
        { time: '2026-12-14T10:01:12.000Z', agent: null, text: 'Team started' },
        { time: '2026-12-14T10:14:03.000Z', agent: 'worker-1', text: 'opened PR #12' }
      ]
    })
  })

  it('has no pull request and no gates before one is reported, and a pull request before its gates are read', () => {
    const before = view({
      merge: null,
      description: { ...view().description, pullRequest: null, phase: 'implementing' }
    })
    expect(teamStatus({ view: before, steps: STEPS })).toMatchObject({
      pullRequest: null,
      gates: null
    })
    const reported = view({ merge: null })
    expect(teamStatus({ view: reported, steps: STEPS })).toMatchObject({
      pullRequest: {
        number: 12,
        url: 'https://github.com/o/app/pull/12',
        checks: null,
        conflicts: null
      },
      gates: null
    })
  })

  it('leaves out a gate the project switched off, as the merge view does (#197)', () => {
    const merge: MergeView = {
      pullRequest: { number: 12, url: 'https://github.com/o/app/pull/12', conflicts: 'none' },
      gates: (MERGE.gates ?? []).filter((gate) => gate.name !== 'checks')
    }
    const status = teamStatus({ view: view({ merge }), steps: STEPS })
    expect(status.gates?.map((gate) => gate.name)).toEqual(['approved', 'blockers', 'main-healthy'])
    expect(status.pullRequest?.checks).toBeNull()
  })

  it('says what needs you, the open questions, a stuck team and the after step that holds the merge', () => {
    const asked = (agent: string, time: string, text: string, open: boolean): TeamQuestion =>
      teamQuestion({
        agent,
        role: agent.replace(/-\d+$/, ''),
        time,
        text,
        open,
        state: open ? 'with-lead' : 'answered',
        label: open ? 'with the taskmaster' : 'answered'
      })
    const status = teamStatus({
      view: view({
        attention: { kind: 'round-limit', message: 'Round limit reached.' },
        description: {
          ...view().description,
          // The newest first, as the window has them; the file has the oldest first (#213).
          questions: [
            asked('reviewer-1', '2026-12-14T10:20:00Z', 'Squash or not?', true),
            asked('worker-1', '2026-12-14T10:10:00Z', 'Which branch?', false),
            asked('worker-1', '2026-12-14T10:05:00Z', 'Include archived rows?', true)
          ]
        },
        merge: {
          ...MERGE,
          hold: { role: 'librarian', reason: 'Waiting for the librarian.' },
          stuck: { gate: 'checks', label: 'Checks', reason: 'A check failed.', since: 1000 }
        }
      }),
      steps: STEPS
    })
    expect(status).toMatchObject({
      questions: [
        { agent: 'worker-1', text: 'Include archived rows?', state: 'with the taskmaster' },
        { agent: 'reviewer-1', text: 'Squash or not?', state: 'with the taskmaster' }
      ],
      attention: 'Round limit reached.',
      stuck: { label: 'Checks', reason: 'A check failed.', since: 1000 },
      hold: { label: 'After step', reason: 'Waiting for the librarian.' }
    })
  })

  it("says a led team past its before step is approved with only its lead's own question open, and lists it as with you (#507)", () => {
    const idle = { status: 'idle', waitingFor: null }
    const team: DescribeAgent[] = [
      { id: 'taskmaster-1', role: 'taskmaster', step: 'lead', startedAt: 0, session: idle },
      { id: 'worker-1', role: 'worker', step: 'build', startedAt: 0, session: idle },
      { id: 'reviewer-1', role: 'reviewer', step: 'review', startedAt: 0, session: idle }
    ]
    const open: MergeView = {
      ...MERGE,
      gates: (MERGE.gates ?? []).map((gate) => ({ ...gate, open: true, reason: 'Open.' }))
    }
    const description = describePair({
      now: Date.UTC(2026, 11, 21, 13, 37),
      agents: team,
      events: [
        ...ledApproval('2026-12-21T13:26:29.000Z'),
        agentEvent('2026-12-21T13:30:04.000Z', 'taskmaster-1', 'needs-you', {
          question: 'Please type into reviewer-1.'
        })
      ],
      maxRounds: 3,
      merge: { gates: open.gates, autoMerge: true, held: false, merging: false, merged: false }
    })
    const status = teamStatus({
      view: view({ description, merge: open }),
      steps: { ...STEPS, 'taskmaster-1': 'lead' }
    })
    expect(status.team.standing).toBe('merging')
    expect(status.questions).toEqual([
      { agent: 'taskmaster-1', text: 'Please type into reviewer-1.', state: 'with you' }
    ])
    const text = formatTeamStatus({ ...status, writtenAt: 0 }, { now: 0, all: false })
    expect(text.split('\n')[1]).toBe('Team pair-1: running. Merging, round 1 of 3.')
    expect(text).toContain('taskmaster-1 asks (with you): Please type into reviewer-1.')
  })

  it('says a done team is done, as the strip does, and an agent of a role that is gone has no step', () => {
    const status = teamStatus({ view: view({ status: 'done' }), steps: { 'worker-1': 'build' } })
    expect(status.team).toMatchObject({ status: 'done', standing: 'done' })
    expect(status.agents[1]).toMatchObject({ id: 'reviewer-1', step: null })
  })

  it('is read back by the status command as it is written', () => {
    const status = { ...teamStatus({ view: view(), steps: STEPS }), writtenAt: 5 }
    expect(parseTeamStatus(JSON.parse(JSON.stringify(status)))).toEqual(status)
  })
})

describe('statusWriteDue (#210)', () => {
  const last = { content: 'A', at: 0 }

  it('writes a running team that was not written yet, or whose status changed', () => {
    expect(statusWriteDue({ last: null, runs: true, content: 'A', now: 0 })).toBe(true)
    expect(statusWriteDue({ last, runs: true, content: 'B', now: 1 })).toBe(true)
  })

  it('writes a running team that did not change once a minute has passed, and not before', () => {
    expect(statusWriteDue({ last, runs: true, content: 'A', now: STATUS_REWRITE_MS - 1 })).toBe(
      false
    )
    expect(statusWriteDue({ last, runs: true, content: 'A', now: STATUS_REWRITE_MS })).toBe(true)
  })

  it('writes a team that ended once more if it was written while it ran, and else leaves its last file', () => {
    expect(statusWriteDue({ last, runs: false, content: 'A', now: 1 })).toBe(true)
    expect(statusWriteDue({ last: null, runs: false, content: 'B', now: 1 })).toBe(false)
  })
})

describe('TeamStatusWriter (#210)', () => {
  let base: { path: string; cleanup(): void }
  let clock: number
  let teams: { pairId: string; status: PairStatus; view: PairAgentsView }[]
  let built: string[]
  let writer: TeamStatusWriter
  const file = (pairId: string) => join(base.path, 'teams', 'p', pairId, 'status.json')
  const read = (pairId: string) => JSON.parse(readFileSync(file(pairId), 'utf8'))

  beforeEach(() => {
    base = tempFolder('hecaton-status-')
    clock = Date.UTC(2026, 11, 14, 10, 0, 0)
    teams = [{ pairId: 'pair-1', status: 'running', view: view() }]
    built = []
    writer = new TeamStatusWriter({
      teams: () =>
        teams.map((team) => ({
          pairId: team.pairId,
          status: team.status,
          source: (): TeamStatusSource => {
            built.push(team.pairId)
            return { view: team.view, steps: STEPS }
          }
        })),
      file: (_projectId, pairId) => file(pairId),
      now: () => clock
    })
  })
  afterEach(() => base.cleanup())

  it('writes a running team whole, readable by you only, in its folder', async () => {
    await writer.write('p')
    const status = read('pair-1')
    expect(status).toMatchObject({ version: 2, writtenAt: clock, team: { standing: 'in review' } })
    expect(Object.keys(status).slice(0, 2)).toEqual(['version', 'writtenAt'])
    expect(parseTeamStatus(status)).not.toBeNull()
    expectMode(file('pair-1'), 0o600)
    expectMode(join(base.path, 'teams', 'p', 'pair-1'), 0o700)
    // Written to a temporary file and renamed into place: nothing else is left.
    expect(readdirSync(join(base.path, 'teams', 'p', 'pair-1'))).toEqual(['status.json'])
  })

  it('writes again when what it says changed, or a minute later, and not otherwise', async () => {
    await writer.write('p')
    clock += 10_000
    await writer.write('p')
    expect(read('pair-1').writtenAt).toBe(clock - 10_000)

    teams[0]!.view = view({ description: { ...view().description, label: 'approved' } })
    await writer.write('p')
    expect(read('pair-1')).toMatchObject({ writtenAt: clock, team: { standing: 'approved' } })

    clock += STATUS_REWRITE_MS
    await writer.write('p')
    expect(read('pair-1').writtenAt).toBe(clock)
  })

  it('writes a team once more when it ends, and then leaves its last file as it is', async () => {
    await writer.write('p')
    teams[0] = { ...teams[0]!, status: 'stopped', view: view({ status: 'stopped' }) }
    clock += 1000
    await writer.write('p')
    expect(read('pair-1')).toMatchObject({ writtenAt: clock, team: { status: 'stopped' } })

    // Its log is no longer followed: what the window would show is not written over it.
    teams[0] = { ...teams[0]!, view: view({ status: 'stopped', merge: null }) }
    clock += STATUS_REWRITE_MS * 5
    built = []
    await writer.write('p')
    expect(read('pair-1')).toMatchObject({ writtenAt: clock - STATUS_REWRITE_MS * 5 })
    expect(read('pair-1').gates).toHaveLength(4)
    expect(built).toEqual([])
  })

  it('leaves a team that ended before this run of the app alone, without working out its view', async () => {
    teams = [{ pairId: 'pair-9', status: 'done', view: view({ status: 'done' }) }]
    await writer.write('p')
    expect(built).toEqual([])
    expect(() => statSync(file('pair-9'))).toThrow()
  })

  it('logs a file it could not write, never throws, and tries again on the next call', async () => {
    const errors = vi.spyOn(console, 'error').mockImplementation(() => {})
    const writes: string[] = []
    let fail = true
    const failing = new TeamStatusWriter({
      teams: () => [
        { pairId: 'pair-1', status: 'running', source: () => ({ view: view(), steps: STEPS }) }
      ],
      file: (_projectId, pairId) => file(pairId),
      write: async (path) => {
        writes.push(path)
        if (fail) throw new Error('disk full')
      },
      now: () => clock
    })
    await expect(failing.write('p')).resolves.toBeUndefined()
    expect(errors).toHaveBeenCalledWith(
      'Writing the status file of pair-1 failed:',
      expect.any(Error)
    )
    fail = false
    await failing.write('p')
    expect(writes).toHaveLength(2)
    errors.mockRestore()
  })
})
