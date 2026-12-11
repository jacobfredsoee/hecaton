// Follows the event log of every running pair, so the window can show where
// each stands (design section 12).

import { followEventLog, type TeamAgents, type TeamEvent } from '../events/log'
import type { AppPaths } from '../platform/paths'
import { isActive, type PairRecord } from './record'

export interface PairEventFollowerOptions {
  paths: AppPaths
  /** Whether a role is one whose approval counts. Only those may report a verdict. */
  approvalCounts(role: string): boolean
  onChange(projectId: string): void
  pollMs?: number
}

export class PairEventFollower {
  private readonly follows = new Map<string, { stop(): void; events: TeamEvent[] }>()

  constructor(private readonly options: PairEventFollowerOptions) {}

  /** Follows every running pair of the project, and lets go of the others. */
  sync(projectId: string, pairs: PairRecord[]): void {
    const active = pairs.filter(isActive)
    const wanted = new Set(active.map((pair) => key(projectId, pair.id)))
    for (const [id, follow] of this.follows) {
      if (id.startsWith(`${projectId}/`) && !wanted.has(id)) {
        follow.stop()
        this.follows.delete(id)
      }
    }
    for (const pair of active) {
      const id = key(projectId, pair.id)
      if (this.follows.has(id)) continue
      const agents: TeamAgents = Object.fromEntries(
        pair.agents.map((agent) => [
          agent.id,
          {
            role: agent.role,
            token: agent.token,
            approvalCounts: this.options.approvalCounts(agent.role)
          }
        ])
      )
      const follow = { stop: () => {}, events: [] as TeamEvent[] }
      this.follows.set(id, follow)
      follow.stop = followEventLog(this.options.paths.eventLog(projectId, pair.id), {
        agents,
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
