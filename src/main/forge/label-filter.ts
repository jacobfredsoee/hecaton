// The issue list's label filter: design section 8 (#76). Pure functions: the
// rule, setting one label, and narrowing the grouped list.

import type {
  IssueListView,
  IssueRow,
  LabelChoice,
  LabelFilter,
  LabelState
} from '../../shared/issues'

export const EMPTY_LABEL_FILTER: LabelFilter = { only: [], hide: [] }

/** At most this many labels in one project's filter. */
export const MAX_FILTER_LABELS = 100

type Groups = Pick<IssueListView, 'running' | 'queued' | 'ready' | 'blocked' | 'hasOpenPr'>

/** The rule: an issue is shown when it carries every "only" label and none of the "hide" labels. */
export function passesLabelFilter(labels: readonly string[], filter: LabelFilter): boolean {
  const carried = new Set(labels)
  return (
    filter.only.every((label) => carried.has(label)) &&
    !filter.hide.some((label) => carried.has(label))
  )
}

/** Where a label stands in the filter. */
export function labelState(filter: LabelFilter, label: string): LabelState {
  if (filter.only.includes(label)) return 'only'
  if (filter.hide.includes(label)) return 'hide'
  return 'off'
}

/**
 * The filter with one label set to a state. A label is in at most one list;
 * one newly set goes to the end of its list, so chips keep the order they
 * were added in.
 */
export function setLabelState(filter: LabelFilter, label: string, state: LabelState): LabelFilter {
  if (labelState(filter, label) === state) return filter
  const only = filter.only.filter((candidate) => candidate !== label)
  const hide = filter.hide.filter((candidate) => candidate !== label)
  if (state === 'only') only.push(label)
  if (state === 'hide') hide.push(label)
  return { only, hide }
}

/**
 * Narrows the grouped list. Running and Queued are never filtered: the issue
 * of a pair, running or waiting its turn, stays listed whatever the filter
 * says. The labels are counted on every
 * listed issue before the filter, one per issue; a label in the filter that no
 * issue carries is listed with 0, so it can still be turned off.
 */
export function filterIssues(
  groups: Groups,
  filter: LabelFilter
): Groups & Pick<IssueListView, 'filter' | 'labels' | 'filteredOut'> {
  const counts = new Map<string, number>()
  for (const row of [
    ...groups.running,
    ...groups.queued,
    ...groups.ready,
    ...groups.blocked,
    ...groups.hasOpenPr
  ]) {
    for (const label of new Set(row.labels)) counts.set(label, (counts.get(label) ?? 0) + 1)
  }
  for (const label of [...filter.only, ...filter.hide]) {
    if (!counts.has(label)) counts.set(label, 0)
  }
  const labels: LabelChoice[] = [...counts]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([name, count]) => ({ name, count, state: labelState(filter, name) }))

  let filteredOut = 0
  const shown = (rows: IssueRow[]): IssueRow[] =>
    rows.filter((row) => {
      if (passesLabelFilter(row.labels, filter)) return true
      filteredOut++
      return false
    })
  return {
    running: groups.running,
    queued: groups.queued,
    ready: shown(groups.ready),
    blocked: shown(groups.blocked),
    hasOpenPr: shown(groups.hasOpenPr),
    filter,
    labels,
    filteredOut
  }
}
