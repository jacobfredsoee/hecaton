// The one interface for issues, pull requests, checks, reviews and merging.
// GhCliForge is the real one; tests use FakeForge or the fake `gh`.

import type { ForgeErrorKind, IssueKey } from '../../shared/issues'

export interface RepoRef {
  owner: string
  name: string
}

export interface ForgeIssue {
  number: number
  title: string
  body: string
  labels: string[]
  url: string
  /** ISO 8601. */
  updatedAt: string
}

export interface ForgePullRequest {
  number: number
  headBranch: string
  url: string
  /** The issues it closes when merged. */
  closes: IssueKey[]
}

/** The most open issues `listOpenIssues` returns. A list this long may be cut off. */
export const OPEN_ISSUE_LIMIT = 500

export interface Forge {
  /** At most OPEN_ISSUE_LIMIT issues. */
  listOpenIssues(repo: RepoRef): Promise<ForgeIssue[]>
  /** Works for any repo you can read, not only the project's. */
  getIssueState(key: IssueKey): Promise<'open' | 'closed'>
  listOpenPullRequests(repo: RepoRef): Promise<ForgePullRequest[]>
}

/** Why a forge call failed. */
export class ForgeError extends Error {
  constructor(
    readonly kind: ForgeErrorKind,
    message: string
  ) {
    super(message)
    this.name = 'ForgeError'
  }
}
