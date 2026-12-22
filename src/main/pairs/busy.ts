// A hand-off that waits on a session that stays busy (#517). Claude Code lists
// a session as busy while a background task it started still runs, after its
// turn has ended, and the app types only into an idle session. So an agent
// that leaves a dev server, an emulator or a watcher running is never handed
// anything, and its team is never stuck. Once such a hand-off has waited long
// enough, after its agent said it rests, the team needs you. Nothing is typed
// for it. Pure: the executor keeps since when each hand-off has waited, and
// passes it in.

import type { PairAttention } from '../../shared/pairs'
import type { TeamEvent } from '../events/log'
import { latestLine } from './lead'
import type { TeamAgentFacts } from './team'

/**
 * How long a hand-off may wait on a busy session before the team needs you.
 * Ten minutes, not five, because an agent can be busy for a while after it
 * said it was waiting for good reasons, such as a line you typed to it.
 */
export const BUSY_HANDOFF_MS = 10 * 60_000

/** Reports after which an agent rests until the app hands it something. */
const RESTING = new Set([
  'waiting',
  'pr-opened',
  'pr-updated',
  'verdict',
  'signed-off',
  'nothing-to-file'
])

export interface BusyHandoffInput {
  agents: readonly TeamAgentFacts[]
  events: readonly TeamEvent[]
  /**
   * Per agent a hand-off waits for: since when, in milliseconds, it has
   * waited with the agent's session listed as busy on every run.
   */
  waitingSince: ReadonlyMap<string, number>
  now: number
  /** BUSY_HANDOFF_MS unless a test shortens it. */
  waitMs?: number
}

/**
 * What needs you about a hand-off that waits on a busy session: it has
 * waited the wait, and so has the latest report its agent gave, which is one
 * after which it rests. Null once the hand-off is delivered, which takes it
 * out of `waitingSince`, or while the agent's latest report is newer than the
 * wait or one of work.
 */
export function decideBusyHandoff(input: BusyHandoffInput): PairAttention | null {
  const wait = input.waitMs ?? BUSY_HANDOFF_MS
  for (const [agentId, since] of input.waitingSince) {
    const agent = input.agents.find((candidate) => candidate.id === agentId)
    const latest = latestLine(input.events, agentId)
    if (!agent || !latest || !RESTING.has(latest.type)) continue
    // Each report of the agent starts the wait again.
    if (input.now - Math.max(since, Date.parse(latest.time) || 0) < wait) continue
    return {
      kind: 'session-busy',
      message: `A hand-off to the ${agent.role} has waited 10 minutes. Its session still counts as busy after it said it was waiting, so it may have left a background task running. Look in its terminal.`,
      agent: agent.id
    }
  }
  return null
}
