import type { JSX } from 'react'
import type { IssueListView, IssueRow } from '../../../shared/issues'
import { useIssues } from './useIssues'

interface IssuesPaneProps {
  projectId: string | null
}

/** The right pane: the selected project's open issues, in groups. */
export function IssuesPane({ projectId }: IssuesPaneProps): JSX.Element {
  const view = useIssues(projectId)
  const loading = view?.repos.some((repo) => repo.loading) ?? false

  return (
    <section className="pane pane-issues" aria-labelledby="issues-heading">
      <div className="pane-header">
        <h2 id="issues-heading" className="pane-title">
          Issues
        </h2>
        {projectId ? (
          <button
            type="button"
            className="pane-action"
            disabled={loading}
            onClick={() => void window.hecaton.request('issues.refresh', { projectId })}
          >
            {loading ? 'Refreshing' : 'Refresh'}
          </button>
        ) : null}
      </div>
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
  const empty = view.ready.length === 0 && view.blocked.length === 0 && view.hasOpenPr.length === 0
  return (
    <div className="issues">
      {failures.map((repo) => (
        <p key={repo.repo} className="issues-error" role="alert">
          {repo.repo}: {repo.error?.message}
        </p>
      ))}
      {empty ? (
        <p className="placeholder">
          {view.refreshedAt === null ? 'Loading issues.' : 'No open issues.'}
        </p>
      ) : null}
      <IssueGroup title="Ready" rows={view.ready} showRepo={view.showRepo} />
      <IssueGroup title="Blocked" rows={view.blocked} showRepo={view.showRepo} />
      <IssueGroup title="Has open PR" rows={view.hasOpenPr} showRepo={view.showRepo} />
    </div>
  )
}

function IssueGroup({
  title,
  rows,
  showRepo
}: {
  title: string
  rows: IssueRow[]
  showRepo: boolean
}): JSX.Element | null {
  if (rows.length === 0) return null
  return (
    <section className="issue-group" aria-label={title}>
      <h3 className="issue-group-title">
        {title} <span className="issue-count">{rows.length}</span>
      </h3>
      <ul className="issue-list">
        {rows.map((row) => (
          <li key={row.key} className="issue">
            <div className="issue-line">
              <span className="issue-number">#{row.number}</span>
              {/* Links open in the system browser (design section 18). */}
              <a className="issue-title" href={row.url} target="_blank" rel="noreferrer">
                {row.title}
              </a>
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
          </li>
        ))}
      </ul>
    </section>
  )
}
