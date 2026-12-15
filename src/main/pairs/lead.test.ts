import { describe, expect, it } from 'vitest'
import type { TeamEvent } from '../events/log'
import { beforeStep, decideSilentLead, SILENT_AFTER_MS, type SilentLeadInput } from './lead'
import type { TeamAgentFacts } from './team'

const T0 = Date.UTC(2026, 11, 15, 10, 0, 0)
let clock = 0
function at(): string {
  clock += 1
  return new Date(T0 + clock * 1000).toISOString()
}

function report(agent: string, type: string, rejected: string | null = null): TeamEvent {
  const role = agent.split('-')[0] ?? ''
  return {
    kind: 'agent',
    line: { time: at(), agent, role, type } as never,
    rejected: rejected as never
  }
}

function done(step: string, outcome: string): TeamEvent {
  return {
    kind: 'app',
    line: { time: at(), by: 'app', type: 'request-done', request: 'r', step, outcome } as never
  }
}

describe('beforeStep (#211)', () => {
  it('is deciding until the app has carried out a request about the before step', () => {
    clock = 0
    expect(beforeStep([])).toBe('deciding')
    expect(beforeStep([report('taskmaster-1', 'needs-you')])).toBe('deciding')
    const refused: TeamEvent = {
      kind: 'app',
      line: { time: at(), by: 'app', type: 'request-refused', request: 'r', reason: 'No.' } as never
    }
    expect(beforeStep([refused])).toBe('deciding')
    // A start of a step other than before or build settles nothing.
    expect(beforeStep([done('review', 'started')])).toBe('deciding')
  })

  it('is settled by a skip, or by a start of the build step itself', () => {
    clock = 0
    expect(beforeStep([done('before', 'skipped')])).toBe('settled')
    expect(beforeStep([done('build', 'started')])).toBe('settled')
  })

  it('is planning from a start of it, and settled by an accepted planned report after it', () => {
    clock = 0
    const start = done('before', 'started')
    expect(beforeStep([start])).toBe('planning')
    expect(beforeStep([start, report('planner-1', 'planned', 'wrong-token')])).toBe('planning')
    expect(beforeStep([start, report('planner-1', 'planned')])).toBe('settled')
    // Bringing the planner back plans too.
    expect(beforeStep([done('before', 'brought-back')])).toBe('planning')
  })

  it('reads the log in the order things happened, and stays settled', () => {
    clock = 0
    const planned = report('planner-1', 'planned')
    const start = done('before', 'started')
    // A planned report before the start does not settle it.
    expect(beforeStep([start, planned])).toBe('planning')
    clock = 0
    const skip = done('before', 'skipped')
    const later = done('before', 'started')
    expect(beforeStep([later, skip])).toBe('settled')
  })
})

describe('decideSilentLead (#212)', () => {
  const MESSAGE =
    'The taskmaster has not decided whether #12 is planned first. Ask it in its terminal, or stop the team.'
  const lead = (change: Partial<TeamAgentFacts> = {}): TeamAgentFacts => ({
    id: 'taskmaster-1',
    role: 'taskmaster',
    step: 'lead',
    approvalCounts: false,
    sessionId: 't1',
    startedAt: T0,
    session: { status: 'idle' },
    ...change
  })
  const worker: TeamAgentFacts = {
    id: 'worker-1',
    role: 'worker',
    step: 'build',
    approvalCounts: false,
    sessionId: null,
    startedAt: null,
    session: null
  }
  const silent = (change: Partial<SilentLeadInput> = {}) =>
    decideSilentLead({
      agents: [lead(), worker],
      events: [],
      issueKey: 'fredsoe-io/app#12',
      sessionsKnown: true,
      now: T0 + SILENT_AFTER_MS,
      ...change
    })

  it('needs you once the lead has sat idle without deciding for five minutes after its start', () => {
    clock = 0
    expect(SILENT_AFTER_MS).toBe(5 * 60_000)
    expect(silent()).toEqual({ kind: 'lead-silent', message: MESSAGE })
    expect(silent({ now: T0 + SILENT_AFTER_MS - 1 })).toBeNull()
    // A test shortens the wait.
    expect(silent({ now: T0 + 1500, silentAfterMs: 1000 })).toEqual({
      kind: 'lead-silent',
      message: MESSAGE
    })
    // Worded from the lead's role and the issue's number.
    expect(
      silent({ agents: [lead({ role: 'chief' })], issueKey: 'fredsoe-io/app#3' })?.message
    ).toBe(
      'The chief has not decided whether #3 is planned first. Ask it in its terminal, or stop the team.'
    )
  })

  it('is not silent while it works, waits on a permission prompt, is stopped or gone, or before the list has loaded', () => {
    clock = 0
    for (const session of [
      { status: 'busy' },
      { status: 'waiting' },
      { status: null },
      'unlisted' as const,
      null
    ]) {
      expect(silent({ agents: [lead({ session }), worker] })).toBeNull()
    }
    expect(silent({ sessionsKnown: false })).toBeNull()
    expect(silent({ agents: [lead({ startedAt: null }), worker] })).toBeNull()
  })

  it('is over once the before step is settled or planning, but not after a refused request', () => {
    clock = 0
    expect(silent({ events: [done('before', 'skipped')] })).toBeNull()
    expect(silent({ events: [done('before', 'started')] })).toBeNull()
    const refused: TeamEvent = {
      kind: 'app',
      line: { time: at(), by: 'app', type: 'request-refused', request: 'r', reason: 'No.' } as never
    }
    expect(silent({ events: [report('taskmaster-1', 'request'), refused] })).toEqual({
      kind: 'lead-silent',
      message: MESSAGE
    })
  })

  it('leaves a lead that asked you something or failed to that, until it reports or asks again', () => {
    clock = 0
    expect(silent({ events: [report('taskmaster-1', 'needs-you')] })).toBeNull()
    expect(silent({ events: [report('taskmaster-1', 'failed')] })).toBeNull()
    // A rejected report is not its question, and a request after the question closes it.
    expect(silent({ events: [report('taskmaster-1', 'needs-you', 'wrong-token')] })).not.toBeNull()
    expect(
      silent({ events: [report('taskmaster-1', 'needs-you'), report('taskmaster-1', 'request')] })
    ).not.toBeNull()
    // Another agent's question is not the lead's.
    expect(silent({ events: [report('worker-1', 'needs-you')] })).not.toBeNull()
  })

  it('needs nothing in a team with no lead', () => {
    clock = 0
    expect(silent({ agents: [worker] })).toBeNull()
  })
})
