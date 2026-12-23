import { describe, expect, it } from 'vitest'
import { agentEvent, appEvent, askedLibrarian } from '../../../test/helpers/events'
import { requestSource } from '../../shared/events'
import type { RejectReason, TeamEvent } from '../events/log'
import { UNLISTED_GRACE_MS } from './describe'
import { SILENT_AFTER_MS } from './lead'
import { questionLabel, teamQuestions, type QuestionAgent, type QuestionsInput } from './questions'

const T0 = Date.UTC(2026, 11, 15, 10, 0, 0)
let clock = 0
function at(): string {
  clock += 1
  return new Date(T0 + clock * 1000).toISOString()
}

const report = (
  agent: string,
  type: string,
  fields: Record<string, unknown> = {},
  rejected: RejectReason | null = null
) => agentEvent(at(), agent, type, fields, rejected)
const app = (type: string, fields: Record<string, unknown> = {}): TeamEvent =>
  appEvent(at(), type, fields)

const idle = { status: 'idle' }
const busy = { status: 'busy' }

function agent(id: string, step: QuestionAgent['step'], change: Partial<QuestionAgent> = {}) {
  return {
    id,
    role: id.split('-')[0] ?? '',
    step,
    session: idle,
    startedAt: T0,
    ...change
  }
}
const lead = (change: Partial<QuestionAgent> = {}) => agent('taskmaster-1', 'lead', change)
const worker = () => agent('worker-1', 'build')
const reviewer = () => agent('reviewer-1', 'review')
const planner = () => agent('planner-1', 'before')
const led = () => [lead(), worker(), reviewer()]

const asks = (agentId: string, question: string) => report(agentId, 'needs-you', { question })
/** The lead's line about a question, as the app records it once typed. */
const told = (question: TeamEvent) =>
  app('handoff-delivered', {
    source: `${question.line.agent} ${question.line.type} ${question.line.time}`,
    to: 'taskmaster-1',
    text: 'x'
  })
/** An answer of the lead, and the app saving it (#209). */
function answer(to: string, text: string): TeamEvent[] {
  const request = report('taskmaster-1', 'request', { request: 'answer', to, text })
  return [
    request,
    app('request-done', {
      request: requestSource(request.line),
      outcome: 'answered',
      agent: to,
      fromRole: 'taskmaster',
      message: `001-taskmaster-1-to-${to}.md`,
      text: 'saved'
    })
  ]
}
/** A request of the lead about the before step, and the app's answer to it. */
function step(request: string, outcome: string): TeamEvent[] {
  const asked = report('taskmaster-1', 'request', { request, step: 'before' })
  return [
    asked,
    app('request-done', {
      request: requestSource(asked.line),
      step: 'before',
      outcome
    })
  ]
}

const NOW = T0 + 60_000
function questions(
  events: TeamEvent[],
  agents: QuestionAgent[] = led(),
  change: Partial<QuestionsInput> = {}
) {
  return teamQuestions({ agents, events, now: NOW, ...change })
}
/** Each question as [agent, open, state, label]. */
const standing = (
  events: TeamEvent[],
  agents?: QuestionAgent[],
  change?: Partial<QuestionsInput>
) =>
  questions(events, agents, change).questions.map((question) => [
    question.agent,
    question.open,
    question.state,
    question.label
  ])

describe('teamQuestions (#213)', () => {
  it('sends the question of an agent of a led team to the lead, and none to you', () => {
    clock = 0
    const question = asks('worker-1', 'Include archived rows?')
    expect(questions([question]).questions).toEqual([
      {
        agent: 'worker-1',
        role: 'worker',
        time: question.line.time,
        text: 'Include archived rows?',
        open: true,
        state: 'with-lead',
        label: 'with the taskmaster',
        lead: 'taskmaster',
        note: null,
        source: `worker-1 needs-you ${question.line.time}`,
        sentToPlanningAt: null,
        waitOn: `worker-1 needs-you ${question.line.time}`,
        librarian: null
      }
    ])
    // Of any agent of the team that is not at the before step: by its step, not its name.
    expect(standing([asks('reviewer-1', 'Squash?')])).toEqual([
      ['reviewer-1', true, 'with-lead', 'with the taskmaster']
    ])
    const chief = [{ ...lead(), id: 'chief-1', role: 'chief' }, worker()]
    expect(standing([asks('worker-1', 'x?')], chief)).toEqual([
      ['worker-1', true, 'with-lead', 'with the chief']
    ])
  })

  it('brings the question to you in a team with no lead, as before', () => {
    clock = 0
    expect(standing([asks('worker-1', 'x?')], [worker(), reviewer()])).toEqual([
      ['worker-1', true, 'with-you', 'with you']
    ])
  })

  it("brings the lead's own question and the planner's to you", () => {
    clock = 0
    expect(standing([asks('taskmaster-1', 'Plan it?')])).toEqual([
      ['taskmaster-1', true, 'with-you', 'with you']
    ])
    expect(standing([asks('planner-1', 'Archive or delete?')], [...led(), planner()])).toEqual([
      ['planner-1', true, 'with-you', 'with you']
    ])
  })

  it('says a question the lead answered is answered, with the answer in full, open until the agent reports again', () => {
    clock = 0
    const events = [
      asks('worker-1', 'Where is the date helper?'),
      ...answer('worker-1', 'In src/shared/dates.ts.\nIt takes a Date.\n')
    ]
    expect(questions(events).questions[0]).toMatchObject({
      open: true,
      state: 'answered',
      label: 'answered',
      note: { role: 'taskmaster', text: 'In src/shared/dates.ts.\nIt takes a Date.\n' }
    })
    // Once it reports again, it is closed, and the list still says what happened.
    events.push(report('worker-1', 'implementing'))
    expect(questions(events).questions[0]).toMatchObject({
      open: false,
      state: 'answered',
      label: 'answered',
      note: { role: 'taskmaster', text: 'In src/shared/dates.ts.\nIt takes a Date.\n' }
    })
  })

  it('says a question is sent to planning when the lead starts the before step or brings its agent back', () => {
    clock = 0
    for (const outcome of ['started', 'brought-back']) {
      const events = [asks('worker-1', 'Round or square?'), ...step('start-step', outcome)]
      expect(questions(events).questions[0]).toMatchObject({
        open: true,
        state: 'sent-to-planning',
        label: 'sent to planning',
        note: null,
        sentToPlanningAt: events.at(-1)?.line.time
      })
    }
    // Not when the app refused it.
    const refused = [asks('worker-1', 'Round or square?'), ...step('start-step', 'refused')]
    expect(standing(refused)).toEqual([['worker-1', true, 'with-lead', 'with the taskmaster']])
  })

  it('passes the questions with the lead on to you with its note, while they are open', () => {
    clock = 0
    const events = [
      asks('worker-1', 'Include archived rows?'),
      asks('reviewer-1', 'Squash or not?'),
      asks('taskmaster-1', 'The issue does not say, and it is your call.')
    ]
    const passed = questions(events)
    expect(passed.passing).toBe(true)
    // You answer them on the lead, which can act (#544).
    expect(passed.leadCanAct).toBe(true)
    expect(passed.questions).toMatchObject([
      {
        agent: 'worker-1',
        state: 'passed-on',
        label: 'passed to you',
        note: { role: 'taskmaster', text: 'The issue does not say, and it is your call.' }
      },
      {
        agent: 'reviewer-1',
        state: 'passed-on',
        note: { role: 'taskmaster', text: 'The issue does not say, and it is your call.' }
      }
    ])
    // The lead's note is not a question of its own.
    expect(passed.questions).toHaveLength(2)

    // You answer the worker in its terminal: it reports again, and its question is closed.
    events.push(report('worker-1', 'implementing'))
    expect(questions(events).passing).toBe(true)
    expect(standing(events)).toEqual([
      ['worker-1', false, 'passed-on', 'passed to you'],
      ['reviewer-1', true, 'passed-on', 'passed to you']
    ])
    events.push(report('reviewer-1', 'reviewing'))
    expect(questions(events).passing).toBe(true)
    // The lead's next line ends what its note was.
    events.push(report('taskmaster-1', 'request', { request: 'skip-step', step: 'before' }))
    expect(questions(events).passing).toBe(false)
  })

  // #544: you answer a question passed on on the lead, unless the lead cannot act.
  it('says whether the lead can act on a question it passed on: not once it failed, stopped or is gone', () => {
    clock = 0
    const events = [asks('worker-1', 'Include archived rows?'), asks('taskmaster-1', 'Your call.')]
    const canAct = (change: Partial<QuestionAgent>, more: TeamEvent[] = []) =>
      questions([...events, ...more], [lead(change), worker()]).leadCanAct
    expect(canAct({})).toBe(true)
    expect(canAct({ session: busy })).toBe(true)
    expect(canAct({ session: 'unknown' })).toBe(true)
    expect(canAct({ session: { status: null } })).toBe(false)
    expect(canAct({ session: 'unlisted', startedAt: NOW - UNLISTED_GRACE_MS })).toBe(false)
    expect(canAct({}, [report('taskmaster-1', 'failed', { reason: 'x' })])).toBe(false)
    // The question stays passed on: who answers it is the describer's to say.
    expect(standing(events, [lead({ session: { status: null } }), worker()])).toEqual([
      ['worker-1', true, 'passed-on', 'passed to you']
    ])
    // A team with no lead has no lead to act.
    expect(questions([asks('worker-1', 'x?')], [worker()]).leadCanAct).toBe(false)
  })

  it('brings a question to you when the lead sat idle the wait after its line, with why', () => {
    clock = 0
    const question = asks('worker-1', 'Include archived rows?')
    const events = [question, told(question)]
    const typedAt = Date.parse(events[1]?.line.time ?? '')
    const after = (ms: number, change: Partial<QuestionAgent> = {}) =>
      questions(events, [lead(change), worker()], { now: typedAt + ms }).questions[0]
    expect(after(SILENT_AFTER_MS - 1)).toMatchObject({ state: 'with-lead', note: null })
    expect(after(SILENT_AFTER_MS)).toMatchObject({
      open: true,
      state: 'with-you',
      label: 'with you',
      note: { role: null, text: 'The taskmaster did not answer.' }
    })
    // A lead at work, or on a permission prompt, is not silent.
    expect(after(SILENT_AFTER_MS, { session: busy })?.state).toBe('with-lead')
    expect(after(SILENT_AFTER_MS, { session: { status: 'waiting' } })?.state).toBe('with-lead')
    // A test shortens the wait, as it does the wait for a stuck team.
    expect(
      questions(events, led(), { now: typedAt + 2_000, waitMs: 2_000 }).questions[0]?.state
    ).toBe('with-you')
    // Never before the line was typed: the wait is the lead's, not the question's.
    expect(
      questions([question], led(), { now: T0 + 10 * SILENT_AFTER_MS }).questions[0]?.state
    ).toBe('with-lead')
  })

  it('brings a question to you when the lead cannot act: failed, stopped or gone', () => {
    clock = 0
    const question = asks('worker-1', 'Include archived rows?')
    const by = (change: Partial<QuestionAgent>, events: TeamEvent[] = [question]) =>
      standing(events, [lead(change), worker()])
    const withYou = [['worker-1', true, 'with-you', 'with you']]
    expect(by({ session: { status: null } })).toEqual(withYou)
    expect(by({ session: null })).toEqual(withYou)
    expect(by({ session: 'unlisted', startedAt: NOW - UNLISTED_GRACE_MS })).toEqual(withYou)
    expect(by({}, [report('taskmaster-1', 'failed', { reason: 'x' }), question])).toEqual(withYou)
    // Not while it just started, or the session list has not loaded.
    const withLead = [['worker-1', true, 'with-lead', 'with the taskmaster']]
    expect(by({ session: 'unlisted', startedAt: NOW - 1_000 })).toEqual(withLead)
    expect(by({ session: 'unknown' })).toEqual(withLead)
    // A lead that failed and went on is not failed any more.
    expect(
      by({}, [
        report('taskmaster-1', 'failed', { reason: 'x' }),
        ...step('skip-step', 'skipped'),
        question
      ])
    ).toEqual(withLead)
  })

  it('closes a question when the agent that asked reports again, and a lead question with a request', () => {
    clock = 0
    const events = [asks('worker-1', 'x?'), report('worker-1', 'implementing')]
    expect(standing(events)).toEqual([['worker-1', false, 'closed', 'closed']])
    const own = [asks('taskmaster-1', 'Plan it?'), ...step('skip-step', 'skipped')]
    expect(standing(own)).toEqual([['taskmaster-1', false, 'closed', 'closed']])
    // Each question is its own entry, the oldest first.
    events.push(asks('worker-1', 'y?'))
    expect(standing(events)).toEqual([
      ['worker-1', false, 'closed', 'closed'],
      ['worker-1', true, 'with-lead', 'with the taskmaster']
    ])
  })

  it('reads no rejected report', () => {
    clock = 0
    expect(standing([report('worker-1', 'needs-you', { question: 'x?' }, 'wrong-token')])).toEqual(
      []
    )
  })

  it('labels each state as the Questions list says it', () => {
    expect(
      (
        [
          'with-lead',
          'with-librarian',
          'answered',
          'sent-to-planning',
          'passed-on',
          'with-you',
          'closed'
        ] as const
      ).map((state) => questionLabel(state, 'taskmaster'))
    ).toEqual([
      'with the taskmaster',
      'with a librarian',
      'answered',
      'sent to planning',
      'passed to you',
      'with you',
      'closed'
    ])
  })
})

/** The lead asks a librarian (#220), and the app starts `librarian-q1` for it. */
const askLibrarian = (): TeamEvent[] =>
  askedLibrarian(at(), 'Why are archived rows kept?', '002-taskmaster-1-to-librarian-q1.md')
/** The librarian's answer to the lead, and the app saving it. */
function looksUp(text: string): TeamEvent[] {
  const request = report('librarian-q1', 'request', { request: 'answer', to: 'taskmaster-1', text })
  return [
    request,
    app('request-done', {
      request: requestSource(request.line),
      outcome: 'answered',
      agent: 'taskmaster-1',
      fromRole: 'librarian',
      message: '003-librarian-q1-to-taskmaster-1.md',
      text: 'saved'
    })
  ]
}
const librarian = (change: Partial<QuestionAgent> = {}) =>
  agent('librarian-q1', null, { startedAt: NOW - 1_000, ...change })

describe('teamQuestions: a question the lead asked a librarian about (#220)', () => {
  it('is with a librarian once the app started one, and not before', () => {
    clock = 0
    const question = asks('worker-1', 'Why are archived rows kept?')
    const team = [...led(), librarian()]
    const [request, done] = askLibrarian()
    expect(standing([question, request as TeamEvent], team)).toEqual([
      ['worker-1', true, 'with-lead', 'with the taskmaster']
    ])
    expect(standing([question, request as TeamEvent, done as TeamEvent], team)).toEqual([
      ['worker-1', true, 'with-librarian', 'with a librarian']
    ])
  })

  it("pauses the lead's wait: a lead idle long after its line does not lose it to you", () => {
    clock = 0
    const question = asks('worker-1', 'x?')
    const events = [question, told(question), ...askLibrarian()]
    const typedAt = Date.parse(events[1]?.line.time ?? '')
    const now = typedAt + 10 * SILENT_AFTER_MS
    expect(
      standing(events, [...led(), librarian({ session: busy, startedAt: now - 1_000 })], { now })
    ).toEqual([['worker-1', true, 'with-librarian', 'with a librarian']])
  })

  it("is with the lead again once the librarian answered, with the librarian's answer in full", () => {
    clock = 0
    const events = [
      asks('worker-1', 'Why are archived rows kept?'),
      ...askLibrarian(),
      ...looksUp('Since #41: the audit needs them.\nSee docs/wiki/data.md.\n')
    ]
    expect(questions(events, [...led(), librarian()]).questions[0]).toMatchObject({
      open: true,
      state: 'with-lead',
      label: 'with the taskmaster',
      note: null,
      lookedUp: {
        role: 'librarian',
        text: 'Since #41: the audit needs them.\nSee docs/wiki/data.md.\n'
      }
    })
    // The lead passes it on: answered, and what was looked up stays.
    events.push(...answer('worker-1', 'Keep them: the audit needs them.'))
    expect(questions(events, [...led(), librarian()]).questions[0]).toMatchObject({
      state: 'answered',
      note: { role: 'taskmaster', text: 'Keep them: the audit needs them.' },
      lookedUp: { role: 'librarian' }
    })
  })

  it("starts the lead's wait again when the line about the librarian's answer is typed", () => {
    clock = 0
    const question = asks('worker-1', 'x?')
    const before = [question, told(question), ...askLibrarian()]
    const looked = looksUp('Here.')
    const events = [...before, ...looked]
    const team = [...led(), librarian()]
    const savedAt = Date.parse(looked[1]?.line.time ?? '')
    // Not before that line is typed, however long ago the first one was.
    expect(standing(events, team, { now: savedAt + 10 * SILENT_AFTER_MS })).toEqual([
      ['worker-1', true, 'with-lead', 'with the taskmaster']
    ])
    events.push(
      app('handoff-delivered', {
        source: requestSource({ agent: 'librarian-q1', time: looked[0]?.line.time ?? '' }),
        to: 'taskmaster-1',
        text: 'x'
      })
    )
    const typedAt = Date.parse(events.at(-1)?.line.time ?? '')
    const after = (ms: number) => questions(events, team, { now: typedAt + ms }).questions[0]
    expect(after(SILENT_AFTER_MS - 1)?.state).toBe('with-lead')
    expect(after(SILENT_AFTER_MS)).toMatchObject({
      state: 'with-you',
      note: { role: null, text: 'The taskmaster did not answer.' }
    })
  })

  it('is with the lead again when the librarian failed, and its wait starts on that line', () => {
    clock = 0
    const question = asks('worker-1', 'x?')
    const before = [question, told(question), ...askLibrarian()]
    const failed = report('librarian-q1', 'failed', { reason: 'Not in the history.' })
    const events = [...before, failed]
    const team = [...led(), librarian()]
    expect(standing(events, team)).toEqual([['worker-1', true, 'with-lead', 'with the taskmaster']])
    events.push(
      app('handoff-delivered', {
        source: `librarian-q1 failed ${failed.line.time}`,
        to: 'taskmaster-1',
        text: 'x'
      })
    )
    const typedAt = Date.parse(events.at(-1)?.line.time ?? '')
    expect(standing(events, team, { now: typedAt + SILENT_AFTER_MS })).toEqual([
      ['worker-1', true, 'with-you', 'with you']
    ])
  })

  it('comes to you when the librarian sat idle the wait after its start, with no answer', () => {
    clock = 0
    const events = [asks('worker-1', 'x?'), ...askLibrarian()]
    const by = (change: Partial<QuestionAgent>) =>
      questions(events, [...led(), librarian(change)]).questions[0]
    expect(by({ startedAt: NOW - SILENT_AFTER_MS + 1 })?.state).toBe('with-librarian')
    expect(by({ startedAt: NOW - SILENT_AFTER_MS })).toMatchObject({
      open: true,
      state: 'with-you',
      label: 'with you',
      note: { role: null, text: 'The librarian did not answer.' }
    })
    // A librarian at work is not silent.
    expect(by({ startedAt: NOW - SILENT_AFTER_MS, session: busy })?.state).toBe('with-librarian')
  })

  it('is sent to planning when the lead sends the issue back meanwhile', () => {
    clock = 0
    const events = [asks('worker-1', 'x?'), ...askLibrarian(), ...step('start-step', 'started')]
    expect(standing(events, [...led(), planner(), librarian()])).toEqual([
      ['worker-1', true, 'sent-to-planning', 'sent to planning']
    ])
  })

  it('is closed when the agent that asked reports again', () => {
    clock = 0
    const events = [asks('worker-1', 'x?'), ...askLibrarian(), report('worker-1', 'implementing')]
    expect(standing(events, [...led(), librarian()])).toEqual([
      ['worker-1', false, 'closed', 'closed']
    ])
  })

  it('takes with it only the questions with the lead, and leaves a later one with the lead', () => {
    clock = 0
    const events = [
      asks('worker-1', 'x?'),
      ...step('start-step', 'started'),
      asks('reviewer-1', 'Which tests?'),
      ...askLibrarian(),
      asks('worker-1', 'y?')
    ]
    expect(standing(events, [...led(), planner(), librarian()])).toEqual([
      ['worker-1', false, 'sent-to-planning', 'sent to planning'],
      ['reviewer-1', true, 'with-librarian', 'with a librarian'],
      ['worker-1', true, 'with-lead', 'with the taskmaster']
    ])
  })
})
