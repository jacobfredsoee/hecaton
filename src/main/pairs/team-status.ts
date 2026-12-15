// Each team's status file (#210, docs/wiki/status-command.md): what the window
// shows for the team, written to its folder for the status command, which a separate
// program cannot see otherwise: the merge gates live in this process, and the
// session states come from its session list. The pure `teamStatus` and
// `statusWriteDue` decide what is written and when; `TeamStatusWriter` writes.

import type { PairAgentsView } from '../../shared/agents'
import type { PairStatus } from '../../shared/pairs'
import { statusRuns, TEAM_STATUS_VERSION, type TeamStatus } from '../../shared/team-status'
import { writePrivateFile } from '../platform/files'
import type { Step } from '../roles/format'
import { AFTER_STEP_LABEL } from './stuck'

/** How often a running team's file is written when nothing in it changed. */
export const STATUS_REWRITE_MS = 60_000

/** A team as the window shows it, with each agent's step by its id (#194). */
export interface TeamStatusSource {
  view: PairAgentsView
  steps: Readonly<Record<string, Step | null>>
}

/**
 * What the status file of a team says, from what the window shows for it.
 * The writer adds the time it is written.
 */
export function teamStatus({ view, steps }: TeamStatusSource): Omit<TeamStatus, 'writtenAt'> {
  const { description, merge } = view
  const pr = merge?.pullRequest ?? null
  const number = pr?.number ?? description.pullRequest
  // As the strip shows them: a stuck line only while the team runs.
  const stuck = view.status === 'running' ? merge?.stuck : undefined
  return {
    version: TEAM_STATUS_VERSION,
    issue: { key: view.issueKey, title: view.title },
    team: {
      id: view.pairId,
      status: view.status,
      // A done team's log is no longer read, so its own status says where it stands.
      standing: view.status === 'done' ? 'done' : description.label,
      round: description.round
    },
    agents: description.agents.map((agent) => ({
      id: agent.id,
      role: agent.role,
      step: steps[agent.id] ?? null,
      state: agent.label
    })),
    // The open questions, the oldest first, so the lead knows whom to answer (#213).
    questions: description.questions
      .filter((question) => question.open)
      .map(({ agent, text, label }) => ({ agent, text, state: label }))
      .reverse(),
    attention: view.attention?.message ?? null,
    stuck: stuck ? { label: stuck.label, reason: stuck.reason, since: stuck.since } : null,
    pullRequest:
      number === null
        ? null
        : {
            number,
            url: pr?.url ?? `https://github.com/${view.repo}/pull/${number}`,
            checks: pr?.checks ?? null,
            conflicts: pr?.conflicts ?? null
          },
    gates: merge
      ? merge.gates.map(({ name, label, open, reason }) => ({ name, label, open, reason }))
      : null,
    hold: merge?.hold ? { label: AFTER_STEP_LABEL, reason: merge.hold.reason } : null,
    events: description.timeline
  }
}

/** A team's status as it was last written while the team ran, in this run of the app. */
export interface StatusWritten {
  /** What the file said, less the time it was written. */
  content: string
  /** When it was written, in milliseconds. */
  at: number
}

/**
 * Whether a team's status file is written now (#210). While the team runs:
 * when what it says changed, or a minute has passed since it was written.
 * Once it has ended: once more, to say how it ended, if it was written while
 * it ran in this run of the app (`last`). Then the last one stays.
 */
export function statusWriteDue({
  last,
  runs,
  content,
  now
}: {
  last: StatusWritten | null
  runs: boolean
  content: string
  now: number
}): boolean {
  if (!runs) return last !== null
  if (last === null || last.content !== content) return true
  return now - last.at >= STATUS_REWRITE_MS
}

export interface TeamStatusWriterOptions {
  /**
   * The project's teams that have started, each with its status and how to
   * get what the window shows for it, which is only worked out for a team
   * whose file may be due.
   */
  teams(projectId: string): { pairId: string; status: PairStatus; source(): TeamStatusSource }[]
  /** The team's status file. */
  file(projectId: string, pairId: string): string
  /** Writes a file whole, readable by you only. Tests pass their own. */
  write?(path: string, data: string): Promise<void>
  now?(): number
}

/** Writes each team's status file when it is due. */
export class TeamStatusWriter {
  /** By project and team: what was last written while the team ran. An ended team's goes with its last file. */
  private readonly written = new Map<string, StatusWritten>()

  constructor(private readonly options: TeamStatusWriterOptions) {}

  /**
   * Writes the file of each of the project's teams that is due. A file that
   * could not be written is logged and tried again on the next call: this
   * never throws, so a hand-off is typed all the same.
   */
  async write(projectId: string): Promise<void> {
    for (const team of this.options.teams(projectId)) {
      const key = `${projectId} ${team.pairId}`
      const last = this.written.get(key) ?? null
      const runs = statusRuns(team.status)
      // It ended before this run of the app, or its last file is written already.
      if (!runs && last === null) continue
      const now = (this.options.now ?? Date.now)()
      const { version, ...status } = teamStatus(team.source())
      const content = JSON.stringify(status)
      if (!statusWriteDue({ last, runs, content, now })) continue
      const file: TeamStatus = { version, writtenAt: now, ...status }
      try {
        await (this.options.write ?? writePrivateFile)(
          this.options.file(projectId, team.pairId),
          `${JSON.stringify(file, null, 2)}\n`
        )
      } catch (error) {
        console.error(`Writing the status file of ${team.pairId} failed:`, error)
        continue
      }
      if (runs) this.written.set(key, { content, at: now })
      else this.written.delete(key)
    }
  }
}
