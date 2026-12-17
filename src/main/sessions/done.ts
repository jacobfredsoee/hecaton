// What the agents pane lists under Done, and in which order (#150, #170):
// docs/wiki/agents-pane.md. Pure, so it is unit tested without Electron.

import type { DoneEntry } from '../../shared/agents'
import type { SessionInfo } from './runner'

/** A stopped chat, talk or role agent, or a done pair, as Done sorts it. */
export interface DoneCandidate {
  entry: DoneEntry
  /**
   * When it finished: a pair's `endedAt`, or when the app saw a chat's, a
   * talk's or a role agent's session stop. Null when not known.
   */
  finishedAt: number | null
  /** When it started, from the listing or the pair's record: its time when `finishedAt` is not known. */
  startedAt: number | null
  /** Its session name, for ties. */
  name: string
}

/**
 * Done as one list, the newest first (#170): the one that finished last is at
 * the top. Chats, talks, agents from the agent bar and pairs are mixed (#150),
 * each by when it finished, or by when it started when that is not known.
 * Ties go by session name, its numbers as numbers, so the order holds between
 * polls.
 */
export function doneOrder(candidates: readonly DoneCandidate[]): DoneEntry[] {
  const when = (candidate: DoneCandidate): number =>
    candidate.finishedAt ?? candidate.startedAt ?? 0
  return [...candidates]
    .sort((a, b) => when(b) - when(a) || a.name.localeCompare(b.name, undefined, { numeric: true }))
    .map((candidate) => candidate.entry)
}

/**
 * When each of a project's chats, talks and role agents stopped, by session
 * id, after a new listing (#150). Claude Code's listing has no stop time, so
 * the app keeps the time it first saw a session stop: one listed running in
 * the listing before and stopped in this one stops `at`, unless it has a time
 * already. One listed running has none, and neither has one that is no longer
 * listed. With no listing before, as at the app's start, a session listed
 * stopped stopped while the app was closed, and gets no time.
 */
export function stopTimes(
  known: ReadonlyMap<string, number>,
  before: readonly Pick<SessionInfo, 'id' | 'status'>[] | null,
  sessions: readonly Pick<SessionInfo, 'id' | 'status'>[],
  at: number
): Map<string, number> {
  const ranBefore = new Set(
    (before ?? []).filter((session) => session.status !== null).map((session) => session.id)
  )
  const times = new Map<string, number>()
  for (const session of sessions) {
    if (session.status !== null) continue
    const time = known.get(session.id) ?? (ranBefore.has(session.id) ? at : undefined)
    if (time !== undefined) times.set(session.id, time)
  }
  return times
}

/** Whether two sets of stop times are the same. */
export function sameStopTimes(
  a: ReadonlyMap<string, number>,
  b: ReadonlyMap<string, number>
): boolean {
  return a.size === b.size && [...a].every(([id, time]) => b.get(id) === time)
}
