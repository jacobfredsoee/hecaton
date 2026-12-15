// Parts of an issue that the list and the issue view (#85) both show, so a
// start works the same from either.

import { useState, type JSX } from 'react'
import type { IssueGroupName, IssueRow } from '../../../shared/issues'
import { placeInLine, startsAfter, waitsForText } from '../../../shared/pairs'

export const GROUP_TITLES: Record<IssueGroupName, string> = {
  running: 'Running',
  queued: 'Queued',
  ready: 'Ready',
  blocked: 'Blocked',
  hasOpenPr: 'Has open PR'
}

/**
 * How to start: a plain Start, "Start anyway" on a blocked issue, or "Start
 * when unblocked", which queues it to wait for its open blockers (#117).
 */
export type StartHow = 'start' | 'anyway' | 'when-unblocked'

/** Starting a pair on an issue, with "Start anyway" asking first. */
export interface IssueStart {
  starting: boolean
  confirming: boolean
  /** Why the last start was refused. */
  refusal: string | null
  /**
   * The last start queued it: its place in line, as every place was taken
   * (#100), or the open blockers it waits for (#117).
   */
  queued: { place: number } | { waitsFor: string[] } | null
  start(how: StartHow): void
  setConfirming(confirming: boolean): void
}

export function useIssueStart(projectId: string, issueKey: string): IssueStart {
  const [confirming, setConfirming] = useState(false)
  const [starting, setStarting] = useState(false)
  const [refusal, setRefusal] = useState<string | null>(null)
  const [queued, setQueued] = useState<IssueStart['queued']>(null)
  const start = (how: StartHow): void => {
    setConfirming(false)
    setStarting(true)
    void window.hecaton
      .request('pairs.start', {
        projectId,
        issueKey,
        force: how === 'anyway',
        whenUnblocked: how === 'when-unblocked'
      })
      .then((result) => {
        setStarting(false)
        setRefusal(null)
        setQueued(null)
        if (!result.ok) setRefusal(result.error.message)
        else if (result.value.started) return
        else if (!result.value.queued) setRefusal(result.value.reason)
        else if (result.value.place === null) setQueued({ waitsFor: result.value.waitsFor })
        else setQueued({ place: result.value.place })
      })
  }
  return { starting, confirming, refusal, queued, start, setConfirming }
}

/**
 * "Start" on a ready issue; "Start anyway" and "Start when unblocked" (#117)
 * on a blocked one; whether a pair runs it; and while it is queued, its place
 * in line (#100) or the blockers it waits for (#117). `whyId` names the text
 * that says why "Start when unblocked" cannot be used, from
 * `WhenUnblockedNote`.
 */
export function StartAction({
  group,
  row,
  start,
  whyId
}: {
  group: IssueGroupName
  row: IssueRow
  start: IssueStart
  whyId?: string
}): JSX.Element | null {
  if (group === 'ready') {
    return (
      <button
        type="button"
        className="issue-start"
        disabled={start.starting}
        onClick={() => start.start('start')}
      >
        {start.starting ? 'Starting' : 'Start'}
      </button>
    )
  }
  if (group === 'blocked') {
    const when = row.startWhenUnblocked
    const why = when && !when.allowed ? when.reason : null
    return (
      <>
        <button
          type="button"
          className="issue-start"
          disabled={start.starting}
          onClick={() => start.setConfirming(true)}
        >
          Start anyway
        </button>
        <button
          type="button"
          className="issue-start"
          disabled={start.starting || when?.allowed !== true}
          title={why ?? undefined}
          aria-describedby={why !== null ? whyId : undefined}
          onClick={() => start.start('when-unblocked')}
        >
          Start when unblocked
        </button>
      </>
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
        {row.pair?.place
          ? placeInLine(row.pair.place)
          : row.pair?.waitsFor
            ? waitsForText(row.key, row.pair.waitsFor)
            : 'Queued'}
      </span>
    )
  }
  return null
}

/**
 * Why "Start when unblocked" cannot be used on a blocked issue (#117): the
 * open blockers no pair works on, so you see what to start or queue first.
 */
export function WhenUnblockedNote({ row, id }: { row: IssueRow; id?: string }): JSX.Element | null {
  const when = row.startWhenUnblocked
  if (!when || when.allowed) return null
  return (
    <p className="issue-note" id={id}>
      Start when unblocked: {when.reason}
    </p>
  )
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
      <button type="button" onClick={() => start.start('anyway')}>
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
 * that queued the issue says so, with its place in line (#100), or with the
 * blockers it waits for (#117).
 */
export function StartError({
  row,
  start
}: {
  row: IssueRow
  start: IssueStart
}): JSX.Element | null {
  const failed = row.pair?.status === 'failed' ? row.pair.error : null
  if (start.queued !== null && row.pair?.status === 'queued') {
    return (
      <p className="issue-note" role="status">
        {'waitsFor' in start.queued
          ? startsAfter(row.key, start.queued.waitsFor)
          : `Queued, ${placeInLine(start.queued.place)}. It starts when a place is free.`}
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
