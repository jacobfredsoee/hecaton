// The reconciler's decisions: design section 11. Pure: it takes what is known
// and returns actions; the executor in service.ts carries them out. This
// covers step 1, starting a pair, or queueing it when every place is taken
// (#100); starting queued pairs as places free up; and stopping or removing
// one.

import { parseIssueKey } from '../../shared/issues'
import type { PairStatus } from '../../shared/pairs'

export interface IssueFacts {
  /** The issue's open blockers, as issue keys. */
  openBlockers: string[]
  hasOpenPullRequest: boolean
}

export interface PairFacts {
  id: string
  issueKey: string
  status: PairStatus
  /** When it was queued, for a pair that waited its turn; null or left out for one that never did. */
  queuedAt?: number | null
  /** It was queued with "Start anyway", so an open blocker does not keep it from starting. */
  startAnyway?: boolean
}

export interface ReconcileState {
  /** The project's pairsAtOnce. The cap counts teams. */
  cap: number
  pairs: PairFacts[]
  /** What the issue list knows about each issue, by key. Missing means not in the list. */
  issues: ReadonlyMap<string, IssueFacts>
  /**
   * Whether the issue list is loaded and settled. A queued pair is checked
   * against it when its turn comes, so while it is not, the queue waits: a
   * list not loaded yet would send every queued pair away as not in the list.
   */
  issuesKnown: boolean
  /** Start requests in the order they came. `force` is "Start anyway". */
  starts: { requestId: string; issueKey: string; force: boolean }[]
  stops: { requestId: string; pairId: string }[]
  /** Remove requests for queued pairs. */
  removes: { requestId: string; pairId: string }[]
}

export type Action =
  | { type: 'start-pair'; requestId: string; issueKey: string }
  /** Every place is taken: the issue waits its turn, at `place` in line (1 is next). */
  | { type: 'queue-pair'; requestId: string; issueKey: string; force: boolean; place: number }
  | { type: 'refuse-start'; requestId: string; issueKey: string; reason: string }
  | { type: 'stop-pair'; requestId: string; pairId: string }
  | { type: 'refuse-stop'; requestId: string; pairId: string; reason: string }
  | { type: 'remove-pair'; requestId: string; pairId: string }
  | { type: 'refuse-remove'; requestId: string; pairId: string; reason: string }
  /** A queued pair's turn: start it. */
  | { type: 'start-queued'; pairId: string; issueKey: string }
  /** A queued pair whose issue can no longer start leaves the queue, with why. */
  | { type: 'leave-queue'; pairId: string; issueKey: string; reason: string }

/** What becomes of a queued pair whose turn it is. */
export type QueueTurn = Extract<Action, { type: 'start-queued' | 'leave-queue' }>

const ACTIVE: readonly PairStatus[] = ['starting', 'running']
/**
 * The pairs that take a place under the cap. A merged pair keeps its place
 * until it is cleaned up, moments later, so the next one never takes a
 * checkout that is still being released.
 */
const HOLDS_A_PLACE: readonly PairStatus[] = [...ACTIVE, 'merged']

export function decide(state: ReconcileState): Action[] {
  const actions: Action[] = []
  const stopping = new Set<string>()

  for (const { requestId, pairId } of state.stops) {
    const pair = state.pairs.find((candidate) => candidate.id === pairId)
    if (!pair || !ACTIVE.includes(pair.status)) {
      actions.push({ type: 'refuse-stop', requestId, pairId, reason: 'This pair is not running.' })
    } else {
      stopping.add(pairId)
      actions.push({ type: 'stop-pair', requestId, pairId })
    }
  }

  const removing = new Set<string>()
  for (const { requestId, pairId } of state.removes) {
    const pair = state.pairs.find((candidate) => candidate.id === pairId)
    if (!pair || !removable(pair) || removing.has(pairId)) {
      actions.push({ type: 'refuse-remove', requestId, pairId, reason: 'This pair is not queued.' })
    } else {
      removing.add(pairId)
      actions.push({ type: 'remove-pair', requestId, pairId })
    }
  }

  const active = state.pairs.filter(
    (pair) => ACTIVE.includes(pair.status) && !stopping.has(pair.id)
  )
  let running = state.pairs.filter(
    (pair) => HOLDS_A_PLACE.includes(pair.status) && !stopping.has(pair.id)
  ).length
  const busy = new Set(active.map((pair) => pair.issueKey))

  // Those already in line go first: a place freed in this run is theirs.
  let waiting = queueOrder(state.pairs.filter((pair) => !removing.has(pair.id)))
  if (state.issuesKnown) {
    const turns = nextFromQueue({ free: state.cap - running, queue: waiting, issues: state.issues })
    actions.push(...turns)
    for (const turn of turns) {
      if (turn.type !== 'start-queued') continue
      running++
      busy.add(turn.issueKey)
    }
    const moved = new Set(turns.map((turn) => turn.pairId))
    waiting = waiting.filter((pair) => !moved.has(pair.id))
  }
  const queued = new Set(waiting.map((pair) => pair.issueKey))

  for (const { requestId, issueKey, force } of state.starts) {
    const refuse = (reason: string): void => {
      actions.push({ type: 'refuse-start', requestId, issueKey, reason })
    }
    const issue = state.issues.get(issueKey)
    if (!issue) {
      refuse(`${issueKey} is not in the issue list. Refresh it and try again.`)
      continue
    }
    if (busy.has(issueKey)) {
      refuse(`A pair is already working on ${issueKey}.`)
      continue
    }
    if (queued.has(issueKey)) {
      refuse(`#${parseIssueKey(issueKey)?.number ?? issueKey} is already queued.`)
      continue
    }
    const refusal = startRefusal(issueKey, issue, force)
    if (refusal) {
      refuse(refusal)
    } else if (running < state.cap && queued.size === 0) {
      running++
      busy.add(issueKey)
      actions.push({ type: 'start-pair', requestId, issueKey })
    } else {
      // Every place is taken, or others are in line before it.
      queued.add(issueKey)
      actions.push({ type: 'queue-pair', requestId, issueKey, force, place: queued.size })
    }
  }
  return actions
}

/**
 * Why an issue in the list cannot start, or null: Start checks this when it
 * is pressed, and a queued pair is checked again when its turn comes.
 */
export function startRefusal(issueKey: string, issue: IssueFacts, force: boolean): string | null {
  if (issue.hasOpenPullRequest) return `An open pull request already closes ${issueKey}.`
  if (issue.openBlockers.length > 0 && !force) {
    return `${issueKey} is blocked by ${issue.openBlockers.join(', ')}. Use Start anyway to start it.`
  }
  return null
}

/**
 * Which queued pairs start now: as many as there are free places, oldest
 * first. Each is checked again as Start checks it. One that no longer passes
 * leaves the queue with the reason, and the next in line goes in its place.
 * With no free place nothing starts, so lowering the cap stops nothing.
 */
export function nextFromQueue(input: {
  /** Places free under the cap. Zero or less when the cap is reached or was lowered. */
  free: number
  /** The queued pairs in line, as `queueOrder` gives them. */
  queue: readonly PairFacts[]
  issues: ReadonlyMap<string, IssueFacts>
}): QueueTurn[] {
  const actions: QueueTurn[] = []
  let free = input.free
  for (const pair of input.queue) {
    if (free <= 0) break
    const issue = input.issues.get(pair.issueKey)
    const reason = issue
      ? startRefusal(pair.issueKey, issue, pair.startAnyway ?? false)
      : `${pair.issueKey} is no longer in the issue list.`
    if (reason) {
      actions.push({ type: 'leave-queue', pairId: pair.id, issueKey: pair.issueKey, reason })
    } else {
      free--
      actions.push({ type: 'start-queued', pairId: pair.id, issueKey: pair.issueKey })
    }
  }
  return actions
}

/**
 * The queued pairs in line, the next one first: by when each was queued, and
 * pairs queued in the same moment by the order they came in.
 */
export function queueOrder<T extends Pick<PairFacts, 'id' | 'status' | 'queuedAt'>>(
  pairs: readonly T[]
): T[] {
  return pairs
    .filter((pair) => pair.status === 'queued')
    .sort((a, b) => (a.queuedAt ?? 0) - (b.queuedAt ?? 0) || idNumber(a.id) - idNumber(b.id))
}

/** Each queued pair's place in line by its id, 1 being next. */
export function queuePlaces(
  pairs: readonly Pick<PairFacts, 'id' | 'status' | 'queuedAt'>[]
): Map<string, number> {
  return new Map(queueOrder(pairs).map((pair, index) => [pair.id, index + 1]))
}

/**
 * Whether Remove takes the pair away: a queued pair, or one that left the
 * queue without starting. Nothing of it runs, so it needs no confirmation.
 */
export function removable(pair: Pick<PairFacts, 'status' | 'queuedAt'>): boolean {
  return (
    pair.status === 'queued' ||
    (pair.status === 'failed' && pair.queuedAt !== null && pair.queuedAt !== undefined)
  )
}

/** `pair-12` is 12. Pair ids are numbered in the order they were made. */
function idNumber(id: string): number {
  return Number(/(\d+)$/.exec(id)?.[1] ?? 0)
}
