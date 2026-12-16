import { describe, expect, it } from 'vitest'
import type { TeamEvent } from '../events/log'
import { askedLine, decideLibrarianStops, questionLibrarians } from './librarian'
import type { TeamAgentFacts } from './team'

const T0 = Date.UTC(2026, 11, 16, 10, 0, 0)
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

/** The lead's question, and the app starting `agent` for it. */
function ask(text: string, agent = 'librarian-q1', number = 1): TeamEvent[] {
  const request = report('taskmaster-1', 'request', { request: 'ask-librarian', text })
  return [
    request,
    app('request-done', {
      request: `taskmaster-1 request ${request.line.time}`,
      outcome: 'asked-librarian',
      agent,
      fromRole: 'taskmaster',
      message: `00${number}-taskmaster-1-to-${agent}.md`,
      text: 'asked'
    })
  ]
}

/** An answer of `from`, and the app saving it. */
function answers(from: string, to = 'taskmaster-1'): TeamEvent[] {
  const request = report(from, 'request', { request: 'answer', to, text: 'Here.' })
  return [
    request,
    app('request-done', {
      request: `${from} request ${request.line.time}`,
      outcome: 'answered',
      agent: to,
      fromRole: from.split('-')[0],
      message: `009-${from}-to-${to}.md`,
      text: 'saved'
    })
  ]
}

describe('askedLine (#220)', () => {
  it('reads the librarian and the file the app said it started for a question', () => {
    const [, done] = ask('Why?')
    expect(done?.kind === 'app' && askedLine(done.line)).toEqual({
      request: `taskmaster-1 request ${new Date(T0 + clock * 1000 - 1000).toISOString()}`,
      agent: 'librarian-q1',
      message: '001-taskmaster-1-to-librarian-q1.md'
    })
  })

  it('is null for any other line, and for one whose file the app could not have made', () => {
    const line = (fields: Record<string, unknown>) =>
      askedLine({ time: 't', by: 'app', type: 'request-done', ...fields } as never)
    expect(line({ request: 'r', outcome: 'answered', agent: 'a', message: '001-a-to-b.md' })).toBe(
      null
    )
    expect(line({ request: 'r', outcome: 'asked-librarian', agent: 'a', message: '../x' })).toBe(
      null
    )
    expect(line({ outcome: 'asked-librarian', agent: 'a', message: '001-a-to-b.md' })).toBe(null)
  })
})

describe('questionLibrarians (#220)', () => {
  it('lists each librarian started for a question: who asked, what, and what became of it', () => {
    clock = 0
    const events = [...ask('Why are archived rows kept?\n')]
    const asked = questionLibrarians(events).get('librarian-q1')
    expect(asked).toMatchObject({
      agent: 'librarian-q1',
      by: 'taskmaster-1',
      question: 'Why are archived rows kept?\n',
      message: '001-taskmaster-1-to-librarian-q1.md',
      answered: null,
      failed: null,
      stopped: false
    })
    const answer = answers('librarian-q1')
    events.push(...answer, app('agent-stopped', { agent: 'librarian-q1', source: 'x' }))
    expect(questionLibrarians(events).get('librarian-q1')).toMatchObject({
      answered: `librarian-q1 request ${answer[0]?.line.time}`,
      stopped: true
    })
  })

  it('knows its failure, and only its own reports', () => {
    clock = 0
    const events = [
      report('librarian-q1', 'failed', { reason: 'before' }),
      ...ask('Why?'),
      report('worker-1', 'failed', { reason: 'x' }),
      report('librarian-q1', 'failed', { reason: 'y' }, 'wrong-token')
    ]
    expect(questionLibrarians(events).get('librarian-q1')?.failed).toBeNull()
    const failed = report('librarian-q1', 'failed', { reason: 'Not in the history.' })
    events.push(failed)
    expect(questionLibrarians(events).get('librarian-q1')?.failed).toBe(
      `librarian-q1 failed ${failed.line.time}`
    )
  })

  it('lists no agent the app did not start for a question', () => {
    clock = 0
    const refused = report('taskmaster-1', 'request', { request: 'ask-librarian', text: 'x' })
    const events = [
      refused,
      app('request-refused', { request: `taskmaster-1 request ${refused.line.time}`, reason: 'x' }),
      ...answers('librarian-1')
    ]
    expect([...questionLibrarians(events).keys()]).toEqual([])
  })
})

describe('decideLibrarianStops (#220)', () => {
  const librarian = (change: Partial<TeamAgentFacts> = {}): TeamAgentFacts => ({
    id: 'librarian-q1',
    role: 'librarian',
    step: null,
    forQuestion: true,
    approvalCounts: false,
    sessionId: 'session-q1',
    startedAt: T0,
    session: { status: 'idle' },
    ...change
  })

  it('stops no librarian before it answered or failed, however idle', () => {
    clock = 0
    const events = [...ask('Why?')]
    expect(decideLibrarianStops({ agents: [librarian()], events })).toEqual([])
    // An answer the app refused is no answer.
    const refused = report('librarian-q1', 'request', {
      request: 'answer',
      to: 'worker-1',
      text: 'x'
    })
    events.push(
      refused,
      app('request-refused', { request: `librarian-q1 request ${refused.line.time}`, reason: 'x' })
    )
    expect(decideLibrarianStops({ agents: [librarian()], events })).toEqual([])
  })

  it('stops it after its answer or its failure, while its session is not busy', () => {
    clock = 0
    const events = [...ask('Why?')]
    const answer = answers('librarian-q1')
    events.push(...answer)
    const source = `librarian-q1 request ${answer[0]?.line.time}`
    expect(decideLibrarianStops({ agents: [librarian()], events })).toEqual([
      { agentId: 'librarian-q1', sessionId: 'session-q1', source }
    ])
    // Not while it is still at work, or with no session to stop.
    for (const session of [{ status: 'busy' }, { status: null }, 'unlisted' as const, null]) {
      expect(decideLibrarianStops({ agents: [librarian({ session })], events })).toEqual([])
    }
    expect(decideLibrarianStops({ agents: [librarian({ sessionId: null })], events })).toEqual([])
    // Once: the app wrote that it stopped it, so one you restart runs on.
    events.push(app('agent-stopped', { agent: 'librarian-q1', source }))
    expect(decideLibrarianStops({ agents: [librarian()], events })).toEqual([])

    clock = 0
    const failedToo = [...ask('Why?')]
    const failed = report('librarian-q1', 'failed', { reason: 'x' })
    failedToo.push(failed)
    expect(
      decideLibrarianStops({
        agents: [librarian({ session: { status: 'waiting' } })],
        events: failedToo
      })
    ).toEqual([
      {
        agentId: 'librarian-q1',
        sessionId: 'session-q1',
        source: `librarian-q1 failed ${failed.line.time}`
      }
    ])
  })

  it('stops no other agent, however it answered', () => {
    clock = 0
    const events = [...answers('taskmaster-1', 'worker-1'), report('worker-1', 'failed')]
    const worker = { ...librarian(), id: 'worker-1', role: 'worker', step: 'build' as const }
    expect(decideLibrarianStops({ agents: [worker], events })).toEqual([])
  })
})
