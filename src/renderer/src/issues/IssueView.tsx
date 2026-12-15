import { useEffect, useId, useState, type JSX } from 'react'
import { parseIssueKey, type IssueDetail, type IssueRow } from '../../../shared/issues'
import {
  ClarifyAction,
  ClarifyNote,
  GROUP_TITLES,
  IssueBlockers,
  StartAction,
  StartConfirm,
  StartError,
  useIssueStart,
  WhenUnblockedNote,
  type IssueStart
} from './IssueParts'
import { LabelPill } from './LabelPill'
import { Markdown } from './markdown'

/** Talk about it (#123): the issue's talk, if it has one, and starting or opening it. */
export interface IssueTalk {
  /** Whether the issue has a talk that is not removed, running or stopped. */
  exists: boolean
  /** While this issue's talk is being started or opened. */
  starting: boolean
  /** While any agent starts: a click then does nothing. */
  busy: boolean
  /** Starts the talk, or opens the one the issue has; the main process decides. */
  open(): void
}

interface IssueViewProps {
  projectId: string
  issueKey: string
  talk: IssueTalk
  /** Clarify started the planner (#206): show its terminal. */
  onClarified(sessionId: string): void
  /** Goes back to the terminal shown before. */
  onClose(): void
}

/**
 * The selected issue, in the middle of the window (#85): for reading. The
 * description is text from GitHub, drawn by `Markdown` (docs/wiki/security.md).
 */
export function IssueView({
  projectId,
  issueKey,
  talk,
  onClarified,
  onClose
}: IssueViewProps): JSX.Element {
  const { detail, shown } = useIssueDetail(projectId, issueKey)
  const start = useIssueStart(projectId, issueKey, onClarified)
  const whyId = useId()
  const clarifyWhyId = useId()
  const parsed = parseIssueKey(issueKey)
  const row = detail?.state === 'open' ? detail.row : shown
  const url =
    row?.url ??
    (parsed ? `https://github.com/${parsed.owner}/${parsed.repo}/issues/${parsed.number}` : null)

  return (
    <article className="issue-view" aria-labelledby="issue-view-title">
      <header className="issue-view-header">
        <h3 id="issue-view-title" className="issue-view-title">
          <span className="issue-number">#{parsed?.number}</span> {row?.title ?? issueKey}
        </h3>
        <div className="issue-view-actions">
          {detail?.state === 'open' ? (
            <StartAction group={detail.group} row={detail.row} start={start} whyId={whyId} />
          ) : null}
          {/* With a role at the before step on, Clarify takes the place of Talk about it (#206). */}
          {detail?.state === 'open' && detail.row.clarify !== null ? (
            <ClarifyAction
              row={detail.row}
              start={start}
              className="issue-view-action"
              whyId={clarifyWhyId}
            />
          ) : detail?.state === 'open' || talk.exists ? (
            <TalkAction talk={talk} />
          ) : null}
          {url ? (
            // Opened in the system browser, like every other link (docs/wiki/security.md).
            <a className="issue-view-action" href={url} target="_blank" rel="noreferrer">
              Open on GitHub
            </a>
          ) : null}
          <button type="button" className="issue-view-action" onClick={onClose}>
            Close
          </button>
        </div>
      </header>
      {detail === null ? <p className="placeholder">Loading the issue.</p> : null}
      {detail?.state === 'closed' ? (
        <p className="issue-view-notice" role="status">
          This issue is no longer open.
        </p>
      ) : null}
      {detail?.state === 'not-listed' ? (
        <p className="issue-view-notice" role="status">
          This issue is no longer in the issue list.
        </p>
      ) : null}
      {detail?.state === 'open' ? (
        <OpenIssue detail={detail} start={start} whyId={whyId} clarifyWhyId={clarifyWhyId} />
      ) : null}
    </article>
  )
}

/**
 * Talk about it (#123), or Open talk once the issue has one. Its failures show
 * in the agents pane, as a failed start from the agent bar does.
 */
function TalkAction({ talk }: { talk: IssueTalk }): JSX.Element {
  const label = talk.exists ? 'Open talk' : 'Talk about it'
  return (
    <button
      type="button"
      className="issue-view-action"
      title={
        talk.exists
          ? 'Shows the talk about this issue.'
          : 'Starts an agent that reads this issue and talks it through with you.'
      }
      disabled={talk.busy}
      aria-busy={talk.starting || undefined}
      onClick={talk.open}
    >
      {talk.starting ? (talk.exists ? 'Opening talk' : 'Starting talk') : label}
    </button>
  )
}

function OpenIssue({
  detail,
  start,
  whyId,
  clarifyWhyId
}: {
  detail: Extract<IssueDetail, { state: 'open' }>
  start: IssueStart
  whyId: string
  clarifyWhyId: string
}): JSX.Element {
  const { row } = detail
  return (
    <>
      <div className="issue-meta">
        <span className="issue-view-group">{GROUP_TITLES[detail.group]}</span>
        {detail.showRepo ? <span className="issue-repo">{row.repo}</span> : null}
        {row.labels.map((label) => (
          <LabelPill key={label} name={label} />
        ))}
        {row.pullRequest ? (
          <a className="issue-pr" href={row.pullRequest.url} target="_blank" rel="noreferrer">
            PR #{row.pullRequest.number}
          </a>
        ) : null}
      </div>
      <IssueBlockers row={row} />
      {detail.group === 'blocked' ? <WhenUnblockedNote row={row} id={whyId} /> : null}
      <ClarifyNote row={row} id={clarifyWhyId} />
      <StartConfirm row={row} start={start} />
      <StartError row={row} start={start} />
      <section className="issue-view-body" aria-label="Description">
        {detail.body.trim() ? (
          <Markdown text={detail.body} />
        ) : (
          <p className="placeholder">No description.</p>
        )}
      </section>
    </>
  )
}

/**
 * The issue as the main process last fetched it, asked for again each time the
 * project's list changes. `shown` is the row last shown while it was open, so
 * the view keeps its title and link once it is closed.
 */
function useIssueDetail(
  projectId: string,
  issueKey: string
): { detail: IssueDetail | null; shown: IssueRow | null } {
  const [state, setState] = useState<{ detail: IssueDetail | null; shown: IssueRow | null }>({
    detail: null,
    shown: null
  })
  useEffect(() => {
    let current = true
    let asked = 0
    const load = (): void => {
      const ask = ++asked
      void window.hecaton.request('issues.get', { projectId, issueKey }).then((result) => {
        // Only the answer to the latest question counts.
        if (!current || ask !== asked || !result.ok) return
        const detail = result.value
        setState((previous) => ({
          detail,
          shown: detail.state === 'open' ? detail.row : previous.shown
        }))
      })
    }
    load()
    const unsubscribe = window.hecaton.subscribe('issues.changed', (view) => {
      if (view.projectId === projectId) load()
    })
    return () => {
      current = false
      unsubscribe()
    }
  }, [projectId, issueKey])
  return state
}
