import { useState, type JSX } from 'react'
import type { IssueListView, IssueRow } from '../../../shared/issues'
import { placeInLine } from '../../../shared/pairs'
import { ActiveLabelFilter, LabelFilterPanel } from './LabelFilter'
import { useIssues } from './useIssues'

interface IssuesPaneProps {
  projectId: string | null
}

/** The right pane: the selected project's open issues, in groups. */
export function IssuesPane({ projectId }: IssuesPaneProps): JSX.Element {
  const view = useIssues(projectId)
  const loading = view?.repos.some((repo) => repo.loading) ?? false
  const [filterOpen, setFilterOpen] = useState(false)

  return (
    <section id="pane-issues" className="pane pane-issues" aria-labelledby="issues-heading">
      <div className="pane-header">
        <h2 id="issues-heading" className="pane-title">
          Issues
        </h2>
        {projectId ? (
          <>
            <button
              type="button"
              className="pane-action"
              aria-expanded={filterOpen}
              aria-controls="label-filter-panel"
              onClick={() => setFilterOpen((open) => !open)}
            >
              Filter
            </button>
            <button
              type="button"
              className="pane-action"
              disabled={loading}
              onClick={() => void window.hecaton.request('issues.refresh', { projectId })}
            >
              {loading ? 'Refreshing' : 'Refresh'}
            </button>
          </>
        ) : null}
      </div>
      {projectId && view && filterOpen ? (
        <LabelFilterPanel projectId={projectId} view={view} />
      ) : null}
      {projectId && view ? <ActiveLabelFilter projectId={projectId} view={view} /> : null}
      <IssuesBody projectId={projectId} view={view} />
    </section>
  )
}

function IssuesBody({
  projectId,
  view
}: {
  projectId: string | null
  view: IssueListView | null
}): JSX.Element {
  if (!projectId) return <p className="placeholder">No project selected.</p>
  if (!view) return <p className="placeholder">Loading issues.</p>
  if (view.repos.length === 0) {
    return <p className="placeholder">This project has no GitHub repos to list issues from.</p>
  }

  const failures = view.repos.filter((repo) => repo.error)
  const redRepos = new Set(view.repos.filter((repo) => repo.mainFailed).map((repo) => repo.repo))
  const empty =
    view.running.length === 0 &&
    view.queued.length === 0 &&
    view.ready.length === 0 &&
    view.blocked.length === 0 &&
    view.hasOpenPr.length === 0
  return (
    <div className="issues">
      {failures.map((repo) => (
        <p key={repo.repo} className="issues-error" role="alert">
          {repo.repo}: {repo.error?.message}
        </p>
      ))}
      {[...redRepos].map((repo) => (
        <p key={`${repo}-red`} className="issues-error" role="alert">
          {repo}: the default branch failed after a merge. Nothing more merges in this repo until a
          later run passes.
        </p>
      ))}
      {empty ? (
        <p className="placeholder">
          {view.refreshedAt === null
            ? 'Loading issues.'
            : view.filteredOut > 0
              ? 'No issue matches the filter.'
              : 'No open issues.'}
        </p>
      ) : null}
      <IssueGroup
        title="Running"
        kind="running"
        projectId={projectId}
        rows={view.running}
        showRepo={view.showRepo}
        redRepos={redRepos}
      />
      <IssueGroup
        title="Queued"
        kind="queued"
        projectId={projectId}
        rows={view.queued}
        showRepo={view.showRepo}
        redRepos={redRepos}
      />
      <IssueGroup
        title="Ready"
        kind="ready"
        projectId={projectId}
        rows={view.ready}
        showRepo={view.showRepo}
        redRepos={redRepos}
      />
      <IssueGroup
        title="Blocked"
        kind="blocked"
        projectId={projectId}
        rows={view.blocked}
        showRepo={view.showRepo}
        redRepos={redRepos}
      />
      <IssueGroup
        title="Has open PR"
        kind="pr"
        projectId={projectId}
        rows={view.hasOpenPr}
        showRepo={view.showRepo}
        redRepos={redRepos}
      />
    </div>
  )
}

type GroupKind = 'running' | 'queued' | 'ready' | 'blocked' | 'pr'

function IssueGroup({
  title,
  kind,
  projectId,
  rows,
  showRepo,
  redRepos
}: {
  title: string
  kind: GroupKind
  projectId: string
  rows: IssueRow[]
  showRepo: boolean
  redRepos: ReadonlySet<string>
}): JSX.Element | null {
  if (rows.length === 0) return null
  return (
    <section className="issue-group" aria-label={title}>
      <h3 className="issue-group-title">
        {title} <span className="issue-count">{rows.length}</span>
      </h3>
      <ul className="issue-list">
        {rows.map((row) => (
          <IssueItem
            key={row.key}
            row={row}
            kind={kind}
            projectId={projectId}
            showRepo={showRepo}
            mainFailed={redRepos.has(row.repo)}
          />
        ))}
      </ul>
    </section>
  )
}

function IssueItem({
  row,
  kind,
  projectId,
  showRepo,
  mainFailed
}: {
  row: IssueRow
  kind: GroupKind
  projectId: string
  showRepo: boolean
  mainFailed: boolean
}): JSX.Element {
  const [confirming, setConfirming] = useState(false)
  const [starting, setStarting] = useState(false)
  const [refusal, setRefusal] = useState<string | null>(null)
  /** Every place was taken, so Start queued it (#100): where it stands in line. */
  const [queuedPlace, setQueuedPlace] = useState<number | null>(null)
  const openBlockers = row.blockers
    .filter((blocker) => blocker.state === 'open')
    .map((blocker) => blocker.key)

  const start = async (force: boolean): Promise<void> => {
    setConfirming(false)
    setStarting(true)
    const result = await window.hecaton.request('pairs.start', {
      projectId,
      issueKey: row.key,
      force
    })
    setStarting(false)
    setQueuedPlace(null)
    setRefusal(null)
    if (!result.ok) setRefusal(result.error.message)
    else if (result.value.started) return
    else if (result.value.queued) setQueuedPlace(result.value.place)
    else setRefusal(result.value.reason)
  }

  const failed = row.pair?.status === 'failed' ? row.pair.error : null
  return (
    <li className="issue">
      <div className="issue-line">
        <span className="issue-number">#{row.number}</span>
        {/* Links open in the system browser (design section 18). */}
        <a className="issue-title" href={row.url} target="_blank" rel="noreferrer">
          {row.title}
        </a>
        {kind === 'ready' ? (
          <button
            type="button"
            className="issue-start"
            disabled={starting}
            onClick={() => void start(false)}
          >
            {starting ? 'Starting' : 'Start'}
          </button>
        ) : null}
        {kind === 'blocked' ? (
          <button
            type="button"
            className="issue-start"
            disabled={starting}
            onClick={() => setConfirming(true)}
          >
            Start anyway
          </button>
        ) : null}
        {kind === 'running' ? (
          <span className="issue-running">
            {row.pair?.status === 'starting' ? 'Starting' : 'Running'}
          </span>
        ) : null}
        {kind === 'queued' ? (
          <span className="issue-queued">
            {row.pair?.place ? placeInLine(row.pair.place) : 'Queued'}
          </span>
        ) : null}
        {mainFailed ? (
          <span className="issue-main-failed" title="The default branch failed after a merge">
            main failed
          </span>
        ) : null}
      </div>
      <div className="issue-meta">
        {showRepo ? <span className="issue-repo">{row.repo.split('/')[1]}</span> : null}
        {row.labels.map((label) => (
          <span key={label} className="issue-label">
            {label}
          </span>
        ))}
        {row.pullRequest ? (
          <a className="issue-pr" href={row.pullRequest.url} target="_blank" rel="noreferrer">
            PR #{row.pullRequest.number}
          </a>
        ) : null}
      </div>
      {row.blockers.length > 0 ? (
        <ul className="issue-blockers" aria-label={`Blockers of #${row.number}`}>
          {row.blockers.map((blocker) => (
            <li key={blocker.key} data-state={blocker.state}>
              Blocked by{' '}
              <a href={blocker.url} target="_blank" rel="noreferrer">
                {blocker.key.startsWith(`${row.repo}#`)
                  ? `#${blocker.key.split('#')[1]}`
                  : blocker.key}
              </a>{' '}
              <span className="blocker-state">
                {blocker.unreadable ? 'unreadable, counted as open' : blocker.state}
              </span>
            </li>
          ))}
        </ul>
      ) : null}
      {confirming ? (
        <div className="confirm-inline" role="dialog" aria-label={`Start #${row.number} anyway`}>
          <p>
            Start #{row.number} anyway? It is blocked by {openBlockers.join(', ')}, which{' '}
            {openBlockers.length === 1 ? 'is' : 'are'} still open. It cannot be merged until{' '}
            {openBlockers.length === 1 ? 'it closes' : 'they close'}.
          </p>
          <button type="button" onClick={() => void start(true)}>
            Start anyway
          </button>
          <button type="button" onClick={() => setConfirming(false)}>
            Cancel
          </button>
        </div>
      ) : null}
      {row.pair?.stillOpenAfterMerge ? (
        <p className="issue-error">Its pull request was merged, but the issue is still open.</p>
      ) : null}
      {queuedPlace !== null ? (
        <p className="issue-note" role="status">
          Queued, {placeInLine(queuedPlace)}. It starts when a pair is free.
        </p>
      ) : null}
      {refusal ? (
        <p className="issue-error" role="alert">
          {refusal}
        </p>
      ) : failed ? (
        <p className="issue-error" role="alert">
          Could not start: {failed}
        </p>
      ) : null}
    </li>
  )
}
