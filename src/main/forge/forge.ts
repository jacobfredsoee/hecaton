// The one interface for issues, pull requests, checks, reviews and merging.
// GhCliForge is the real one; tests use FakeForge or the fake `gh`.

import type { ForgeErrorKind, IssueKey } from '../../shared/issues'
import type { MergeMethod } from '../../shared/projects'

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
  /** The login of who opened it, or empty when GitHub gave none, as for a deleted account. */
  author: string
}

export interface ForgePullRequest {
  number: number
  headBranch: string
  url: string
  /** The issues it closes when merged. */
  closes: IssueKey[]
}

/** A pull request as the reconciler and the merge gates need it. */
export interface PullRequestInfo {
  number: number
  state: 'open' | 'merged' | 'closed'
  headBranch: string
  /** The head commit. */
  headSha: string
  draft: boolean
  /** Whether it merges cleanly. GitHub works this out lazily, so it can be unknown. */
  conflicts: 'none' | 'conflicting' | 'unknown'
  url: string
}

export type CheckBucket = 'pass' | 'fail' | 'pending' | 'skipping' | 'cancel'

export interface CheckRun {
  name: string
  bucket: CheckBucket
  /** GitHub's own word for it, for example SUCCESS or IN_PROGRESS. */
  state: string
  workflow: string
  url: string
}

export interface ChecksSummary {
  /**
   * passed: every check that counts passed or was skipped. failed: one failed
   * or was cancelled. running: none failed and one is still going. none: no
   * checks at all.
   */
  summary: 'passed' | 'failed' | 'running' | 'none'
  /** True when the repo has required checks and only those count; otherwise every check counts. */
  requiredOnly: boolean
  checks: CheckRun[]
}

export interface Review {
  author: string
  /** For example APPROVED, CHANGES_REQUESTED or COMMENTED. */
  state: string
  /** The commit the review was made on. */
  commit: string
  /** ISO 8601. */
  submittedAt: string
}

export interface Pipeline {
  status: 'passed' | 'failed' | 'running' | 'none'
  headSha: string | null
  url: string | null
}

/** The most open issues `listOpenIssues` returns. A list this long may be cut off. */
export const OPEN_ISSUE_LIMIT = 500

export interface Forge {
  /** At most OPEN_ISSUE_LIMIT issues. */
  listOpenIssues(repo: RepoRef): Promise<ForgeIssue[]>
  /** Works for any repo you can read, not only the project's. */
  getIssueState(key: IssueKey): Promise<'open' | 'closed'>
  /**
   * Whether a GitHub login can push to the repo (#430): its permission there
   * is write, maintain or admin. Auto queue runs agents only on issues from
   * such authors.
   */
  canPush(repo: RepoRef, login: string): Promise<boolean>
  listOpenPullRequests(repo: RepoRef): Promise<ForgePullRequest[]>
  /** The pull request from this branch: an open one if there is one, else the newest. */
  findPullRequest(repo: RepoRef, branch: string): Promise<PullRequestInfo | null>
  getPullRequest(repo: RepoRef, number: number): Promise<PullRequestInfo>
  getChecks(repo: RepoRef, number: number): Promise<ChecksSummary>
  listReviews(repo: RepoRef, number: number): Promise<Review[]>
  /** The latest run on the default branch. */
  getDefaultBranchPipeline(repo: RepoRef & { defaultBranch: string }): Promise<Pipeline>
  /**
   * Merges a pull request and deletes its branch on GitHub. GitHub refuses if
   * the head commit is no longer `headSha` (docs/wiki/merging.md).
   */
  merge(
    repo: RepoRef,
    number: number,
    options: { method: MergeMethod; headSha: string }
  ): Promise<void>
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
