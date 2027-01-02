// Parts of an issue that the list and the issue view (#85) both show, so a
// start, and Clarify (#206), work the same from either.

import { useState, type JSX } from 'react'
import { ConfirmInline } from '../ConfirmInline'
import { issueRef, type IssueGroupName, type IssueRow } from '../../../shared/issues'
import { placeInLine, startsAfter, waitsForText } from '../../../shared/pairs'
import { useOneAtATime } from '../useOneAtATime'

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

/** Starting a pair on an issue, with "Start anyway" asking first, or a planner with Clarify (#206). */
export interface IssueStart {
  starting: boolean
  /** While Clarify starts the planner (#206). */
  clarifying: boolean
  confirming: boolean
  /** Why the last start, or the last Clarify, was refused. */
  refusal: string | null
  /**
   * The last start queued it: its place in line, as every place was taken
   * (#100), or the open blockers it waits for (#117).
   */
  queued: { place: number } | { waitsFor: string[] } | null
  start(how: StartHow): void
  /**
   * Clarify (#206): asks the main process to start the planner on the issue,
   * which decides. Once started, `onClarified` gets its session to show.
   */
  clarify(): void
  setConfirming(confirming: boolean): void
}

export function useIssueStart(
  projectId: string,
  issueKey: string,
  onClarified?: (sessionId: string) => void
): IssueStart {
  const [confirming, setConfirming] = useState(false)
  const [starting, setStarting] = useState(false)
  const { busy: clarifying, run: runClarify } = useOneAtATime()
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
        // A team that failed says why from its record, which a new start replaces (#618).
        else if (!result.value.queued) setRefusal(result.value.pairId ? null : result.value.reason)
        else if (result.value.place === null) setQueued({ waitsFor: result.value.waitsFor })
        else setQueued({ place: result.value.place })
      })
  }
  const clarify = (): void => {
    runClarify(async () => {
      setConfirming(false)
      const result = await window.hecaton.request('pairs.clarify', { projectId, issueKey })
      setQueued(null)
      if (!result.ok) setRefusal(result.error.message)
      else if (!result.value.started) setRefusal(result.value.pairId ? null : result.value.reason)
      else {
        setRefusal(null)
        onClarified?.(result.value.sessionId)
      }
    })
  }
  return { starting, clarifying, confirming, refusal, queued, start, clarify, setConfirming }
}

/** What Clarify's tooltip says (#206). */
export const CLARIFY_TIP =
  'Starts the planner on this issue. It asks you until the issue is clear, then updates it.'

/**
 * Clarify (#206), in a project with a role at the before step on. On a row it
 * is there only while it can be used. In the issue view it stays, disabled,
 * with why, from `ClarifyNote`, while a team runs on the issue or it is
 * queued. The main process decides both.
 */
export function ClarifyAction({
  row,
  start,
  className,
  whyId
}: {
  row: IssueRow
  start: IssueStart
  className: string
  /** In the issue view: the id of the note that says why it is disabled. */
  whyId?: string
}): JSX.Element | null {
  const clarify = row.clarify
  if (!clarify || (!clarify.allowed && whyId === undefined)) return null
  return (
    <button
      type="button"
      className={className}
      title={clarify.allowed ? CLARIFY_TIP : clarify.reason}
      disabled={!clarify.allowed || start.clarifying || start.starting}
      aria-busy={start.clarifying || undefined}
      aria-describedby={!clarify.allowed ? whyId : undefined}
      onClick={start.clarify}
    >
      {start.clarifying ? 'Clarifying' : 'Clarify'}
    </button>
  )
}

/** Why Clarify cannot be used on the issue now (#206), under the issue view's actions. */
export function ClarifyNote({ row, id }: { row: IssueRow; id: string }): JSX.Element | null {
  const clarify = row.clarify
  if (!clarify || clarify.allowed) return null
  return (
    <p className="issue-note" id={id}>
      Clarify: {clarify.reason}
    </p>
  )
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
    // A planner on it, from Clarify (#206), says what it does.
    return (
      <span className="issue-running">
        {row.pair?.status === 'starting'
          ? 'Starting'
          : row.pair?.clarify
            ? 'Clarifying'
            : 'Running'}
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
        {/* Auto queue queued it, not you (#430). */}
        {row.pair?.autoQueued ? (
          <span className="auto-queued" title="Queued by auto queue">
            auto
          </span>
        ) : null}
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
    <ConfirmInline
      label={`Start #${row.number} anyway`}
      action="Start anyway"
      onConfirm={() => start.start('anyway')}
      onCancel={() => start.setConfirming(false)}
    >
      Start #{row.number} anyway? It is blocked by {openBlockers.join(', ')}, which{' '}
      {openBlockers.length === 1 ? 'is' : 'are'} still open. It cannot be merged until{' '}
      {openBlockers.length === 1 ? 'it closes' : 'they close'}.
    </ConfirmInline>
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
              {issueRef(blocker.key, row.key)}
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
