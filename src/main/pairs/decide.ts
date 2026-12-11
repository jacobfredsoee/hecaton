// The reconciler's decisions: design section 11. Pure: it takes what is known
// and returns actions; the executor in service.ts carries them out. This issue
// covers step 1, starting a pair, and stopping one.

import type { PairStatus } from '../../shared/pairs'

export interface IssueFacts {
  /** The issue's open blockers, as issue keys. */
  openBlockers: string[]
  hasOpenPullRequest: boolean
}

export interface ReconcileState {
  /** The project's pairsAtOnce. The cap counts teams. */
  cap: number
  pairs: { id: string; issueKey: string; status: PairStatus }[]
  /** What the issue list knows about each issue, by key. Missing means not in the list. */
  issues: ReadonlyMap<string, IssueFacts>
  /** Start requests in the order they came. `force` is "Start anyway". */
  starts: { requestId: string; issueKey: string; force: boolean }[]
  stops: { requestId: string; pairId: string }[]
}

export type Action =
  | { type: 'start-pair'; requestId: string; issueKey: string }
  | { type: 'refuse-start'; requestId: string; issueKey: string; reason: string }
  | { type: 'stop-pair'; requestId: string; pairId: string }
  | { type: 'refuse-stop'; requestId: string; pairId: string; reason: string }

const ACTIVE: readonly PairStatus[] = ['starting', 'running']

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

  const active = state.pairs.filter(
    (pair) => ACTIVE.includes(pair.status) && !stopping.has(pair.id)
  )
  let running = active.length
  const busy = new Set(active.map((pair) => pair.issueKey))

  for (const { requestId, issueKey, force } of state.starts) {
    const refuse = (reason: string): void => {
      actions.push({ type: 'refuse-start', requestId, issueKey, reason })
    }
    const issue = state.issues.get(issueKey)
    if (!issue) {
      refuse(`${issueKey} is not in the issue list. Refresh it and try again.`)
    } else if (busy.has(issueKey)) {
      refuse(`A pair is already working on ${issueKey}.`)
    } else if (issue.hasOpenPullRequest) {
      refuse(`An open pull request already closes ${issueKey}.`)
    } else if (issue.openBlockers.length > 0 && !force) {
      refuse(
        `${issueKey} is blocked by ${issue.openBlockers.join(', ')}. Use Start anyway to start it.`
      )
    } else if (running >= state.cap) {
      refuse(
        `All ${state.cap} ${state.cap === 1 ? 'pair is' : 'pairs are'} busy. Stop one, or raise "Pairs at once" in Settings.`
      )
    } else {
      running++
      busy.add(issueKey)
      actions.push({ type: 'start-pair', requestId, issueKey })
    }
  }
  return actions
}
