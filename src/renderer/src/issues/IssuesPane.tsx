import { useId, useState, type JSX, type MouseEvent, type ReactNode } from 'react'
import { ISSUE_GROUPS, issueRows } from '../../../shared/issues'
import type { IssueGroupName, IssueListView, IssueRow } from '../../../shared/issues'
import {
  ClarifyAction,
  GROUP_TITLES,
  IssueBlockers,
  StartAction,
  StartConfirm,
  StartError,
  useIssueStart,
  WhenUnblockedNote
} from './IssueParts'
import { ActiveLabelFilter, LabelFilterPanel } from './LabelFilter'
import { LabelPill } from './LabelPill'
import { useIssues } from './useIssues'

interface IssuesPaneProps {
  projectId: string | null
  /** The project's folder, repos and Rescan, on top of the list (#111). */
  projectBox: ReactNode
  /** The issue shown in the middle (#85), marked in the list. */
  selectedIssueKey: string | null
  onSelectIssue(issueKey: string): void
  /** Clarify started the planner on an issue (#206): show its terminal. */
  onClarified(sessionId: string): void
}

/** The right pane: the selected project's open issues, in groups. */
export function IssuesPane({
  projectId,
  projectBox,
  selectedIssueKey,
  onSelectIssue,
  onClarified
}: IssuesPaneProps): JSX.Element {
  const view = useIssues(projectId)
  const loading = view?.repos.some((repo) => repo.loading) ?? false
  const [filterOpen, setFilterOpen] = useState(false)

  return (
    <section id="pane-issues" className="pane pane-issues" aria-labelledby="issues-heading">
      {projectBox}
      <div className="pane-header">
        <h2 id="issues-heading" className="pane-title">
          Issues
        </h2>
        {projectId && view ? <AutoQueueSwitch projectId={projectId} on={view.autoQueue} /> : null}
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
      <IssuesBody
        projectId={projectId}
        view={view}
        selectedIssueKey={selectedIssueKey}
        onSelectIssue={onSelectIssue}
        onClarified={onClarified}
      />
    </section>
  )
}

/**
 * Auto queue (#430), at the top of the list where it acts: on, every open
 * issue a team can take is queued, also new ones. It shows what the main
 * process last sent, so it turns once the change is saved.
 */
function AutoQueueSwitch({ projectId, on }: { projectId: string; on: boolean }): JSX.Element {
  const [error, setError] = useState<string | null>(null)
  const set = async (value: boolean): Promise<void> => {
    const result = await window.hecaton.request('issues.setAutoQueue', { projectId, on: value })
    setError(result.ok ? null : result.error.message)
  }
  return (
    <>
      <span
        className="auto-queue"
        title="Queues every open issue a team can take, also new ones, each time the list is fetched."
      >
        {/* A switch: a screen reader says "Auto queue, on". */}
        <input
          id="auto-queue-switch"
          type="checkbox"
          role="switch"
          checked={on}
          onChange={(event) => void set(event.target.checked)}
        />
        <label htmlFor="auto-queue-switch">Auto queue</label>
      </span>
      {error ? (
        <p className="issues-error auto-queue-error" role="alert">
          {error}
        </p>
      ) : null}
    </>
  )
}

function IssuesBody({
  projectId,
  view,
  selectedIssueKey,
  onSelectIssue,
  onClarified
}: {
  projectId: string | null
  view: IssueListView | null
  selectedIssueKey: string | null
  onSelectIssue(issueKey: string): void
  onClarified(sessionId: string): void
}): JSX.Element {
  if (!projectId) return <p className="placeholder">No project selected.</p>
  if (!view) return <p className="placeholder">Loading issues.</p>
  if (view.repos.length === 0) {
    return <p className="placeholder">This project has no GitHub repos to list issues from.</p>
  }

  const failures = view.repos.filter((repo) => repo.error)
  const redRepos = new Set(view.repos.filter((repo) => repo.mainFailed).map((repo) => repo.repo))
  const empty = issueRows(view).length === 0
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
      {ISSUE_GROUPS.map((group) => (
        <IssueGroup
          key={group}
          group={group}
          projectId={projectId}
          rows={view[group]}
          showRepo={view.showRepo}
          redRepos={redRepos}
          selectedIssueKey={selectedIssueKey}
          onSelectIssue={onSelectIssue}
          onClarified={onClarified}
        />
      ))}
    </div>
  )
}

function IssueGroup({
  group,
  projectId,
  rows,
  showRepo,
  redRepos,
  selectedIssueKey,
  onSelectIssue,
  onClarified
}: {
  group: IssueGroupName
  projectId: string
  rows: IssueRow[]
  showRepo: boolean
  redRepos: ReadonlySet<string>
  selectedIssueKey: string | null
  onSelectIssue(issueKey: string): void
  onClarified(sessionId: string): void
}): JSX.Element | null {
  if (rows.length === 0) return null
  const title = GROUP_TITLES[group]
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
            group={group}
            projectId={projectId}
            showRepo={showRepo}
            mainFailed={redRepos.has(row.repo)}
            selected={row.key === selectedIssueKey}
            onSelect={() => onSelectIssue(row.key)}
            onClarified={onClarified}
          />
        ))}
      </ul>
    </section>
  )
}

function IssueItem({
  row,
  group,
  projectId,
  showRepo,
  mainFailed,
  selected,
  onSelect,
  onClarified
}: {
  row: IssueRow
  group: IssueGroupName
  projectId: string
  showRepo: boolean
  mainFailed: boolean
  selected: boolean
  onSelect(): void
  onClarified(sessionId: string): void
}): JSX.Element {
  const start = useIssueStart(projectId, row.key, onClarified)
  const whyId = useId()
  // A click anywhere on the row selects it, except on its own links and buttons.
  const clickRow = (event: MouseEvent<HTMLLIElement>): void => {
    if (!(event.target as Element).closest('a, button, input, [role="dialog"]')) onSelect()
  }

  return (
    <li className="issue" data-selected={selected || undefined} onClick={clickRow}>
      <div className="issue-line">
        <span className="issue-number">#{row.number}</span>
        {/* Shows the issue in the middle (#85). "Open on GitHub" is there. */}
        <button
          type="button"
          className="issue-title"
          aria-current={selected || undefined}
          onClick={onSelect}
        >
          {row.title}
        </button>
        {/* A blocked issue's two starts go under its blockers, so its title keeps its width. */}
        {group === 'blocked' ? null : <StartAction group={group} row={row} start={start} />}
        {group === 'blocked' ? null : (
          <ClarifyAction row={row} start={start} className="issue-start" />
        )}
        {mainFailed ? (
          <span className="issue-main-failed" title="The default branch failed after a merge">
            main failed
          </span>
        ) : null}
      </div>
      <div className="issue-meta">
        {showRepo ? <span className="issue-repo">{row.repo.split('/')[1]}</span> : null}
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
      {group === 'blocked' ? (
        <div className="issue-actions">
          <StartAction group={group} row={row} start={start} whyId={whyId} />
          <ClarifyAction row={row} start={start} className="issue-start" />
        </div>
      ) : null}
      <WhenUnblockedNote row={row} id={whyId} />
      <StartConfirm row={row} start={start} />
      {row.pair?.stillOpenAfterMerge ? (
        <p className="issue-error">Its pull request was merged, but the issue is still open.</p>
      ) : null}
      <StartError row={row} start={start} />
    </li>
  )
}
