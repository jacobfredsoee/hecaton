// Issues as the main process and the window both see them.

/** `owner/repo#number`, unique across a project's repos. */
export type IssueKey = string

export function issueKey(owner: string, repo: string, number: number): IssueKey {
  return `${owner}/${repo}#${number}`
}

export function parseIssueKey(key: string): { owner: string; repo: string; number: number } | null {
  const match = /^([A-Za-z0-9_.-]+)\/([A-Za-z0-9_.-]+)#(\d+)$/.exec(key)
  if (!match) return null
  return { owner: match[1] ?? '', repo: match[2] ?? '', number: Number(match[3]) }
}

/** An issue another issue is blocked by. */
export interface BlockerView {
  key: IssueKey
  url: string
  /** A blocker is open until its issue is closed. One that cannot be read counts as open. */
  state: 'open' | 'closed'
  /** True when its state could not be read, for example in a repo you cannot access. */
  unreadable: boolean
}

/** One row in the issue list. */
export interface IssueRow {
  key: IssueKey
  /** `owner/name` of the repo it belongs to. */
  repo: string
  number: number
  title: string
  labels: string[]
  url: string
  updatedAt: string
  /** The open pull request that closes it, if any. */
  pullRequest: { number: number; url: string } | null
  /** From the "Blocked by" lines in its body. */
  blockers: BlockerView[]
  /** The pair working on it, or the last one, if it failed or was stopped. */
  pair: {
    id: string
    status: PairStatus
    error: string | null
    /** Merged a while ago, yet the issue is still open (design section 11, step 7). */
    stillOpenAfterMerge: boolean
  } | null
}

export type ForgeErrorKind =
  'not-installed' | 'not-signed-in' | 'no-access' | 'rate-limited' | 'network' | 'unknown'

/** One repo's part of the list: loading, or failed with a reason. */
export interface RepoIssuesStatus {
  repo: string
  loading: boolean
  error: { kind: ForgeErrorKind; message: string } | null
  /** Its default branch failed after a merge, and no later run has passed (design section 15). */
  mainFailed: boolean
}

import type { PairStatus } from './pairs'

export interface IssueListView {
  projectId: string
  /** True when the project has more than one repo, so rows show their repo. */
  showRepo: boolean
  repos: RepoIssuesStatus[]
  /** A pair is working on it (design section 8). */
  running: IssueRow[]
  ready: IssueRow[]
  /** At least one blocker is open. */
  blocked: IssueRow[]
  hasOpenPr: IssueRow[]
  /** When the list was last fetched, in ms since the epoch. Null before the first fetch. */
  refreshedAt: number | null
}
