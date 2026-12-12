import { useState, type JSX } from 'react'
import type { IpcResult } from '../../../shared/ipc'
import type { IssueListView, LabelState } from '../../../shared/issues'
import { LabelPill } from './LabelPill'

// The issue list's label filter (#76). The main process keeps the filter and
// applies it; these only show it and send what you click. Label names come
// from GitHub and are only ever rendered as text.

type FilterRequest = (request: () => Promise<IpcResult<null>>) => Promise<void>

/** Sends a filter change and keeps its error, if any, to show. */
function useFilterRequest(): { error: string | null; send: FilterRequest } {
  const [error, setError] = useState<string | null>(null)
  return {
    error,
    send: async (request) => {
      const result = await request()
      setError(result.ok ? null : result.error.message)
    }
  }
}

function setLabel(
  projectId: string,
  label: string,
  state: LabelState
): () => Promise<IpcResult<null>> {
  return () => window.hecaton.request('issues.setLabel', { projectId, label, state })
}

/** The open filter control: every label with its count, each off, "Only" or "Hide". */
export function LabelFilterPanel({
  projectId,
  view
}: {
  projectId: string
  view: IssueListView
}): JSX.Element {
  const { error, send } = useFilterRequest()
  return (
    <div
      className="label-filter"
      id="label-filter-panel"
      role="region"
      aria-label="Filter by label"
    >
      {view.labels.length === 0 ? (
        <p className="placeholder">No labels on the open issues.</p>
      ) : (
        <ul className="label-filter-list">
          {view.labels.map((label) => (
            <li key={label.name}>
              <div className="label-filter-row" role="group" aria-label={label.name}>
                <LabelPill name={label.name} className="label-filter-name" />
                <span className="label-filter-count">{label.count}</span>
                <button
                  type="button"
                  aria-pressed={label.state === 'only'}
                  onClick={() =>
                    void send(
                      setLabel(projectId, label.name, label.state === 'only' ? 'off' : 'only')
                    )
                  }
                >
                  Only
                </button>
                <button
                  type="button"
                  aria-pressed={label.state === 'hide'}
                  onClick={() =>
                    void send(
                      setLabel(projectId, label.name, label.state === 'hide' ? 'off' : 'hide')
                    )
                  }
                >
                  Hide
                </button>
              </div>
            </li>
          ))}
        </ul>
      )}
      {error ? (
        <p className="issue-error" role="alert">
          {error}
        </p>
      ) : null}
    </div>
  )
}

/**
 * The active filter, shown whether the control is open or not: a chip per
 * label, each removable, "Clear", and how many issues it leaves out.
 */
export function ActiveLabelFilter({
  projectId,
  view
}: {
  projectId: string
  view: IssueListView
}): JSX.Element | null {
  const { error, send } = useFilterRequest()
  const chips = [
    ...view.filter.only.map((label) => ({ label, state: 'only' as const })),
    ...view.filter.hide.map((label) => ({ label, state: 'hide' as const }))
  ]
  if (chips.length === 0) return null
  const left = view.filteredOut
  const leftOut = left === 0 ? 'no issues' : left === 1 ? '1 issue' : `${left} issues`
  return (
    <div className="label-filter-active" role="region" aria-label="Active filter">
      <div className="filter-chips">
        {chips.map(({ label, state }) => (
          <span key={`${state} ${label}`} className="filter-chip" data-state={state}>
            {state} <LabelPill name={label} />
            <button
              type="button"
              aria-label={`Remove ${state} ${label}`}
              onClick={() => void send(setLabel(projectId, label, 'off'))}
            >
              ×
            </button>
          </span>
        ))}
        <button
          type="button"
          className="filter-clear"
          onClick={() =>
            void send(() => window.hecaton.request('issues.clearFilter', { projectId }))
          }
        >
          Clear
        </button>
      </div>
      <p className="filter-summary">{`The filter leaves out ${leftOut}.`}</p>
      {error ? (
        <p className="issue-error" role="alert">
          {error}
        </p>
      ) : null}
    </div>
  )
}
