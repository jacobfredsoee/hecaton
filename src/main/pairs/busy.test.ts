import { describe, expect, it } from 'vitest'
import { agentEvent } from '../../../test/helpers/events'
import type { RejectReason, TeamEvent } from '../events/log'
import { BUSY_HANDOFF_MS, decideBusyHandoff, type BusyHandoffInput } from './busy'
import type { TeamAgentFacts } from './team'

const T0 = Date.UTC(2026, 11, 21, 19, 45, 30)
const MESSAGE =
  'A hand-off to the reviewer has waited 10 minutes. Its session still counts as busy after it said it was waiting, so it may have left a background task running. Look in its terminal.'

const agent = (id: string, role: string): TeamAgentFacts => ({
  id,
  role,
  step: role === 'reviewer' ? 'review' : 'build',
  approvalCounts: role === 'reviewer',
  sessionId: `${id}-session`,
  startedAt: T0 - 60 * 60_000,
  session: { status: 'busy' }
})
const AGENTS = [agent('worker-1', 'worker'), agent('reviewer-1', 'reviewer')]

/** An agent's line at `offset` milliseconds after T0. */
const report = (
  offset: number,
  id: string,
  type: string,
  rejected: RejectReason | null = null
): TeamEvent => agentEvent(new Date(T0 + offset).toISOString(), id, type, {}, rejected)

/** The reviewer said it waits at T0, and a hand-off has waited for it since then. */
const busy = (change: Partial<BusyHandoffInput> = {}) =>
  decideBusyHandoff({
    agents: AGENTS,
    events: [report(-5000, 'reviewer-1', 'verdict'), report(0, 'reviewer-1', 'waiting')],
    waitingSince: new Map([['reviewer-1', T0]]),
    now: T0 + BUSY_HANDOFF_MS,
    ...change
  })

describe('decideBusyHandoff (#517)', () => {
  it('needs you once a hand-off has waited ten minutes on a busy session after a resting report', () => {
    expect(BUSY_HANDOFF_MS).toBe(10 * 60_000)
    expect(busy()).toEqual({ kind: 'session-busy', message: MESSAGE, agent: 'reviewer-1' })
    // Worded from the role of the agent the hand-off waits for.
    expect(
      busy({
        events: [report(0, 'worker-1', 'waiting')],
        waitingSince: new Map([['worker-1', T0]])
      })
    ).toEqual({
      kind: 'session-busy',
      message: MESSAGE.replace('the reviewer', 'the worker'),
      agent: 'worker-1'
    })
  })

  it('does not need you before the ten minutes have passed', () => {
    expect(busy({ now: T0 + BUSY_HANDOFF_MS - 1 })).toBeNull()
    // The ten minutes count from when the hand-off began to wait, not from the report.
    expect(busy({ waitingSince: new Map([['reviewer-1', T0 + 60_000]]) })).toBeNull()
    expect(
      busy({ waitingSince: new Map([['reviewer-1', T0 + 60_000]]), now: T0 + 11 * 60_000 })
    ).not.toBeNull()
  })

  it('a test shortens the wait', () => {
    expect(busy({ now: T0 + 1500, waitMs: 1000 })?.kind).toBe('session-busy')
    expect(busy({ now: T0 + 500, waitMs: 1000 })).toBeNull()
  })

  it('counts every report after which an agent rests', () => {
    for (const type of [
      'waiting',
      'pr-opened',
      'pr-updated',
      'verdict',
      'signed-off',
      'nothing-to-file'
    ]) {
      expect(busy({ events: [report(0, 'reviewer-1', type)] })?.kind, type).toBe('session-busy')
    }
  })

  it('does not need you while the latest report is one of work, or asks or fails', () => {
    for (const type of [
      'implementing',
      'checks',
      'addressing-feedback',
      'reviewing',
      'planning',
      'filing',
      'needs-you',
      'failed'
    ]) {
      expect(
        busy({ events: [report(-1000, 'reviewer-1', 'waiting'), report(0, 'reviewer-1', type)] }),
        type
      ).toBeNull()
    }
    // With no report at all, it never said it rests.
    expect(busy({ events: [] })).toBeNull()
  })

  it('goes away once the agent reports again, for ten minutes from that report', () => {
    const again = report(9 * 60_000, 'reviewer-1', 'waiting')
    const events = [report(0, 'reviewer-1', 'waiting'), again]
    expect(busy({ events })).toBeNull()
    expect(busy({ events, now: T0 + 19 * 60_000 })?.kind).toBe('session-busy')
    // A line the app refused is no report.
    const refused = report(9 * 60_000, 'reviewer-1', 'reviewing', 'wrong-token')
    expect(busy({ events: [report(0, 'reviewer-1', 'waiting'), refused] })?.kind).toBe(
      'session-busy'
    )
    // Nor is another agent's.
    const theirs = report(9 * 60_000, 'worker-1', 'pr-updated')
    expect(busy({ events: [report(0, 'reviewer-1', 'waiting'), theirs] })?.kind).toBe(
      'session-busy'
    )
  })

  it('goes away once the hand-off is delivered: nothing waits any more', () => {
    expect(busy({ waitingSince: new Map() })).toBeNull()
  })
})
