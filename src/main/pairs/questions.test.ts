import { describe, expect, it } from 'vitest'
import type { TeamEvent } from '../events/log'
import { UNLISTED_GRACE_MS } from './describe'
import { SILENT_AFTER_MS } from './lead'
import { questionLabel, teamQuestions, type QuestionAgent, type QuestionsInput } from './questions'

const T0 = Date.UTC(2026, 11, 15, 10, 0, 0)
let clock = 0
function at(): string {
  clock += 1
  return new Date(T0 + clock * 1000).toISOString()
}

function report(
  agent: string,
  type: string,
  fields: Record<string, unknown> = {},
  rejected: string | null = null
): TeamEvent {
  const role = agent.split('-')[0] ?? ''
  return {
    kind: 'agent',
    line: { time: at(), agent, role, type, ...fields } as never,
    rejected: rejected as never
  }
}

function app(type: string, fields: Record<string, unknown> = {}): TeamEvent {
  return { kind: 'app', line: { time: at(), by: 'app', type, ...fields } as never }
}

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
      request: `taskmaster-1 request ${request.line.time}`,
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
      request: `taskmaster-1 request ${asked.line.time}`,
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
        sentToPlanningAt: null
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
    expect(passed.lead).toBe('passing')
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
    expect(questions(events).lead).toBe('passing')
    expect(standing(events)).toEqual([
      ['worker-1', false, 'passed-on', 'passed to you'],
      ['reviewer-1', true, 'passed-on', 'passed to you']
    ])
    events.push(report('reviewer-1', 'reviewing'))
    expect(questions(events).lead).toBe('passed')
    // The lead's next line ends what its note was.
    events.push(report('taskmaster-1', 'request', { request: 'skip-step', step: 'before' }))
    expect(questions(events).lead).toBeNull()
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
        ['with-lead', 'answered', 'sent-to-planning', 'passed-on', 'with-you', 'closed'] as const
      ).map((state) => questionLabel(state, 'taskmaster'))
    ).toEqual([
      'with the taskmaster',
      'answered',
      'sent to planning',
      'passed to you',
      'with you',
      'closed'
    ])
  })
})
