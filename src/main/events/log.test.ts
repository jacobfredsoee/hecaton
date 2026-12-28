import { appendFileSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { tempFolder } from '../../../test/helpers/git'
import { expectMode } from '../../../test/helpers/modes'
import type { AgentEventType, AppEventType } from '../../shared/events'
import {
  appendAppEvent,
  followEventLog,
  inTimeOrder,
  parseEventLog,
  type TeamAgents,
  type TeamEvent
} from './log'
import { newToken } from './tokens'

const agents: TeamAgents = {
  'worker-1': { role: 'worker', token: 'w0rkert0ken00000', step: 'build' },
  'reviewer-1': { role: 'reviewer', token: 'rev1ewert0ken000', step: 'review' },
  'planner-1': { role: 'planner', token: 'pl4nnert0ken0000', step: 'before' }
}

function line(fields: Record<string, unknown>): string {
  return JSON.stringify({ time: '2026-12-11T18:00:00.000Z', ...fields })
}

describe('parseEventLog', () => {
  it('reads agent and app events, without the tokens', () => {
    const text = [
      line({
        agent: 'worker-1',
        role: 'worker',
        type: 'pr-opened',
        pr: 12,
        sha: 'abc1234',
        token: 'w0rkert0ken00000'
      }),
      line({ by: 'app', type: 'handoff-delivered', to: 'reviewer-1' }),
      line({
        agent: 'reviewer-1',
        role: 'reviewer',
        type: 'verdict',
        verdict: 'approve',
        sha: 'abc1234',
        token: 'rev1ewert0ken000'
      })
    ].join('\n')
    const { events, badLines } = parseEventLog(text, agents)
    expect(badLines).toBe(0)
    expect(events).toEqual([
      {
        kind: 'agent',
        line: {
          time: '2026-12-11T18:00:00.000Z',
          agent: 'worker-1',
          role: 'worker',
          type: 'pr-opened',
          pr: 12,
          sha: 'abc1234'
        },
        rejected: null
      },
      {
        kind: 'app',
        line: {
          time: '2026-12-11T18:00:00.000Z',
          by: 'app',
          type: 'handoff-delivered',
          to: 'reviewer-1'
        }
      },
      {
        kind: 'agent',
        line: {
          time: '2026-12-11T18:00:00.000Z',
          agent: 'reviewer-1',
          role: 'reviewer',
          type: 'verdict',
          verdict: 'approve',
          sha: 'abc1234'
        },
        rejected: null
      }
    ])
  })

  it('skips and counts bad lines, never failing', () => {
    const text = [
      'not json',
      line({ agent: 'worker-1', role: 'worker', type: 'celebrating', token: 'w0rkert0ken00000' }),
      line({ by: 'someone', type: 'merged' }),
      '{"half": ',
      line({ agent: 'worker-1', role: 'worker', type: 'checks', token: 'w0rkert0ken00000' }),
      ''
    ].join('\n')
    const { events, badLines } = parseEventLog(text, agents)
    expect(badLines).toBe(4)
    expect(events).toHaveLength(1)
  })

  it.each([
    [
      'a token that does not match the agent',
      { agent: 'worker-1', role: 'worker', type: 'checks', token: 'someoneelse00000' },
      'wrong-token'
    ],
    [
      'an agent the team does not have',
      { agent: 'intruder', role: 'worker', type: 'checks', token: 'w0rkert0ken00000' },
      'unknown-agent'
    ],
    [
      'a role that is not the agent role',
      { agent: 'worker-1', role: 'reviewer', type: 'reviewing', token: 'w0rkert0ken00000' },
      'wrong-role'
    ],
    [
      'a verdict from a role that is not at the review step',
      {
        agent: 'worker-1',
        role: 'worker',
        type: 'verdict',
        verdict: 'approve',
        sha: 'abc1234',
        token: 'w0rkert0ken00000'
      },
      'not-allowed'
    ],
    [
      'that an issue is planned from a role that is not at the before step (#205)',
      { agent: 'worker-1', role: 'worker', type: 'planned', token: 'w0rkert0ken00000' },
      'not-allowed'
    ],
    [
      'that an issue is planned from a role at review (#205)',
      { agent: 'reviewer-1', role: 'reviewer', type: 'planned', token: 'rev1ewert0ken000' },
      'not-allowed'
    ],
    [
      'a verdict from a role at the before step (#205)',
      {
        agent: 'planner-1',
        role: 'planner',
        type: 'verdict',
        verdict: 'approve',
        sha: 'abc1234',
        token: 'pl4nnert0ken0000'
      },
      'not-allowed'
    ],
    [
      'a prototype key as agent',
      { agent: '__proto__', role: 'worker', type: 'checks', token: 'x' },
      'unknown-agent'
    ]
  ])('rejects %s', (_label, fields, reason) => {
    const { events } = parseEventLog(line(fields), agents)
    expect(events).toMatchObject([{ kind: 'agent', rejected: reason }])
  })

  // #215: only the agent that reported the pull request may sign off.
  describe('signed-off', () => {
    const worker = { agent: 'worker-1', role: 'worker', token: 'w0rkert0ken00000' }
    const reviewer = { agent: 'reviewer-1', role: 'reviewer', token: 'rev1ewert0ken000' }
    const opened = (by: Record<string, string>) =>
      line({ ...by, type: 'pr-opened', pr: 12, sha: 'abc1234' })
    const signedOff = (by: Record<string, string>) => line({ ...by, type: 'signed-off', pr: 12 })
    const outcome = (...lines: string[]) =>
      parseEventLog(lines.join('\n'), agents).events.map((event) =>
        event.kind === 'agent' ? [event.line.agent, event.line.type, event.rejected] : null
      )

    it('accepts it from the agent that reported the pull request', () => {
      expect(outcome(opened(worker), signedOff(worker))).toEqual([
        ['worker-1', 'pr-opened', null],
        ['worker-1', 'signed-off', null]
      ])
      const [, event] = parseEventLog([opened(worker), signedOff(worker)].join('\n'), agents).events
      expect(event).toEqual({
        kind: 'agent',
        line: {
          time: '2026-12-11T18:00:00.000Z',
          agent: 'worker-1',
          role: 'worker',
          type: 'signed-off',
          pr: 12
        },
        rejected: null
      })
    })

    it('rejects it from another agent of the team', () => {
      expect(outcome(opened(worker), signedOff(reviewer))).toEqual([
        ['worker-1', 'pr-opened', null],
        ['reviewer-1', 'signed-off', 'not-allowed']
      ])
    })

    it('rejects it before a pull request is reported, and after one that was rejected', () => {
      expect(outcome(signedOff(worker))).toEqual([['worker-1', 'signed-off', 'not-allowed']])
      expect(outcome(opened({ ...worker, token: 'someoneelse00000' }), signedOff(worker))).toEqual([
        ['worker-1', 'pr-opened', 'wrong-token'],
        ['worker-1', 'signed-off', 'not-allowed']
      ])
    })

    it('goes by the first agent that reported the pull request', () => {
      expect(outcome(opened(worker), opened(reviewer), signedOff(reviewer))).toEqual([
        ['worker-1', 'pr-opened', null],
        ['reviewer-1', 'pr-opened', null],
        ['reviewer-1', 'signed-off', 'not-allowed']
      ])
    })
  })
})

describe('parseEventLog: the planner (#205)', () => {
  it('accepts planning and planned from a role at the before step, and planning from any role', () => {
    const text = [
      line({ agent: 'planner-1', role: 'planner', type: 'planning', token: 'pl4nnert0ken0000' }),
      line({ agent: 'planner-1', role: 'planner', type: 'planned', token: 'pl4nnert0ken0000' }),
      line({ agent: 'worker-1', role: 'worker', type: 'planning', token: 'w0rkert0ken00000' })
    ].join('\n')
    const { events, badLines } = parseEventLog(text, agents)
    expect(badLines).toBe(0)
    expect(
      events.map((event) => event.kind === 'agent' && [event.line.type, event.rejected])
    ).toEqual([
      ['planning', null],
      ['planned', null],
      ['planning', null]
    ])
  })

  it('reads the step, not the name: a role at before of another name may report planned', () => {
    const scout = {
      'scout-1': { role: 'scout', token: 'sc0utt0ken000000', step: 'before' as const }
    }
    const { events } = parseEventLog(
      line({ agent: 'scout-1', role: 'scout', type: 'planned', token: 'sc0utt0ken000000' }),
      scout
    )
    expect(events).toMatchObject([{ kind: 'agent', rejected: null }])
  })
})

describe('parseEventLog: the after step (#217)', () => {
  const team: TeamAgents = {
    ...agents,
    'heron-1': { role: 'heron', token: 'her0nt0ken000000', step: 'after' }
  }
  const outcome = (agent: string, role: string, token: string) =>
    parseEventLog(
      ['filing', 'nothing-to-file'].map((type) => line({ agent, role, type, token })).join('\n'),
      team
    ).events.map((event) => event.kind === 'agent' && [event.line.type, event.rejected])

  it('accepts filing and nothing-to-file from a role at the after step, whatever its name', () => {
    expect(outcome('heron-1', 'heron', 'her0nt0ken000000')).toEqual([
      ['filing', null],
      ['nothing-to-file', null]
    ])
  })

  it('refuses them from a role at another step', () => {
    expect(outcome('worker-1', 'worker', 'w0rkert0ken00000')).toEqual([
      ['filing', 'not-allowed'],
      ['nothing-to-file', 'not-allowed']
    ])
    expect(outcome('reviewer-1', 'reviewer', 'rev1ewert0ken000')).toEqual([
      ['filing', 'not-allowed'],
      ['nothing-to-file', 'not-allowed']
    ])
  })

  it('reads the app starting the after step', () => {
    const { events, badLines } = parseEventLog(
      line({ by: 'app', type: 'after-step-started', agent: 'heron-1', pr: 12 }),
      team
    )
    expect(badLines).toBe(0)
    expect(events).toMatchObject([{ kind: 'app', line: { type: 'after-step-started' } }])
  })
})

describe('parseEventLog: requests (#208)', () => {
  const team: TeamAgents = {
    ...agents,
    'taskmaster-1': { role: 'taskmaster', token: 't4skm4stert0ken0', step: 'lead' }
  }
  const request = (agent: string, role: string, token: string) =>
    line({ agent, role, type: 'request', request: 'skip-step', step: 'before', token })

  it('reads a request with what it asks for, and checks only its token and role', () => {
    const text = [
      request('taskmaster-1', 'taskmaster', 't4skm4stert0ken0'),
      // Who may ask is for the app's answer to say, with its reason.
      request('worker-1', 'worker', 'w0rkert0ken00000'),
      request('worker-1', 'worker', 'pl4nnert0ken0000'),
      request('worker-1', 'planner', 'w0rkert0ken00000'),
      request('stranger-1', 'worker', 'w0rkert0ken00000')
    ].join('\n')
    const { events, badLines } = parseEventLog(text, team)
    expect(badLines).toBe(0)
    expect(events[0]).toEqual({
      kind: 'agent',
      line: {
        time: '2026-12-11T18:00:00.000Z',
        agent: 'taskmaster-1',
        role: 'taskmaster',
        type: 'request',
        request: 'skip-step',
        step: 'before'
      },
      rejected: null
    })
    expect(events.map((event) => event.kind === 'agent' && event.rejected)).toEqual([
      null,
      null,
      'wrong-token',
      'wrong-role',
      'unknown-agent'
    ])
  })

  // #209: an answer names the agent it is for and holds its text, as it was written.
  it('reads an answer with the agent it is for and its text, unchanged', () => {
    const text = 'Use `formatDate` from "src/shared/dates.ts".\nIt is \'ISO\'.\n'
    const { events, badLines } = parseEventLog(
      line({
        agent: 'taskmaster-1',
        role: 'taskmaster',
        type: 'request',
        request: 'answer',
        to: 'worker-1',
        text,
        token: 't4skm4stert0ken0'
      }),
      team
    )
    expect(badLines).toBe(0)
    expect(events[0]).toMatchObject({
      kind: 'agent',
      line: { type: 'request', request: 'answer', to: 'worker-1', text },
      rejected: null
    })
  })

  // #432: a choice holds the model, the effort or both it chose for the agent at its step.
  it('reads a choice with its step, model and effort, and counts an effort that is no level as a bad line', () => {
    const choice = (effort: string) =>
      line({
        agent: 'taskmaster-1',
        role: 'taskmaster',
        type: 'request',
        request: 'choose',
        step: 'build',
        model: 'sonnet',
        effort,
        token: 't4skm4stert0ken0'
      })
    const { events, badLines } = parseEventLog([choice('high'), choice('huge')].join('\n'), team)
    expect(events).toMatchObject([
      {
        kind: 'agent',
        line: {
          type: 'request',
          request: 'choose',
          step: 'build',
          model: 'sonnet',
          effort: 'high'
        },
        rejected: null
      }
    ])
    expect(badLines).toBe(1)
  })

  // #222: a pick holds the name of the role it picked for its step.
  it('reads a pick with its step and the name of the role', () => {
    const { events, badLines } = parseEventLog(
      line({
        agent: 'taskmaster-1',
        role: 'taskmaster',
        type: 'request',
        request: 'pick',
        step: 'build',
        name: 'game-dev',
        token: 't4skm4stert0ken0'
      }),
      team
    )
    expect(events).toMatchObject([
      {
        kind: 'agent',
        line: { type: 'request', request: 'pick', step: 'build', name: 'game-dev' },
        rejected: null
      }
    ])
    expect(badLines).toBe(0)
  })

  it("reads the app's two answers, and counts a request for something else as a bad line", () => {
    const text = [
      line({ by: 'app', type: 'request-done', request: 'taskmaster-1 request t', text: 'x' }),
      line({ by: 'app', type: 'request-refused', request: 'taskmaster-1 request t', reason: 'y' }),
      line({
        agent: 'taskmaster-1',
        role: 'taskmaster',
        type: 'request',
        request: 'merge',
        step: 'after',
        token: 't4skm4stert0ken0'
      })
    ].join('\n')
    const { events, badLines } = parseEventLog(text, team)
    expect(events.map((event) => event.line.type)).toEqual(['request-done', 'request-refused'])
    expect(badLines).toBe(1)
  })
})

describe('inTimeOrder (#261)', () => {
  const report = (time: string, type: AgentEventType): TeamEvent => ({
    kind: 'agent',
    line: { time, agent: 'worker-1', role: 'worker', type },
    rejected: null
  })
  const app = (time: string, type: AppEventType): TeamEvent => ({
    kind: 'app',
    line: { time, by: 'app', type }
  })

  it('puts lines that are out of order in the log by the time each was made', () => {
    const events = [
      report('2026-12-11T18:02:00.000Z', 'waiting'),
      report('2026-12-11T18:00:00.000Z', 'pr-opened'),
      app('2026-12-11T18:01:00.000Z', 'handoff-delivered')
    ]
    expect(inTimeOrder(events).map((event) => event.line.type)).toEqual([
      'pr-opened',
      'handoff-delivered',
      'waiting'
    ])
  })

  it('keeps lines with the same time in their order in the log', () => {
    const same = '2026-12-11T18:01:00.000Z'
    const events = [
      report('2026-12-11T18:02:00.000Z', 'waiting'),
      report(same, 'pr-opened'),
      app(same, 'handoff-delivered'),
      report(same, 'checks'),
      report('2026-12-11T18:00:00.000Z', 'implementing')
    ]
    expect(inTimeOrder(events).map((event) => event.line.type)).toEqual([
      'implementing',
      'pr-opened',
      'handoff-delivered',
      'checks',
      'waiting'
    ])
  })

  it('returns a copy and leaves the events it was given as they were', () => {
    const events = [
      report('2026-12-11T18:01:00.000Z', 'waiting'),
      report('2026-12-11T18:00:00.000Z', 'implementing')
    ]
    const before = [...events]
    expect(inTimeOrder(events)).not.toBe(events)
    expect(events).toEqual(before)
  })
})

describe('appendAppEvent', () => {
  let dir: { path: string; cleanup(): void }
  beforeEach(() => {
    dir = tempFolder('hecaton-events-')
  })
  afterEach(() => dir.cleanup())

  it('appends the app event as one line, creating the file with mode 0600', async () => {
    const path = join(dir.path, 'events', 'app', 'pair-1.jsonl')
    const now = () => new Date('2026-12-11T18:00:00.000Z')
    await appendAppEvent(path, 'started', { agent: 'worker-1' }, now)
    await appendAppEvent(path, 'stopped', {}, now)
    expect(readFileSync(path, 'utf8')).toBe(
      '{"agent":"worker-1","time":"2026-12-11T18:00:00.000Z","by":"app","type":"started"}\n' +
        '{"time":"2026-12-11T18:00:00.000Z","by":"app","type":"stopped"}\n'
    )
    expectMode(path, 0o600)
  })
})

describe('followEventLog', () => {
  let dir: { path: string; cleanup(): void }
  beforeEach(() => {
    dir = tempFolder('hecaton-follow-')
  })
  afterEach(() => dir.cleanup())

  it('emits what is there, then each line as it is appended, waiting for whole lines', async () => {
    const path = join(dir.path, 'team.jsonl')
    writeFileSync(path, `${line({ by: 'app', type: 'started' })}\n`)
    const seen: string[] = []
    const stop = followEventLog(path, {
      agents,
      pollMs: 50,
      onEvents: (events) => seen.push(...events.map((event) => event.line.type))
    })
    await vi.waitFor(() => expect(seen).toEqual(['started']))

    const next = line({
      agent: 'worker-1',
      role: 'worker',
      type: 'implementing',
      token: 'w0rkert0ken00000'
    })
    appendFileSync(path, next.slice(0, 20))
    await new Promise((done) => setTimeout(done, 200))
    expect(seen).toEqual(['started'])
    appendFileSync(path, `${next.slice(20)}\n${line({ by: 'app', type: 'merged' })}\n`)
    await vi.waitFor(() => expect(seen).toEqual(['started', 'implementing', 'merged']))
    stop()
  })

  it('reads a line whose write stopped inside a multi-byte character', async () => {
    const path = join(dir.path, 'utf8.jsonl')
    writeFileSync(path, '')
    const questions: (string | undefined)[] = []
    const stop = followEventLog(path, {
      agents,
      pollMs: 50,
      onEvents: (events) =>
        questions.push(
          ...events.map((event) => (event.kind === 'agent' ? event.line.question : undefined))
        )
    })
    const bytes = Buffer.from(
      `${line({ agent: 'worker-1', role: 'worker', type: 'needs-you', question: 'Skal rækkerne med på side ø?', token: 'w0rkert0ken00000' })}\n`
    )
    // Cut between the two bytes of "ø".
    const cut = bytes.indexOf(Buffer.from('ø')) + 1
    appendFileSync(path, bytes.subarray(0, cut))
    await new Promise((done) => setTimeout(done, 200))
    appendFileSync(path, bytes.subarray(cut))
    await vi.waitFor(() => expect(questions).toEqual(['Skal rækkerne med på side ø?']))
    stop()
  })

  it('remembers who reported the pull request from one read to the next (#215)', async () => {
    const path = join(dir.path, 'sign-off.jsonl')
    const worker = { agent: 'worker-1', role: 'worker', token: 'w0rkert0ken00000' }
    writeFileSync(path, `${line({ ...worker, type: 'pr-opened', pr: 12, sha: 'abc1234' })}\n`)
    const seen: [string, string | null][] = []
    const stop = followEventLog(path, {
      agents,
      pollMs: 50,
      onEvents: (events) =>
        seen.push(
          ...events.map((event): [string, string | null] => [
            event.line.type,
            event.kind === 'agent' ? event.rejected : null
          ])
        )
    })
    await vi.waitFor(() => expect(seen).toEqual([['pr-opened', null]]))
    appendFileSync(path, `${line({ ...worker, type: 'signed-off', pr: 12 })}\n`)
    await vi.waitFor(() =>
      expect(seen).toEqual([
        ['pr-opened', null],
        ['signed-off', null]
      ])
    )
    stop()
  })

  it('waits for a log that does not exist yet, and reports bad lines', async () => {
    const path = join(dir.path, 'later.jsonl')
    const seen: string[] = []
    const onBadLines = vi.fn()
    const stop = followEventLog(path, {
      agents: () => agents,
      pollMs: 50,
      onEvents: (events) => seen.push(...events.map((event) => event.line.type)),
      onBadLines
    })
    writeFileSync(path, `garbage\n${line({ by: 'app', type: 'cleaned' })}\n`)
    await vi.waitFor(() => expect(seen).toEqual(['cleaned']))
    expect(onBadLines).toHaveBeenCalledWith(1)
    stop()
  })
})

describe('newToken', () => {
  it('makes a different 32-character hex token each time', () => {
    const tokens = new Set(Array.from({ length: 50 }, newToken))
    expect(tokens.size).toBe(50)
    for (const token of tokens) expect(token).toMatch(/^[0-9a-f]{32}$/)
  })
})
