// The reconciler's decisions: docs/wiki/queue.md and step 1 of
// docs/wiki/reconciler.md. Pure: it takes what is known and returns actions;
// the executor in service.ts carries them out. This covers step 1, starting a pair, or queueing it when every place is taken
// (#100); queueing a blocked issue to wait for its blockers, with "Start when
// unblocked" (#117); starting queued pairs as places free up; and stopping or
// removing one. And Clarify (#206): a team of one planner on an issue, with
// no checkout, which takes no place, is never queued and works on no issue
// for a pair that waits for it.

import { issueRef, parseIssueKey, STILL_OPEN_AFTER_MERGE_MS } from '../../shared/issues'
import { joinAnd, type PairStatus } from '../../shared/pairs'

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
  /**
   * While it waits for its blockers (#117): its open blockers, as issue keys.
   * Null or left out for a pair that does not wait.
   */
  waitsFor?: string[] | null
  /** When it stopped, failed or merged; null or left out until then. */
  endedAt?: number | null
  /**
   * A team of one planner on its issue, from Clarify (#206). It takes no
   * place under the cap and works on no issue for #117. Left out: false.
   */
  clarify?: boolean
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
  /**
   * When the issue list was last read in full: every issue state in it was
   * read after this. Null or left out when that is not known. A blocker whose
   * pair merged may still close with the merge until the list is read a
   * while after it (#117, `MERGED_ISSUE_CLOSES_WITHIN_MS`).
   */
  listedAt?: number | null
  /**
   * Start requests in the order they came. `force` is "Start anyway", and
   * `whenUnblocked` is "Start when unblocked" (#117). `clarify` is Clarify
   * (#206): a team of one planner on the issue.
   */
  starts: {
    requestId: string
    issueKey: string
    force: boolean
    whenUnblocked?: boolean
    clarify?: boolean
  }[]
  stops: { requestId: string; pairId: string }[]
  /** Remove requests for queued pairs. */
  removes: { requestId: string; pairId: string }[]
}

export type Action =
  | { type: 'start-pair'; requestId: string; issueKey: string }
  /** Clarify (#206): a team of one planner on the issue, with no checkout. */
  | { type: 'start-clarify'; requestId: string; issueKey: string }
  /** Every place is taken: the issue waits its turn, at `place` in line (1 is next). */
  | { type: 'queue-pair'; requestId: string; issueKey: string; force: boolean; place: number }
  /** "Start when unblocked" (#117): the issue waits for its open blockers, with no place in line. */
  | { type: 'wait-pair'; requestId: string; issueKey: string; waitsFor: string[] }
  | { type: 'refuse-start'; requestId: string; issueKey: string; reason: string }
  | { type: 'stop-pair'; requestId: string; pairId: string }
  | { type: 'refuse-stop'; requestId: string; pairId: string; reason: string }
  | { type: 'remove-pair'; requestId: string; pairId: string }
  | { type: 'refuse-remove'; requestId: string; pairId: string; reason: string }
  /** A queued pair's turn: start it. */
  | { type: 'start-queued'; pairId: string; issueKey: string }
  /** A queued pair whose issue can no longer start leaves the queue, with why. */
  | { type: 'leave-queue'; pairId: string; issueKey: string; reason: string }
  /** A waiting pair's open blockers changed, and a pair still works on each of them (#117). */
  | { type: 'keep-waiting'; pairId: string; issueKey: string; waitsFor: string[] }
  /** A waiting pair's blockers are all closed: it joins the line, by when it was first queued (#117). */
  | { type: 'move-on'; pairId: string; issueKey: string }

/** What becomes of a queued pair whose turn it is. */
export type QueueTurn = Extract<Action, { type: 'start-queued' | 'leave-queue' }>

const ACTIVE: readonly PairStatus[] = ['starting', 'running']
/**
 * The pairs that take a place under the cap. A merged pair keeps its place
 * until it is cleaned up, moments later, so the next one never takes a
 * checkout that is still being released.
 */
const HOLDS_A_PLACE: readonly PairStatus[] = [...ACTIVE, 'merged']
/** A pair with one of these works on its issue, so an issue it blocks can wait for it (#117). */
const WORKS_ON: readonly PairStatus[] = [...ACTIVE, 'queued']

/**
 * Whether a pair takes a place under "Teams at once". A team that clarifies
 * its issue (#206) takes none: it has no checkout.
 */
function holdsAPlace(pair: Pick<PairFacts, 'status' | 'clarify'>): boolean {
  return HOLDS_A_PLACE.includes(pair.status) && pair.clarify !== true
}
/**
 * How long after a merge its issue may take to close (#117). GitHub closes the
 * issue that "Closes #N" names a little after the merge, not at once, so a list
 * read just after the merge can still show it open. The same five minutes after
 * which its row is flagged as still open (docs/wiki/merging.md): a pair waiting
 * for it leaves at that moment, if it is still open.
 */
export const MERGED_ISSUE_CLOSES_WITHIN_MS = STILL_OPEN_AFTER_MERGE_MS

export function decide(state: ReconcileState): Action[] {
  const actions: Action[] = []
  const stopping = new Set<string>()

  for (const { requestId, pairId } of state.stops) {
    const pair = state.pairs.find((candidate) => candidate.id === pairId)
    if (!pair || !ACTIVE.includes(pair.status)) {
      actions.push({ type: 'refuse-stop', requestId, pairId, reason: 'This team is not running.' })
    } else {
      stopping.add(pairId)
      actions.push({ type: 'stop-pair', requestId, pairId })
    }
  }

  const removing = new Set<string>()
  for (const { requestId, pairId } of state.removes) {
    const pair = state.pairs.find((candidate) => candidate.id === pairId)
    if (!pair || !removable(pair) || removing.has(pairId)) {
      actions.push({ type: 'refuse-remove', requestId, pairId, reason: 'This team is not queued.' })
    } else {
      removing.add(pairId)
      actions.push({ type: 'remove-pair', requestId, pairId })
    }
  }

  const pairs = state.pairs.filter((pair) => !removing.has(pair.id))
  const active = pairs.filter((pair) => ACTIVE.includes(pair.status) && !stopping.has(pair.id))
  let running = pairs.filter((pair) => holdsAPlace(pair) && !stopping.has(pair.id)).length
  const busy = new Set(active.map((pair) => pair.issueKey))
  const listedAt = state.listedAt ?? null
  // What works on each issue once this run's stops and removes are done.
  const worked = workedOn(
    pairs.filter((pair) => !stopping.has(pair.id)),
    listedAt
  )

  let line = queueOrder(pairs)
  let waiting = pairs.filter(isWaiting)
  if (state.issuesKnown) {
    // Those waiting for their blockers first (#117). One whose blockers all
    // closed joins the line by when it was first queued. A chain leaves link
    // by link: a pair waiting for one that leaves now leaves in the next pass,
    // which the executor runs at once.
    const movedOn: PairFacts[] = []
    const leaving = new Set<string>()
    const stillWaiting: PairFacts[] = []
    for (const pair of waiting) {
      const fate = waitingFate(pair, state.issues.get(pair.issueKey), worked)
      if (fate.fate === 'move-on') {
        actions.push({ type: 'move-on', pairId: pair.id, issueKey: pair.issueKey })
        movedOn.push({ ...pair, waitsFor: null })
      } else if (fate.fate === 'leave') {
        leaving.add(pair.issueKey)
        actions.push({
          type: 'leave-queue',
          pairId: pair.id,
          issueKey: pair.issueKey,
          reason: fate.reason
        })
      } else {
        stillWaiting.push(pair)
        if (!sameKeys(fate.waitsFor, pair.waitsFor ?? [])) {
          actions.push({
            type: 'keep-waiting',
            pairId: pair.id,
            issueKey: pair.issueKey,
            waitsFor: fate.waitsFor
          })
        }
      }
    }
    waiting = stillWaiting

    // The line, by when each was first queued: a place freed in this run goes
    // to it before a new start. A pair that moved on just now takes its place
    // by when it was first queued, so it can go ahead of those in line.
    line = queueOrder([...line, ...movedOn])
    const turns = nextFromQueue({ free: state.cap - running, queue: line, issues: state.issues })
    actions.push(...turns)
    for (const turn of turns) {
      if (turn.type !== 'start-queued') {
        leaving.add(turn.issueKey)
        continue
      }
      running++
      busy.add(turn.issueKey)
    }
    const moved = new Set(turns.map((turn) => turn.pairId))
    line = line.filter((pair) => !moved.has(pair.id))
    for (const key of leaving) worked.delete(key)
  }
  const queued = new Set(line.map((pair) => pair.issueKey))
  const waitingFor = new Set(waiting.map((pair) => pair.issueKey))

  for (const { requestId, issueKey, force, whenUnblocked, clarify } of state.starts) {
    const refuse = (reason: string): void => {
      actions.push({ type: 'refuse-start', requestId, issueKey, reason })
    }
    const issue = state.issues.get(issueKey)
    if (!issue) {
      refuse(`${issueKey} is not in the issue list. Refresh it and try again.`)
      continue
    }
    if (busy.has(issueKey)) {
      refuse(`A team is already working on ${issueKey}.`)
      continue
    }
    if (queued.has(issueKey) || waitingFor.has(issueKey)) {
      const ref = `#${parseIssueKey(issueKey)?.number ?? issueKey}`
      refuse(
        clarify ? `${ref} is queued. Remove it from the queue first.` : `${ref} is already queued.`
      )
      continue
    }
    if (clarify) {
      // A team of one planner with no checkout (#206): it takes no place, is
      // never queued, and starts on a blocked issue or one with an open pull
      // request as well. It works on nothing a waiting pair could wait for.
      busy.add(issueKey)
      actions.push({ type: 'start-clarify', requestId, issueKey })
      continue
    }
    // "Start when unblocked" waits for the open blockers instead (#117).
    // "Start anyway" ignores them, and with none open it is a plain start.
    const waitsFor = whenUnblocked && !force ? [...issue.openBlockers] : []
    const refusal =
      startRefusal(issueKey, issue, force || waitsFor.length > 0) ??
      (waitsFor.length > 0 ? whenUnblockedRefusal(issueKey, waitsFor, worked) : null)
    if (refusal) {
      refuse(refusal)
      continue
    }
    worked.add(issueKey)
    if (waitsFor.length > 0) {
      // It takes no place and holds no one up until its blockers close.
      waitingFor.add(issueKey)
      actions.push({ type: 'wait-pair', requestId, issueKey, waitsFor })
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
 * The issues a pair works on (#117): one starting, running, queued, or waiting
 * for its own blockers, so a chain can be queued link by link. A pair that
 * merged, or is done after its merge, counts until the issue list has been
 * read in full `MERGED_ISSUE_CLOSES_WITHIN_MS` after the merge, since GitHub
 * closes its issue a little after it. An issue still open in a list read
 * after that has no pair working on it: it was merged without "Closes #N".
 * A team that clarifies its issue (#206) never counts: it closes nothing.
 */
export function workedOn(
  pairs: readonly Pick<PairFacts, 'issueKey' | 'status' | 'endedAt' | 'clarify'>[],
  listedAt: number | null
): Set<string> {
  const worked = new Set<string>()
  for (const pair of pairs) {
    if (pair.clarify === true) continue
    const endedAt = pair.endedAt ?? null
    const mayStillClose =
      (pair.status === 'merged' || pair.status === 'done') &&
      (endedAt === null || listedAt === null || listedAt < endedAt + MERGED_ISSUE_CLOSES_WITHIN_MS)
    if (WORKS_ON.includes(pair.status) || mayStillClose) worked.add(pair.issueKey)
  }
  return worked
}

/**
 * Why "Start when unblocked" cannot queue an issue to wait for its open
 * blockers, or null (#117): a pair must work on each of them, as `workedOn`
 * says. It names every open blocker that has none, so you see what to start
 * or queue first.
 */
export function whenUnblockedRefusal(
  issueKey: string,
  openBlockers: readonly string[],
  worked: ReadonlySet<string>
): string | null {
  const missing = openBlockers.filter((key) => key === issueKey || !worked.has(key))
  if (missing.length === 0) return null
  const refs = missing.map((key) => issueRef(key, issueKey))
  return `${joinAnd(refs)} ${missing.length === 1 ? 'is' : 'are'} not running or queued.`
}

/** What becomes of a pair waiting for its blockers (#117). */
export type WaitingFate =
  { fate: 'wait'; waitsFor: string[] } | { fate: 'move-on' } | { fate: 'leave'; reason: string }

/**
 * Whether a pair waiting for its blockers keeps waiting, moves on, or leaves
 * the queue (#117). Once none of its blockers is open, it moves on to the
 * line. It keeps waiting while a pair works on each open blocker, also one
 * that opened while it waited. Once an open blocker has none, it leaves,
 * naming that blocker. One whose own issue left the list leaves as a queued
 * pair would.
 */
export function waitingFate(
  pair: Pick<PairFacts, 'issueKey'>,
  issue: IssueFacts | undefined,
  worked: ReadonlySet<string>
): WaitingFate {
  if (!issue) return { fate: 'leave', reason: `${pair.issueKey} is no longer in the issue list.` }
  if (issue.openBlockers.length === 0) return { fate: 'move-on' }
  const alone = issue.openBlockers.filter((key) => key === pair.issueKey || !worked.has(key))
  if (alone.length > 0) {
    const refs = alone.map((key) => issueRef(key, pair.issueKey))
    const one = alone.length === 1
    return {
      fate: 'leave',
      reason: `${joinAnd(refs)} ${one ? 'is' : 'are'} still open, but no team works on ${one ? 'it' : 'them'}.`
    }
  }
  return { fate: 'wait', waitsFor: [...issue.openBlockers] }
}

/** A queued pair that waits for its blockers (#117), with no place in line. */
export function isWaiting(pair: Pick<PairFacts, 'status' | 'waitsFor'>): boolean {
  return pair.status === 'queued' && (pair.waitsFor ?? null) !== null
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
 * pairs queued in the same moment by the order they came in. A pair waiting
 * for its blockers is not in line (#117): it joins it, by when it was first
 * queued, once they are closed.
 */
export function queueOrder<T extends Pick<PairFacts, 'id' | 'status' | 'queuedAt' | 'waitsFor'>>(
  pairs: readonly T[]
): T[] {
  return pairs.filter((pair) => pair.status === 'queued' && !isWaiting(pair)).sort(byQueued)
}

/** Each queued pair's place in line by its id, 1 being next. Waiting pairs have none (#117). */
export function queuePlaces(
  pairs: readonly Pick<PairFacts, 'id' | 'status' | 'queuedAt' | 'waitsFor'>[]
): Map<string, number> {
  return new Map(queueOrder(pairs).map((pair, index) => [pair.id, index + 1]))
}

/**
 * The pairs listed under Queued, in order: those in line, the next one first;
 * then those waiting for their blockers, by when each was queued (#117); then
 * those that left the queue without starting, by when each left.
 */
export function queueListing<
  T extends Pick<PairFacts, 'id' | 'status' | 'queuedAt' | 'waitsFor' | 'endedAt'>
>(pairs: readonly T[]): T[] {
  const left = pairs
    .filter((pair) => pair.status !== 'queued' && removable(pair))
    .sort((a, b) => (a.endedAt ?? 0) - (b.endedAt ?? 0) || idNumber(a.id) - idNumber(b.id))
  return [...queueOrder(pairs), ...pairs.filter(isWaiting).sort(byQueued), ...left]
}

function byQueued(
  a: Pick<PairFacts, 'id' | 'queuedAt'>,
  b: Pick<PairFacts, 'id' | 'queuedAt'>
): number {
  return (a.queuedAt ?? 0) - (b.queuedAt ?? 0) || idNumber(a.id) - idNumber(b.id)
}

function sameKeys(a: readonly string[], b: readonly string[]): boolean {
  return a.length === b.length && a.every((key, index) => key === b[index])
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
