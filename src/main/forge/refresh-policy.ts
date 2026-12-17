// When a project's issue list is fetched again (docs/wiki/issue-list-fetch.md,
// decided by Jacob on 2026-12-12 in #63). Pure: it takes the facts and says yes
// or no.

/** How often an issue list is fetched while it is wanted. */
export const REFRESH_EVERY_MS = 60_000
/** The least time between fetches when the window comes back into focus. */
export const FOCUS_GAP_MS = 15_000

export interface IssueRefreshFacts {
  /** What asks: the regular tick, or the window coming into focus. */
  trigger: 'tick' | 'focus'
  /** Whether the app's window has focus. */
  focused: boolean
  /** Whether this is the selected project. */
  selected: boolean
  /** Whether the project has a running pair, whose Blockers gate needs the list. */
  runningPair: boolean
  /** When the app last fetched this project's issues, or null. */
  lastFetchAt: number | null
  now: number
}

export function issueRefreshDue(facts: IssueRefreshFacts): boolean {
  const since = facts.lastFetchAt === null ? Infinity : facts.now - facts.lastFetchAt
  if (facts.trigger === 'focus') return facts.selected && since >= FOCUS_GAP_MS
  // You are looking at it: keep it fresh.
  if (facts.focused && facts.selected) return since >= REFRESH_EVERY_MS
  // Otherwise only a project with a running pair, so merges stay on time.
  return facts.runningPair && since >= REFRESH_EVERY_MS
}
