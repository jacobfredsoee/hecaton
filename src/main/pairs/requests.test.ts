import { describe, expect, it } from 'vitest'
import { agentEvent, appEvent, askedLibrarian } from '../../../test/helpers/events'
import { requestSource } from '../../shared/events'
import type { RejectReason, TeamEvent } from '../events/log'
import {
  broughtBack,
  decideRequests,
  requestDone,
  type RequestAgent,
  type RequestState,
  type StepChoice
} from './requests'

const T0 = Date.UTC(2026, 11, 15, 10, 0, 0)
let clock = 0
function at(): string {
  clock += 1
  return new Date(T0 + clock * 1000).toISOString()
}

/** A request line as the request command writes it, and as the log reader read it. */
const request = (
  kind: 'start-step' | 'skip-step',
  step: string,
  agent = 'taskmaster-1',
  rejected: RejectReason | null = null
) => agentEvent(at(), agent, 'request', { request: kind, step }, rejected)
const app = (type: string, fields: Record<string, unknown> = {}): TeamEvent =>
  appEvent(at(), type, fields)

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
    questionRole: { name: 'librarian', title: 'Librarian' },
    choosing: null,
    picking: {
      steps: { before: 'Planner', build: 'Worker', review: 'Reviewer' },
      roles: [
        { name: 'taskmaster', title: 'Taskmaster', step: 'lead', on: true },
        { name: 'planner', title: 'Planner', step: 'before', on: true },
        { name: 'worker', title: 'Worker', step: 'build', on: true },
        { name: 'reviewer', title: 'Reviewer', step: 'review', on: true },
        { name: 'game-dev', title: 'Game dev', step: 'build', on: true }
      ]
    },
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
    for (const rejected of ['wrong-token', 'wrong-role', 'unknown-agent'] as const) {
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

  it('refuses to skip the build or the review step', () => {
    expect(reason(request('skip-step', 'build'))).toBe('The build step cannot be skipped.')
    expect(reason(request('skip-step', 'review'))).toBe('The review step cannot be skipped.')
  })

  it('refuses to start a step the project has no role on at, and skips one all the same (#211)', () => {
    const none = { stepRoles: { build: 'Worker', review: 'Reviewer' } }
    expect(reason(request('start-step', 'before'), none)).toBe(
      'This project has no role on at the before step.'
    )
    expect(reason(request('start-step', 'after'))).toBe(
      'This project has no role on at the after step.'
    )
    // With no role on at before, the lead's team still goes on to build.
    expect(answer(request('skip-step', 'before'), none)).toMatchObject({
      type: 'skip',
      step: 'before'
    })
  })

  it('refuses the review step before a pull request is reported', () => {
    expect(reason(request('start-step', 'review'))).toBe(
      'The turn of the review step has not come.'
    )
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

  it('records a skip of the before step', () => {
    const given = request('skip-step', 'before')
    expect(answer(given)).toEqual({
      type: 'skip',
      source: requestSource(given.line),
      step: 'before'
    })
  })
})

describe('decideRequests: the after step (#219)', () => {
  const NOT_STARTED = { sessionId: null, session: null, startedAt: null }
  const librarian = (change: Partial<RequestAgent> = {}) =>
    agent('librarian-1', 'after', { ...NOT_STARTED, ...change })
  /** Approved and signed off, with a librarian on and in the team, not started. */
  const due: Partial<RequestState> = {
    agents: [taskmaster(), worker({ session: idle }), reviewer(), librarian()],
    stepRoles: { build: 'Worker', review: 'Reviewer', after: 'Librarian' },
    reached: { review: true, after: true }
  }

  it('skips it, or starts its agent, once the pull request is approved and signed off', () => {
    const skip = request('skip-step', 'after')
    expect(answer(skip, due)).toEqual({
      type: 'skip',
      source: requestSource(skip.line),
      step: 'after'
    })
    expect(answer(request('start-step', 'after'), due)).toMatchObject({
      type: 'start',
      step: 'after',
      agentId: 'librarian-1'
    })
    // The role the project has on at after, when the team has no agent there.
    const without = { ...due, agents: [taskmaster(), worker(), reviewer()] }
    expect(answer(request('start-step', 'after'), without)).toMatchObject({
      type: 'start',
      agentId: null
    })
  })

  it('refuses either with no role on at the after step', () => {
    for (const kind of ['skip-step', 'start-step'] as const) {
      expect(
        reason(request(kind, 'after'), {
          ...due,
          stepRoles: { build: 'Worker', review: 'Reviewer' }
        })
      ).toBe('This project has no role on at the after step.')
    }
  })

  it('refuses either before the pull request is approved and signed off', () => {
    for (const kind of ['skip-step', 'start-step'] as const) {
      for (const reached of [
        { review: false, after: false },
        { review: true, after: false }
      ]) {
        expect(reason(request(kind, 'after'), { ...due, reached })).toBe(
          'There is nothing to decide yet. The pull request is not approved and signed off.'
        )
      }
    }
  })

  it('refuses either once its agent was started on the pull request, at work or not', () => {
    for (const kind of ['skip-step', 'start-step'] as const) {
      for (const session of [idle, busy, { status: null }, 'unlisted' as const]) {
        const started = librarian({ sessionId: 'librarian-session', startedAt: T0, session })
        expect(
          reason(request(kind, 'after'), {
            ...due,
            agents: [taskmaster(), worker(), reviewer(), started]
          })
        ).toBe('The Librarian was already started on this pull request.')
      }
    }
  })

  it('refuses a skip after a start in the same run, and a start after a start', () => {
    const start = request('start-step', 'after')
    const skip = request('skip-step', 'after')
    const again = request('start-step', 'after')
    const answers = decideRequests(state({ ...due, events: [start, skip, again] }))
    expect(answers.map((given) => given.type)).toEqual(['start', 'refuse', 'refuse'])
    for (const refused of answers.slice(1)) {
      expect(refused).toMatchObject({
        reason: 'The Librarian was already started on this pull request.'
      })
    }
  })

  it('checks the rules in order', () => {
    // With no role on, not due and started, the first rule is the reason.
    const started = librarian({ sessionId: 'librarian-session', startedAt: T0, session: idle })
    expect(
      reason(request('skip-step', 'after'), {
        agents: [taskmaster(), worker(), started],
        stepRoles: { build: 'Worker' },
        reached: { review: false, after: false }
      })
    ).toBe('This project has no role on at the after step.')
    expect(
      reason(request('skip-step', 'after'), {
        agents: [taskmaster(), worker(), started],
        stepRoles: { after: 'Librarian' },
        reached: { review: true, after: false }
      })
    ).toBe('There is nothing to decide yet. The pull request is not approved and signed off.')
  })

  it('still refuses a request of a role that does not lead the issue', () => {
    expect(reason(request('skip-step', 'after', 'worker-1'), due)).toBe(
      'Only the role that leads the issue can make a request.'
    )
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
    expect(requestDone({ type: 'skip', source, step: 'after' }, null)).toMatchObject({
      step: 'after',
      outcome: 'skipped',
      text: 'skipped the after step.'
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

/** An answer as the request command writes it (#209), from the lead unless said. */
const answerTo = (
  to: string,
  text = 'The helper is in `src/shared/dates.ts`.\n',
  from = 'taskmaster-1'
) => agentEvent(at(), from, 'request', { request: 'answer', to, text })

/** A report of an agent, as the log reader read it. */
const reported = (agentId: string, type: string, fields: Record<string, unknown> = {}) =>
  agentEvent(at(), agentId, type, fields)

describe('decideRequests: answering an agent (#209)', () => {
  const asks = () => reported('worker-1', 'needs-you', { question: 'Where is the date helper?' })
  /** The answers to these events, with the team's usual agents. */
  const decide = (...events: TeamEvent[]) => decideRequests(state({ events }))

  it('saves an answer to an agent whose latest report is needs-you, as message file 001', () => {
    const question = asks()
    const given = answerTo('worker-1', 'Line one with "quotes".\nLine two with `code`.\n')
    expect(decide(question, given)).toEqual([
      {
        type: 'answer',
        source: requestSource(given.line),
        message: {
          name: '001-taskmaster-1-to-worker-1.md',
          from: { agent: 'taskmaster-1', role: 'taskmaster' },
          to: { agent: 'worker-1', role: 'worker' },
          time: (given.line as { time: string }).time,
          question: 'Where is the date helper?',
          text: 'Line one with "quotes".\nLine two with `code`.\n'
        }
      }
    ])
  })

  it('refuses an answer for an agent that is not of this team', () => {
    const answers = decide(asks(), answerTo('reviewer-2'))
    expect(answers).toMatchObject([
      { type: 'refuse', reason: 'reviewer-2 is not an agent of this team.' }
    ])
  })

  it('refuses an answer for an agent with no open question: none asked, or a later report closed it', () => {
    expect(decide(answerTo('worker-1'))).toMatchObject([
      { type: 'refuse', reason: 'worker-1 has no open question.' }
    ])
    expect(
      decide(asks(), reported('worker-1', 'implementing'), answerTo('worker-1'))
    ).toMatchObject([{ type: 'refuse', reason: 'worker-1 has no open question.' }])
    // Another agent's question is not its own.
    expect(
      decide(reported('reviewer-1', 'needs-you', { question: '?' }), answerTo('worker-1'))
    ).toMatchObject([{ type: 'refuse', reason: 'worker-1 has no open question.' }])
    // A rejected report is not its report.
    const rejected = { ...asks(), rejected: 'wrong-token' as const }
    expect(decide(rejected, answerTo('worker-1'))).toMatchObject([
      { type: 'refuse', reason: 'worker-1 has no open question.' }
    ])
  })

  it('refuses an answer sent before the agent asked: it answers no question of its own', () => {
    const early = answerTo('worker-1')
    expect(decide(early, asks())).toMatchObject([
      { type: 'refuse', reason: 'worker-1 has no open question.' }
    ])
  })

  it('reads the latest report by its time, not by where it is in the log', () => {
    const question = asks()
    const earlier = reported('worker-1', 'implementing')
    const line = earlier.line as Record<string, unknown>
    const before = { ...earlier, line: { ...line, time: new Date(T0).toISOString() } as never }
    expect(decide(question, before, answerTo('worker-1'))).toMatchObject([{ type: 'answer' }])
  })

  it('refuses an answer to itself, from a role that does not lead, and to a team that is not running', () => {
    const lead = reported('taskmaster-1', 'needs-you', { question: '?' })
    expect(decide(lead, answerTo('taskmaster-1'))).toMatchObject([
      { type: 'refuse', reason: 'An agent cannot answer its own question.' }
    ])
    expect(decide(asks(), answerTo('worker-1', 'x', 'reviewer-1'))).toMatchObject([
      { type: 'refuse', reason: 'Only the role that leads the issue can make a request.' }
    ])
    expect(
      decideRequests(state({ events: [asks(), answerTo('worker-1')], running: false }))
    ).toMatchObject([{ type: 'refuse', reason: 'The team is not running.' }])
  })

  it('refuses a line written by hand with no agent, no text, or a text the command refuses', () => {
    const without = (field: string) => {
      const given = answerTo('worker-1')
      const line = { ...(given.line as Record<string, unknown>) }
      delete line[field]
      return { ...given, line: line as never }
    }
    for (const field of ['to', 'text']) {
      expect(decide(asks(), without(field))).toMatchObject([
        { type: 'refuse', reason: 'An answer names the agent it is for and holds its text.' }
      ])
    }
    expect(decide(asks(), answerTo('Worker 1'))).toMatchObject([
      { type: 'refuse', reason: 'An answer names the agent it is for and holds its text.' }
    ])
    expect(decide(asks(), answerTo('worker-1', ' \n'))).toMatchObject([
      { type: 'refuse', reason: expect.stringMatching(/^The answer is empty\./) }
    ])
    expect(decide(asks(), answerTo('worker-1', 'x'.repeat(8001)))).toMatchObject([
      { type: 'refuse', reason: 'The answer must be at most 8,000 characters, not 8,001.' }
    ])
  })

  it('numbers the files per team: after the answers the log says were saved, and on within a run', () => {
    const first = answerTo('worker-1')
    const saved = app('request-done', {
      request: requestSource(first.line),
      outcome: 'answered',
      agent: 'worker-1',
      fromRole: 'taskmaster',
      message: '001-taskmaster-1-to-worker-1.md',
      text: 'saved 001-taskmaster-1-to-worker-1.md for worker-1.'
    })
    const refused = answerTo('nobody-1')
    const answers = decide(
      asks(),
      first,
      saved,
      refused,
      reported('reviewer-1', 'needs-you', { question: 'Which tests?' }),
      answerTo('reviewer-1'),
      answerTo('worker-1')
    )
    expect(
      answers.map((given) => (given.type === 'answer' ? given.message.name : given.type))
    ).toEqual(['refuse', '002-taskmaster-1-to-reviewer-1.md', '003-taskmaster-1-to-worker-1.md'])
  })

  it('needs no session list to answer', () => {
    expect(
      decideRequests(state({ events: [asks(), answerTo('worker-1')], sessionsKnown: false }))
    ).toMatchObject([{ type: 'answer' }])
  })

  it("says what it did, as the command prints it after 'Done: ', with the file's name", () => {
    const [given] = decide(asks(), answerTo('worker-1'))
    if (given?.type !== 'answer') throw new Error('not an answer')
    expect(requestDone(given, null)).toEqual({
      request: given.source,
      outcome: 'answered',
      agent: 'worker-1',
      fromRole: 'taskmaster',
      message: '001-taskmaster-1-to-worker-1.md',
      text: 'saved 001-taskmaster-1-to-worker-1.md for worker-1.'
    })
  })
})

/** A question for a librarian as the request command writes it (#220), from the lead unless said. */
const ask = (text = 'Where is `formatDate` used?\nSince when?\n', from = 'taskmaster-1') =>
  agentEvent(at(), from, 'request', { request: 'ask-librarian', text })

/** A librarian started for a question, by its id, listed idle unless said. */
const questionLibrarian = (change: Partial<RequestAgent> = {}) =>
  agent('librarian-q1', null, { role: 'librarian', title: 'Librarian', ...change })

describe('decideRequests: asking a librarian (#220)', () => {
  const decide = (events: TeamEvent[], change: Partial<RequestState> = {}) =>
    decideRequests(state({ events, ...change }))

  it('saves the question as a message file for a new librarian, the text kept as written', () => {
    const question = ask('A question with "quotes",\n`code` and two lines.\n')
    expect(decide([question])).toEqual([
      {
        type: 'ask-librarian',
        source: requestSource(question.line),
        agentId: 'librarian-q1',
        role: 'librarian',
        message: {
          name: '001-taskmaster-1-to-librarian-q1.md',
          from: { agent: 'taskmaster-1', role: 'taskmaster' },
          to: { agent: 'librarian-q1', role: 'librarian' },
          time: (question.line as { time: string }).time,
          question: null,
          text: 'A question with "quotes",\n`code` and two lines.\n'
        }
      }
    ])
  })

  it('refuses it from an agent that does not lead the team', () => {
    expect(decide([ask('?', 'worker-1')])).toMatchObject([
      { type: 'refuse', reason: 'Only the role that leads the issue can make a request.' }
    ])
  })

  it('refuses it when the project has no librarian on, read from the role facts', () => {
    expect(decide([ask()], { questionRole: null })).toMatchObject([
      { type: 'refuse', reason: 'This project has no librarian on.' }
    ])
  })

  it('names the role by its title, whatever its name', () => {
    const answers = decide([ask()], { questionRole: { name: 'archivist', title: 'Archivist' } })
    expect(answers).toMatchObject([{ type: 'ask-librarian', agentId: 'archivist-q1' }])
  })

  it('refuses it while an agent of that role is at work: busy, on a prompt, or just started', () => {
    const busyNow = [
      questionLibrarian({ session: busy }),
      questionLibrarian({ session: { status: 'waiting' } }),
      questionLibrarian({ session: 'unlisted', startedAt: T0 + 50_000 }),
      // The librarian of the after step is one too.
      agent('librarian-1', 'after', { session: busy })
    ]
    for (const librarian of busyNow) {
      expect(decide([ask()], { agents: [taskmaster(), worker(), librarian] })).toMatchObject([
        { type: 'refuse', reason: 'A Librarian is already at work on this issue.' }
      ])
    }
  })

  it('starts the next one, numbered past the team, when the one it has is idle, stopped or gone', () => {
    for (const session of [idle, { status: null }, 'unlisted' as const]) {
      const agents = [taskmaster(), worker(), questionLibrarian({ session })]
      expect(decide([ask()], { agents })).toMatchObject([
        { type: 'ask-librarian', agentId: 'librarian-q2' }
      ])
    }
  })

  it('refuses a second question in the same run: one librarian at a time', () => {
    expect(decide([ask(), ask()]).map((given) => given.type)).toEqual(['ask-librarian', 'refuse'])
    expect(decide([ask(), ask()])[1]).toMatchObject({
      reason: 'A Librarian is already at work on this issue.'
    })
  })

  it('waits for the session list while an agent of that role has a session', () => {
    const agents = [taskmaster(), worker(), questionLibrarian()]
    expect(decide([ask()], { agents, sessionsKnown: false })).toEqual([])
    // With none started yet, nothing can be at work.
    expect(decide([ask()], { sessionsKnown: false })).toMatchObject([{ type: 'ask-librarian' }])
  })

  it('refuses a line written by hand with no text, or a text the command refuses', () => {
    const without = ask()
    const line = { ...(without.line as Record<string, unknown>) }
    delete line['text']
    expect(decide([{ ...without, line: line as never }])).toMatchObject([
      { type: 'refuse', reason: 'A question for a librarian holds its text.' }
    ])
    expect(decide([ask(' \n')])).toMatchObject([
      { type: 'refuse', reason: expect.stringMatching(/^The question is empty\./) }
    ])
    expect(decide([ask('x'.repeat(8001))])).toMatchObject([
      { type: 'refuse', reason: 'The question must be at most 8,000 characters, not 8,001.' }
    ])
  })

  it('numbers questions and answers as one row of files', () => {
    const answers = decide([
      reported('worker-1', 'needs-you', { question: 'Which helper?' }),
      answerTo('worker-1'),
      ask()
    ])
    expect(
      answers.map((given) =>
        given.type === 'answer' || given.type === 'ask-librarian' ? given.message.name : given.type
      )
    ).toEqual(['001-taskmaster-1-to-worker-1.md', '002-taskmaster-1-to-librarian-q1.md'])
  })

  it("says what it did, as the command prints it after 'Done: ', with the librarian and the file", () => {
    const [given] = decide([ask()])
    if (given?.type !== 'ask-librarian') throw new Error('not a question')
    expect(requestDone(given, null)).toEqual({
      request: given.source,
      outcome: 'asked-librarian',
      agent: 'librarian-q1',
      fromRole: 'taskmaster',
      message: '001-taskmaster-1-to-librarian-q1.md',
      text: 'asked librarian-q1 the question in 001-taskmaster-1-to-librarian-q1.md.'
    })
  })
})

describe('decideRequests: the answer of a librarian started for a question (#220)', () => {
  const QUESTION = 'Where is `formatDate` used?\n'
  const agents = () => [taskmaster(), worker(), reviewer(), questionLibrarian()]
  const decide = (...events: TeamEvent[]) => decideRequests(state({ events, agents: agents() }))
  /** The question, and the app's answer that started librarian-q1. */
  const started = (): TeamEvent[] => askedLibrarian(at(), QUESTION)

  it('accepts its answer to the agent that asked it, which has no open question', () => {
    const before = started()
    const given = answerTo(
      'taskmaster-1',
      'In `src/shared/dates.ts`, since abc123.\n',
      'librarian-q1'
    )
    expect(decide(...before, given)).toEqual([
      {
        type: 'answer',
        source: requestSource(given.line),
        message: {
          name: '002-librarian-q1-to-taskmaster-1.md',
          from: { agent: 'librarian-q1', role: 'librarian' },
          to: { agent: 'taskmaster-1', role: 'taskmaster' },
          time: (given.line as { time: string }).time,
          question: QUESTION,
          text: 'In `src/shared/dates.ts`, since abc123.\n'
        }
      }
    ])
  })

  it('refuses its answer to anyone else, even an agent with an open question', () => {
    const before = started()
    const asks = reported('worker-1', 'needs-you', { question: 'Which helper?' })
    expect(decide(...before, asks, answerTo('worker-1', 'x', 'librarian-q1'))).toMatchObject([
      {
        type: 'refuse',
        reason: 'An agent started for a question can only answer taskmaster-1, which asked it.'
      }
    ])
  })

  it('refuses a second answer: after one the log says was saved, and in the same run', () => {
    const before = started()
    const first = answerTo('taskmaster-1', 'One.', 'librarian-q1')
    const saved = app('request-done', {
      request: requestSource(first.line),
      outcome: 'answered',
      agent: 'taskmaster-1',
      fromRole: 'librarian',
      message: '002-librarian-q1-to-taskmaster-1.md',
      text: 'saved 002-librarian-q1-to-taskmaster-1.md for taskmaster-1.'
    })
    const again = answerTo('taskmaster-1', 'Two.', 'librarian-q1')
    expect(decide(...before, first, saved, again)).toMatchObject([
      { type: 'refuse', reason: 'An agent started for a question answers it once.' }
    ])
    const fresh = started()
    const one = answerTo('taskmaster-1', 'One.', 'librarian-q1')
    const two = answerTo('taskmaster-1', 'Two.', 'librarian-q1')
    expect(decide(...fresh, one, two).map((given) => given.type)).toEqual(['answer', 'refuse'])
  })

  it('accepts a good answer after one it refused: only an accepted answer counts', () => {
    const before = started()
    const empty = answerTo('taskmaster-1', ' ', 'librarian-q1')
    const good = answerTo('taskmaster-1', 'Here.', 'librarian-q1')
    expect(decide(...before, empty, good).map((given) => given.type)).toEqual(['refuse', 'answer'])
  })

  it('refuses every other request of it', () => {
    const other = (kind: 'start-step' | 'skip-step') => request(kind, 'before', 'librarian-q1')
    for (const kind of ['start-step', 'skip-step', 'ask-librarian'] as const) {
      const before = started()
      const event = kind === 'ask-librarian' ? ask('?', 'librarian-q1') : other(kind)
      expect(decide(...before, event)).toMatchObject([
        { type: 'refuse', reason: 'An agent started for a question can only answer it.' }
      ])
    }
  })

  it('makes no exception for a librarian no accepted question started', () => {
    // The librarian of the after step.
    const after = answerTo('taskmaster-1', 'x', 'librarian-1')
    expect(decideRequests(state({ events: [after] }))).toMatchObject([
      { type: 'refuse', reason: 'Only the role that leads the issue can make a request.' }
    ])
    // A question the app refused started nobody.
    const question = ask()
    const refused = app('request-refused', {
      request: requestSource(question.line),
      reason: 'This project has no librarian on.'
    })
    expect(decide(question, refused, answerTo('taskmaster-1', 'x', 'librarian-q1'))).toMatchObject([
      { type: 'refuse', reason: 'Only the role that leads the issue can make a request.' }
    ])
  })

  it('still checks the token and that the team runs first', () => {
    const before = started()
    const forged = {
      ...answerTo('taskmaster-1', 'x', 'librarian-q1'),
      rejected: 'wrong-token' as const
    }
    expect(decide(...before, forged)).toMatchObject([
      { type: 'refuse', reason: 'The token or role of the request does not match.' }
    ])
    const events = [...started(), answerTo('taskmaster-1', 'x', 'librarian-q1')]
    expect(decideRequests(state({ events, agents: agents(), running: false }))).toMatchObject([
      { type: 'refuse', reason: 'The team is not running.' }
    ])
  })
})

/** A choice as the request command writes it (#432), from the lead unless said. */
const choose = (
  step: string | undefined,
  choice: { model?: string; effort?: string },
  from = 'taskmaster-1'
) => agentEvent(at(), from, 'request', { request: 'choose', step, ...choice })

describe('decideRequests: choosing a model and effort (#432)', () => {
  /** A role at Default at every step but after, as a project with the option on gives it. */
  const role = (name: string, change: Partial<StepChoice> = {}): StepChoice => ({
    role: name,
    title: name.charAt(0).toUpperCase() + name.slice(1),
    modelSet: false,
    effortSet: false,
    ...change
  })
  const choosing = {
    before: role('planner'),
    build: role('worker'),
    review: role('reviewer')
  }
  /** A led team before its worker and reviewer start. */
  const led = [
    taskmaster(),
    worker({ sessionId: null, startedAt: null, session: null }),
    reviewer({ sessionId: null, startedAt: null, session: null })
  ]
  const on = { choosing, agents: led }

  it('keeps a model and an effort for the role at a step its agent has not started, by its name', () => {
    expect(answer(choose('build', { model: 'sonnet', effort: 'high' }), on)).toEqual({
      type: 'choose',
      source: expect.any(String),
      step: 'build',
      role: 'worker',
      title: 'Worker',
      choice: { model: 'sonnet', effort: 'high' }
    })
    // Either alone, and a full model name; the part not chosen is left out.
    expect(answer(choose('review', { effort: 'low' }), on)).toMatchObject({
      role: 'reviewer',
      choice: { effort: 'low' }
    })
    expect(answer(choose('build', { model: 'claude-haiku-5-5' }), on)).toMatchObject({
      choice: { model: 'claude-haiku-5-5' }
    })
    // The role at before, which joins the team later, by the project's role there.
    expect(answer(choose('before', { model: 'opus' }), on)).toMatchObject({
      step: 'before',
      role: 'planner'
    })
  })

  it('refuses every choice with the option off, saying so', () => {
    expect(reason(choose('build', { model: 'sonnet' }), { agents: led })).toBe(
      'This project does not let the Taskmaster choose models and effort.'
    )
  })

  it('refuses what the project sets for the role, and takes what it leaves at Default', () => {
    const set = { ...on, choosing: { ...choosing, build: role('worker', { modelSet: true }) } }
    expect(reason(choose('build', { model: 'sonnet' }), set)).toBe(
      "The Worker's model is set in this project."
    )
    expect(reason(choose('build', { model: 'sonnet', effort: 'low' }), set)).toBe(
      "The Worker's model is set in this project."
    )
    // Its effort is still at Default.
    expect(answer(choose('build', { effort: 'low' }), set)).toMatchObject({
      type: 'choose',
      choice: { effort: 'low' }
    })
    const effortSet = {
      ...on,
      choosing: { ...choosing, review: role('reviewer', { effortSet: true }) }
    }
    expect(reason(choose('review', { effort: 'max' }), effortSet)).toBe(
      "The Reviewer's effort is set in this project."
    )
    expect(answer(choose('review', { model: 'opus' }), effortSet)).toMatchObject({
      type: 'choose'
    })
  })

  it('refuses a step with no role on, as a start is', () => {
    expect(reason(choose('after', { model: 'haiku' }), on)).toBe(
      'This project has no role on at the after step.'
    )
  })

  it('refuses once the agent at the step was started: before, or in this run', () => {
    // The worker of `state` has a session.
    expect(reason(choose('build', { model: 'sonnet' }), { choosing })).toBe(
      'The Worker was already started. A choice counts only before its first start.'
    )
    // Stopped or gone, it was started all the same.
    const stopped = worker({ session: { status: null } })
    expect(
      reason(choose('build', { effort: 'low' }), { choosing, agents: [taskmaster(), stopped] })
    ).toBe('The Worker was already started. A choice counts only before its first start.')
    // A start first, then a choice: refused. A choice first, then a start: both.
    const start = request('start-step', 'before')
    const after = choose('before', { model: 'sonnet' })
    expect(
      decideRequests(state({ ...on, events: [start, after] })).map((given) => given.type)
    ).toEqual(['start', 'refuse'])
    const first = choose('before', { model: 'sonnet' })
    const then = request('start-step', 'before')
    expect(
      decideRequests(state({ ...on, events: [first, then] })).map((given) => given.type)
    ).toEqual(['choose', 'start'])
  })

  it('refuses a line written by hand with no step, no model or effort, or one the command refuses', () => {
    const shape = 'A choice names its step and a model, an effort or both.'
    expect(reason(choose(undefined, { model: 'sonnet' }), on)).toBe(shape)
    expect(reason(choose('build', {}), on)).toBe(shape)
    expect(reason(choose('build', { model: 'Big Model' }), on)).toBe('Not a model: Big Model.')
    expect(reason(choose('build', { effort: 'huge' }), on)).toBe('Not an effort level: huge.')
  })

  it('checks the rules in order', () => {
    // A role that does not lead, before the option.
    expect(reason(choose('build', { model: 'sonnet' }, 'worker-1'))).toBe(
      'Only the role that leads the issue can make a request.'
    )
    // The option, before the model and the step.
    expect(reason(choose('after', { model: 'Big Model' }), { agents: led })).toBe(
      'This project does not let the Taskmaster choose models and effort.'
    )
    // The model, before the step's role.
    expect(reason(choose('after', { model: 'Big Model' }), on)).toBe('Not a model: Big Model.')
    // The project's setting, before the start.
    const set = { choosing: { ...choosing, build: role('worker', { modelSet: true }) } }
    expect(reason(choose('build', { model: 'sonnet' }), set)).toBe(
      "The Worker's model is set in this project."
    )
  })

  it("says what it kept, as the command prints it after 'Done: ', with the role's title", () => {
    const source = 'taskmaster-1 request 2026-12-15T10:00:01.000Z'
    const done = (choice: { model?: string; effort?: 'high' }) =>
      requestDone(
        { type: 'choose', source, step: 'build', role: 'worker', title: 'Worker', choice },
        null
      )
    expect(done({ model: 'sonnet', effort: 'high' })).toEqual({
      request: source,
      step: 'build',
      outcome: 'chose',
      model: 'sonnet',
      effort: 'high',
      text: 'chose sonnet, high effort for the Worker.'
    })
    expect(done({ model: 'sonnet' }).text).toBe('chose sonnet for the Worker.')
    expect(done({ effort: 'high' }).text).toBe('chose high effort for the Worker.')
  })
})

const pick = (step: string | undefined, name: string | undefined, from = 'taskmaster-1') =>
  agentEvent(at(), from, 'request', { request: 'pick', step, name })

describe('decideRequests: picking the role that runs a step (#222)', () => {
  /** A led team before its worker and reviewer start, as Start makes it. */
  const led = [
    taskmaster(),
    worker({ sessionId: null, startedAt: null, session: null }),
    reviewer({ sessionId: null, startedAt: null, session: null })
  ]
  const on = { agents: led }

  it('keeps a project role on at a step whose agent has not started, by its name and title', () => {
    expect(answer(pick('build', 'game-dev'), on)).toEqual({
      type: 'pick',
      source: expect.any(String),
      step: 'build',
      role: 'game-dev',
      title: 'Game dev'
    })
    // The built-in role at the step can be picked too: it keeps the step as it is.
    expect(answer(pick('review', 'reviewer'), on)).toMatchObject({
      type: 'pick',
      role: 'reviewer',
      title: 'Reviewer'
    })
    // The step at before, which joins the team later, by the role the team would add there.
    expect(answer(pick('before', 'planner'), on)).toMatchObject({ type: 'pick', step: 'before' })
  })

  it('refuses a role that is off, at another step, at none, or not of this project, with the reason', () => {
    const roles = [
      { name: 'worker', title: 'Worker', step: 'build' as const, on: true },
      { name: 'game-dev', title: 'Game dev', step: 'build' as const, on: false },
      { name: 'tester', title: 'Tester', step: 'review' as const, on: true },
      { name: 'helper', title: 'Helper', step: null, on: true },
      { name: 'taskmaster', title: 'Taskmaster', step: 'lead' as const, on: true }
    ]
    const steps = { build: 'Worker', review: 'Reviewer' }
    const project = { ...on, picking: { steps, roles } }
    expect(reason(pick('build', 'game-dev'), project)).toBe('The Game dev is off in this project.')
    expect(reason(pick('build', 'tester'), project)).toBe(
      'The Tester works at the review step, not the build step.'
    )
    expect(reason(pick('build', 'taskmaster'), project)).toBe(
      'The Taskmaster works at the lead step, not the build step.'
    )
    expect(reason(pick('build', 'helper'), project)).toBe(
      "The Helper is at no step of an issue's path."
    )
    expect(reason(pick('build', 'designer'), project)).toBe(
      'This project has no role named designer.'
    )
  })

  it('refuses a step the team has no role at, as a start is', () => {
    expect(reason(pick('after', 'librarian'), on)).toBe(
      'This project has no role on at the after step.'
    )
  })

  it('refuses once the agent at the step was started: before, or in this run', () => {
    // The worker of `state` has a session.
    expect(reason(pick('build', 'game-dev'))).toBe(
      'The Worker was already started. A pick counts only before its first start.'
    )
    // Stopped or gone, it was started all the same.
    const stopped = worker({ session: { status: null } })
    expect(reason(pick('build', 'game-dev'), { agents: [taskmaster(), stopped] })).toBe(
      'The Worker was already started. A pick counts only before its first start.'
    )
    // A start first, then a pick: refused. A pick first, then a start: both.
    const start = request('start-step', 'before')
    const after = pick('before', 'planner')
    expect(
      decideRequests(state({ ...on, events: [start, after] })).map((given) => given.type)
    ).toEqual(['start', 'refuse'])
    const first = pick('before', 'planner')
    const then = request('start-step', 'before')
    expect(
      decideRequests(state({ ...on, events: [first, then] })).map((given) => given.type)
    ).toEqual(['pick', 'start'])
  })

  it('refuses a line written by hand with no step or no role', () => {
    const shape = 'A pick names its step and a role.'
    expect(reason(pick(undefined, 'game-dev'), on)).toBe(shape)
    expect(reason(pick('build', undefined), on)).toBe(shape)
  })

  it('checks the rules in order', () => {
    // A role that does not lead, before anything of the pick.
    expect(reason(pick('build', 'game-dev', 'worker-1'), on)).toBe(
      'Only the role that leads the issue can make a request.'
    )
    // The step, before the role.
    expect(reason(pick('after', 'designer'), on)).toBe(
      'This project has no role on at the after step.'
    )
    // The role, before the start.
    expect(reason(pick('build', 'designer'))).toBe('This project has no role named designer.')
  })

  it("says what it kept, as the command prints it after 'Done: ', with the role's title", () => {
    const source = 'taskmaster-1 request 2026-12-15T10:00:01.000Z'
    expect(
      requestDone(
        { type: 'pick', source, step: 'build', role: 'game-dev', title: 'Game dev' },
        null
      )
    ).toEqual({
      request: source,
      step: 'build',
      outcome: 'picked',
      role: 'game-dev',
      text: 'picked Game dev for the build step.'
    })
  })
})
