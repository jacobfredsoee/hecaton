// Follows the event log of every running pair, so the window can show where
// each stands (design section 12).

import { followEventLog, type TeamAgents, type TeamEvent } from '../events/log'
import type { AppPaths } from '../platform/paths'
import type { Step } from '../roles/format'
import { isActive, type PairRecord } from './record'

export interface PairEventFollowerOptions {
  paths: AppPaths
  /** A role's step (#198). Only a role at review may report a verdict. */
  step(role: string): Step | null
  onChange(projectId: string): void
  pollMs?: number
}

export class PairEventFollower {
  private readonly follows = new Map<
    string,
    { stop(): void; events: TeamEvent[]; pair: PairRecord }
  >()

  constructor(private readonly options: PairEventFollowerOptions) {}

  /** Follows every running pair of the project, and lets go of the others. */
  sync(projectId: string, pairs: PairRecord[]): void {
    // A merged pair stays in view until it is cleaned up, with its history.
    const active = pairs.filter((pair) => isActive(pair) || pair.status === 'merged')
    const wanted = new Set(active.map((pair) => key(projectId, pair.id)))
    for (const [id, follow] of this.follows) {
      if (id.startsWith(`${projectId}/`) && !wanted.has(id)) {
        follow.stop()
        this.follows.delete(id)
      }
    }
    for (const pair of active) {
      const id = key(projectId, pair.id)
      const followed = this.follows.get(id)
      if (followed) {
        // Reports are checked against the team as the record now has it, so
        // agents added while the pair runs are known too.
        followed.pair = pair
        continue
      }
      const follow = { stop: () => {}, events: [] as TeamEvent[], pair }
      this.follows.set(id, follow)
      follow.stop = followEventLog(this.options.paths.eventLog(projectId, pair.id), {
        agents: (): TeamAgents =>
          Object.fromEntries(
            follow.pair.agents.map((agent) => [
              agent.id,
              {
                role: agent.role,
                token: agent.token,
                // A librarian started for a question is at no step (#220).
                step: agent.question === undefined ? this.options.step(agent.role) : null
              }
            ])
          ),
        pollMs: this.options.pollMs,
        onEvents: (events) => {
          follow.events.push(...events)
          this.options.onChange(projectId)
        }
      })
    }
  }

  /** The events read so far for a pair. Empty for a pair not followed. */
  events(projectId: string, pairId: string): TeamEvent[] {
    return this.follows.get(key(projectId, pairId))?.events ?? []
  }

  stopAll(): void {
    for (const follow of this.follows.values()) follow.stop()
    this.follows.clear()
  }
}

function key(projectId: string, pairId: string): string {
  return `${projectId}/${pairId}`
}
