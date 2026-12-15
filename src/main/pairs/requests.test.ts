import { describe, expect, it } from 'vitest'
import { requestSource } from '../../shared/events'
import type { TeamEvent } from '../events/log'
import {
  broughtBack,
  decideRequests,
  requestDone,
  type RequestAgent,
  type RequestState
} from './requests'

const T0 = Date.UTC(2026, 11, 15, 10, 0, 0)
let clock = 0
function at(): string {
  clock += 1
  return new Date(T0 + clock * 1000).toISOString()
}

/** A request line as the request command writes it, and as the log reader read it. */
function request(
  kind: 'start-step' | 'skip-step',
  step: string,
  agent = 'taskmaster-1',
  rejected: string | null = null
): Extract<TeamEvent, { kind: 'agent' }> {
  const role = agent.split('-')[0] ?? ''
  return {
    kind: 'agent',
    line: { time: at(), agent, role, type: 'request', request: kind, step } as never,
    rejected: rejected as never
  }
}

function app(type: string, fields: Record<string, unknown> = {}): TeamEvent {
  return { kind: 'app', line: { time: at(), by: 'app', type, ...fields } as never }
}

const idle = { status: 'idle' }
const busy = { status: 'busy' }

function agent(id: string, step: RequestAgent['step'], change: Partial<RequestAgent> = {}) {
  const role = id.split('-')[0] ?? ''
  return {
    id,
    role,
    title: role.charAt(0).toUpperCase() + role.slice(1),
    step,
    approvalCounts: step === 'review',
    sessionId: `${role}-session`,
    startedAt: T0,
    session: idle,
    ...change
  } satisfies RequestAgent
}

const taskmaster = (change: Partial<RequestAgent> = {}) => agent('taskmaster-1', 'lead', change)
const worker = (change: Partial<RequestAgent> = {}) =>
  agent('worker-1', 'build', { session: busy, ...change })
const reviewer = (change: Partial<RequestAgent> = {}) => agent('reviewer-1', 'review', change)
const planner = (change: Partial<RequestAgent> = {}) => agent('planner-1', 'before', change)

function state(change: Partial<RequestState>): RequestState {
  return {
    running: true,
    agents: [taskmaster(), worker(), reviewer()],
    events: [],
    stepRoles: { before: 'Planner', build: 'Worker', review: 'Reviewer' },
    reached: { review: false, after: false },
    sessionsKnown: true,
    now: T0 + 60_000,
    ...change
  }
}

/** The one answer to one request. */
function answer(event: Extract<TeamEvent, { kind: 'agent' }>, change: Partial<RequestState> = {}) {
  const answers = decideRequests(state({ events: [event], ...change }))
  expect(answers).toHaveLength(1)
  return answers[0]
}

const reason = (
  event: Extract<TeamEvent, { kind: 'agent' }>,
  change: Partial<RequestState> = {}
) => {
  const given = answer(event, change)
  return given?.type === 'refuse' ? given.reason : `not refused: ${given?.type}`
}

describe('decideRequests: every rule, in order (#208)', () => {
  it("refuses a request whose token or role is not the agent's, as for a report", () => {
    for (const rejected of ['wrong-token', 'wrong-role', 'unknown-agent']) {
      expect(reason(request('start-step', 'before', 'taskmaster-1', rejected))).toBe(
        'The token or role of the request does not match.'
      )
    }
  })

  it('refuses a request to a team that is not running', () => {
    expect(reason(request('start-step', 'before'), { running: false })).toBe(
      'The team is not running.'
    )
  })

  it('refuses a request from a role that does not lead the issue', () => {
    for (const asker of ['worker-1', 'reviewer-1']) {
      expect(reason(request('skip-step', 'before', asker))).toBe(
        'Only the role that leads the issue can make a request.'
      )
    }
    // Decided by the step, never by the name.
    const lead = agent('worker-1', 'lead')
    expect(
      answer(request('skip-step', 'before', 'worker-1'), { agents: [lead, reviewer()] })
    ).toMatchObject({ type: 'skip' })
  })

  it('refuses to skip any step but before', () => {
    expect(reason(request('skip-step', 'build'))).toBe('The build step cannot be skipped.')
    expect(reason(request('skip-step', 'review'))).toBe('The review step cannot be skipped.')
    // Skipping the after step comes with #219.
    expect(reason(request('skip-step', 'after'), { stepRoles: { after: 'Librarian' } })).toBe(
      'The after step cannot be skipped.'
    )
  })

  it('refuses a step the project has no role on at, to start or to skip', () => {
    const none = { stepRoles: { build: 'Worker', review: 'Reviewer' } }
    expect(reason(request('start-step', 'before'), none)).toBe(
      'This project has no role on at the before step.'
    )
    expect(reason(request('skip-step', 'before'), none)).toBe(
      'This project has no role on at the before step.'
    )
    expect(reason(request('start-step', 'after'))).toBe(
      'This project has no role on at the after step.'
    )
  })

  it('refuses a step whose turn has not come: review before a pull request, after before the sign-off', () => {
    const librarian = { stepRoles: { review: 'Reviewer', after: 'Librarian' } }
    expect(reason(request('start-step', 'review'))).toBe(
      'The turn of the review step has not come.'
    )
    expect(reason(request('start-step', 'after'), librarian)).toBe(
      'The turn of the after step has not come.'
    )
    expect(
      reason(request('start-step', 'after'), {
        ...librarian,
        reached: { review: true, after: false }
      })
    ).toBe('The turn of the after step has not come.')
  })

  it("refuses a step whose agent is at work, by its role's title, so a second one is never started", () => {
    expect(reason(request('start-step', 'build'))).toBe(
      'The Worker is already at work on this issue.'
    )
    // On a permission prompt is at work too.
    const waiting = {
      agents: [taskmaster(), worker(), planner({ session: { status: 'waiting' } })]
    }
    expect(reason(request('start-step', 'before'), waiting)).toBe(
      'The Planner is already at work on this issue.'
    )
    // Just started and not listed yet.
    const fresh = {
      agents: [taskmaster(), worker(), planner({ session: 'unlisted', startedAt: T0 + 50_000 })]
    }
    expect(reason(request('start-step', 'before'), fresh)).toBe(
      'The Planner is already at work on this issue.'
    )
  })
})

describe('decideRequests: what it accepts (#208)', () => {
  it('starts the role the project has on at the before step when the team has none', () => {
    const given = request('start-step', 'before')
    expect(answer(given)).toEqual({
      type: 'start',
      source: requestSource(given.line),
      step: 'before',
      agentId: null
    })
  })

  it("starts the team's agent at the step that was never started", () => {
    expect(
      answer(request('start-step', 'review'), {
        agents: [
          taskmaster(),
          worker(),
          reviewer({ sessionId: null, session: null, startedAt: null })
        ],
        reached: { review: true, after: false }
      })
    ).toMatchObject({ type: 'start', step: 'review', agentId: 'reviewer-1' })
  })

  it('brings back an idle agent, a stopped one with its session resumed, and a gone one', () => {
    const reached = { review: true, after: false }
    expect(answer(request('start-step', 'review'), { reached })).toMatchObject({
      type: 'bring-back',
      step: 'review',
      agentId: 'reviewer-1',
      title: 'Reviewer',
      sessionId: 'reviewer-session',
      stopped: false
    })
    const stopped = { agents: [taskmaster(), worker(), planner({ session: { status: null } })] }
    expect(answer(request('start-step', 'before'), stopped)).toMatchObject({
      type: 'bring-back',
      agentId: 'planner-1',
      stopped: true
    })
    const gone = {
      agents: [taskmaster(), worker({ session: 'unlisted', startedAt: T0 })],
      now: T0 + 600_000
    }
    expect(answer(request('start-step', 'build'), gone)).toMatchObject({
      type: 'bring-back',
      agentId: 'worker-1',
      stopped: false
    })
  })

  it('brings back the after step once the pull request is approved and signed off', () => {
    const librarian = agent('librarian-1', 'after')
    expect(
      answer(request('start-step', 'after'), {
        agents: [taskmaster(), worker(), librarian],
        stepRoles: { after: 'Librarian' },
        reached: { review: true, after: true }
      })
    ).toMatchObject({ type: 'bring-back', agentId: 'librarian-1' })
  })

  it('records a skip of the before step', () => {
    const given = request('skip-step', 'before')
    expect(answer(given)).toEqual({
      type: 'skip',
      source: requestSource(given.line),
      step: 'before'
    })
  })
})

describe('decideRequests: once each, in order (#208)', () => {
  it('never answers a request that has its answer in the log, also after a restart', () => {
    const first = request('start-step', 'before')
    const second = request('skip-step', 'before')
    const events = [
      first,
      app('request-done', { request: requestSource(first.line), outcome: 'started' }),
      second,
      app('request-refused', { request: requestSource(second.line), reason: 'No.' })
    ]
    expect(decideRequests(state({ events }))).toEqual([])
  })

  it('answers the oldest first, and a second start of the same step in one run is refused', () => {
    const later = request('start-step', 'before')
    const earlier = { ...later, line: { ...later.line, time: new Date(T0).toISOString() } }
    const skip = request('skip-step', 'before')
    const answers = decideRequests(state({ events: [later, earlier, skip] }))
    expect(answers.map((given) => [given.source, given.type])).toEqual([
      [requestSource(earlier.line), 'start'],
      [requestSource(later.line), 'refuse'],
      [requestSource(skip.line), 'skip']
    ])
    expect(answers[1]).toMatchObject({ reason: 'The Planner is already at work on this issue.' })
  })

  it('waits for the session list before it can tell an agent is at rest, and keeps the order', () => {
    const events = [request('start-step', 'build'), request('skip-step', 'before')]
    expect(decideRequests(state({ events, sessionsKnown: false }))).toEqual([])
    // A refusal that needs no session is given at once.
    expect(
      decideRequests(
        state({ events: [request('start-step', 'build', 'worker-1')], sessionsKnown: false })
      )
    ).toMatchObject([{ type: 'refuse' }])
  })
})

describe('requestDone and broughtBack (#208)', () => {
  it("says what the app did, as the command prints it after 'Done: '", () => {
    const source = 'taskmaster-1 request 2026-12-15T10:00:01.000Z'
    expect(requestDone({ type: 'skip', source, step: 'before' }, null)).toEqual({
      request: source,
      step: 'before',
      outcome: 'skipped',
      text: 'skipped the before step.'
    })
    expect(
      requestDone(
        { type: 'start', source, step: 'before', agentId: null },
        { id: 'planner-1', title: 'Planner' }
      )
    ).toEqual({
      request: source,
      step: 'before',
      outcome: 'started',
      agent: 'planner-1',
      text: 'started the before step.'
    })
    const back = requestDone(
      {
        type: 'bring-back',
        source,
        step: 'review',
        agentId: 'reviewer-1',
        title: 'Reviewer',
        sessionId: 's',
        stopped: false
      },
      null
    )
    expect(back).toEqual({
      request: source,
      step: 'review',
      outcome: 'brought-back',
      agent: 'reviewer-1',
      text: 'sent the issue back to the Reviewer.'
    })
    expect(broughtBack({ time: 't', by: 'app', type: 'request-done', ...back })).toEqual({
      request: source,
      agent: 'reviewer-1'
    })
    expect(
      broughtBack({
        time: 't',
        by: 'app',
        type: 'request-done',
        ...requestDone({ type: 'skip', source, step: 'before' }, null)
      })
    ).toBeNull()
  })
})
