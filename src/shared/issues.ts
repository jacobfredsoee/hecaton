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
}

export type ForgeErrorKind =
  'not-installed' | 'not-signed-in' | 'no-access' | 'rate-limited' | 'network' | 'unknown'

/** One repo's part of the list: loading, or failed with a reason. */
export interface RepoIssuesStatus {
  repo: string
  loading: boolean
  error: { kind: ForgeErrorKind; message: string } | null
}

export interface IssueListView {
  projectId: string
  /** True when the project has more than one repo, so rows show their repo. */
  showRepo: boolean
  repos: RepoIssuesStatus[]
  ready: IssueRow[]
  hasOpenPr: IssueRow[]
  /** When the list was last fetched, in ms since the epoch. Null before the first fetch. */
  refreshedAt: number | null
}
