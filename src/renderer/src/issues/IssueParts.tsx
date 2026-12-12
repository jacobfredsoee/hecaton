// Parts of an issue that the list and the issue view (#85) both show, so a
// start works the same from either.

import { useState, type JSX } from 'react'
import type { IssueGroupName, IssueRow } from '../../../shared/issues'
import { placeInLine } from '../../../shared/pairs'

export const GROUP_TITLES: Record<IssueGroupName, string> = {
  running: 'Running',
  queued: 'Queued',
  ready: 'Ready',
  blocked: 'Blocked',
  hasOpenPr: 'Has open PR'
}

/** Starting a pair on an issue, with "Start anyway" asking first. */
export interface IssueStart {
  starting: boolean
  confirming: boolean
  /** Why the last start was refused. */
  refusal: string | null
  /** Every place was taken, so the last start queued it (#100): its place in line. */
  queuedPlace: number | null
  start(force: boolean): void
  setConfirming(confirming: boolean): void
}

export function useIssueStart(projectId: string, issueKey: string): IssueStart {
  const [confirming, setConfirming] = useState(false)
  const [starting, setStarting] = useState(false)
  const [refusal, setRefusal] = useState<string | null>(null)
  const [queuedPlace, setQueuedPlace] = useState<number | null>(null)
  const start = (force: boolean): void => {
    setConfirming(false)
    setStarting(true)
    void window.hecaton.request('pairs.start', { projectId, issueKey, force }).then((result) => {
      setStarting(false)
      setRefusal(null)
      setQueuedPlace(null)
      if (!result.ok) setRefusal(result.error.message)
      else if (result.value.started) return
      else if (result.value.queued) setQueuedPlace(result.value.place)
      else setRefusal(result.value.reason)
    })
  }
  return { starting, confirming, refusal, queuedPlace, start, setConfirming }
}

/**
 * "Start" on a ready issue, "Start anyway" on a blocked one, whether a pair
 * runs it, and its place in line while it is queued (#100).
 */
export function StartAction({
  group,
  row,
  start
}: {
  group: IssueGroupName
  row: IssueRow
  start: IssueStart
}): JSX.Element | null {
  if (group === 'ready') {
    return (
      <button
        type="button"
        className="issue-start"
        disabled={start.starting}
        onClick={() => start.start(false)}
      >
        {start.starting ? 'Starting' : 'Start'}
      </button>
    )
  }
  if (group === 'blocked') {
    return (
      <button
        type="button"
        className="issue-start"
        disabled={start.starting}
        onClick={() => start.setConfirming(true)}
      >
        Start anyway
      </button>
    )
  }
  if (group === 'running') {
    return (
      <span className="issue-running">
        {row.pair?.status === 'starting' ? 'Starting' : 'Running'}
      </span>
    )
  }
  if (group === 'queued') {
    return (
      <span className="issue-queued">
        {row.pair?.place ? placeInLine(row.pair.place) : 'Queued'}
      </span>
    )
  }
  return null
}

/** The question "Start anyway" asks first. */
export function StartConfirm({
  row,
  start
}: {
  row: IssueRow
  start: IssueStart
}): JSX.Element | null {
  if (!start.confirming) return null
  const openBlockers = row.blockers
    .filter((blocker) => blocker.state === 'open')
    .map((blocker) => blocker.key)
  return (
    <div className="confirm-inline" role="dialog" aria-label={`Start #${row.number} anyway`}>
      <p>
        Start #{row.number} anyway? It is blocked by {openBlockers.join(', ')}, which{' '}
        {openBlockers.length === 1 ? 'is' : 'are'} still open. It cannot be merged until{' '}
        {openBlockers.length === 1 ? 'it closes' : 'they close'}.
      </p>
      <button type="button" onClick={() => start.start(true)}>
        Start anyway
      </button>
      <button type="button" onClick={() => start.setConfirming(false)}>
        Cancel
      </button>
    </div>
  )
}

/**
 * Why a start was refused, or why the pair on it failed to start. A start
 * that queued the issue says so, with its place in line (#100).
 */
export function StartError({
  row,
  start
}: {
  row: IssueRow
  start: IssueStart
}): JSX.Element | null {
  const failed = row.pair?.status === 'failed' ? row.pair.error : null
  if (start.queuedPlace !== null && row.pair?.status === 'queued') {
    return (
      <p className="issue-note" role="status">
        Queued, {placeInLine(start.queuedPlace)}. It starts when a pair is free.
      </p>
    )
  }
  if (start.refusal) {
    return (
      <p className="issue-error" role="alert">
        {start.refusal}
      </p>
    )
  }
  if (failed) {
    return (
      <p className="issue-error" role="alert">
        Could not start: {failed}
      </p>
    )
  }
  return null
}

/**
 * The issue's "Blocked by" issues, each a link with its state. A closed
 * blocker's "Blocked by #N" is struck through (#104); its state word is not.
 */
export function IssueBlockers({ row }: { row: IssueRow }): JSX.Element | null {
  if (row.blockers.length === 0) return null
  return (
    <ul className="issue-blockers" aria-label={`Blockers of #${row.number}`}>
      {row.blockers.map((blocker) => (
        <li key={blocker.key} data-state={blocker.state}>
          <span className="blocker-ref">
            Blocked by{' '}
            <a href={blocker.url} target="_blank" rel="noreferrer">
              {blocker.key.startsWith(`${row.repo}#`)
                ? `#${blocker.key.split('#')[1]}`
                : blocker.key}
            </a>
          </span>{' '}
          <span className="blocker-state">
            {blocker.unreadable ? 'unreadable, counted as open' : blocker.state}
          </span>
        </li>
      ))}
    </ul>
  )
}
