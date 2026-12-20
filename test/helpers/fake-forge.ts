// An in-memory Forge for unit tests.

import {
  ForgeError,
  type ChecksSummary,
  type Forge,
  type ForgeIssue,
  type ForgePullRequest,
  type Pipeline,
  type PullRequestInfo,
  type RepoRef,
  type Review
} from '../../src/main/forge/forge'
import { parseIssueKey, type IssueKey } from '../../src/shared/issues'

export class FakeForge implements Forge {
  readonly issues = new Map<string, ForgeIssue[]>()
  readonly pullRequests = new Map<string, ForgePullRequest[]>()
  readonly closed = new Set<IssueKey>()
  /** Repos whose calls fail with this error. */
  readonly failures = new Map<string, ForgeError>()
  /** Every call, as `method owner/name`. */
  readonly calls: string[] = []
  /** When set, calls wait for this before answering. */
  gate: Promise<void> | null = null
  /** Pull requests by repo slug. */
  readonly pullRequestInfo = new Map<string, PullRequestInfo[]>()
  /** Checks by `owner/name#number`. */
  readonly checks = new Map<string, ChecksSummary>()
  /** Reviews by `owner/name#number`. */
  readonly reviews = new Map<string, Review[]>()
  /** The default branch pipeline by repo slug. */
  readonly pipelines = new Map<string, Pipeline>()
  /** Who can push, as `owner/name login` (#430). Everyone else cannot. */
  readonly pushers = new Set<string>()

  async findPullRequest(repo: RepoRef, branch: string): Promise<PullRequestInfo | null> {
    return this.answer('findPullRequest', repo, () => {
      const prs = (this.pullRequestInfo.get(slug(repo)) ?? []).filter(
        (pr) => pr.headBranch === branch
      )
      return (
        prs.find((pr) => pr.state === 'open') ?? prs.sort((a, b) => b.number - a.number)[0] ?? null
      )
    })
  }

  async getPullRequest(repo: RepoRef, number: number): Promise<PullRequestInfo> {
    return this.answer('getPullRequest', repo, () => {
      const pr = (this.pullRequestInfo.get(slug(repo)) ?? []).find(
        (candidate) => candidate.number === number
      )
      if (!pr) throw new ForgeError('no-access', `No pull request ${slug(repo)}#${number}`)
      return pr
    })
  }

  async getChecks(repo: RepoRef, number: number): Promise<ChecksSummary> {
    return this.answer(
      'getChecks',
      repo,
      () =>
        this.checks.get(`${slug(repo)}#${number}`) ?? {
          summary: 'none',
          requiredOnly: false,
          checks: []
        }
    )
  }

  async listReviews(repo: RepoRef, number: number): Promise<Review[]> {
    return this.answer('listReviews', repo, () => this.reviews.get(`${slug(repo)}#${number}`) ?? [])
  }

  async getDefaultBranchPipeline(repo: RepoRef & { defaultBranch: string }): Promise<Pipeline> {
    return this.answer(
      'getDefaultBranchPipeline',
      repo,
      () => this.pipelines.get(slug(repo)) ?? { status: 'none', headSha: null, url: null }
    )
  }

  /** Merges by `owner/name#number`, with the method and head commit asked for. */
  readonly merged: { pr: string; method: string; headSha: string }[] = []
  /** When set, merging fails with this error. */
  mergeFailure: ForgeError | null = null

  async merge(
    repo: RepoRef,
    number: number,
    { method, headSha }: { method: string; headSha: string }
  ): Promise<void> {
    return this.answer('merge', repo, () => {
      if (this.mergeFailure) throw this.mergeFailure
      const pr = (this.pullRequestInfo.get(slug(repo)) ?? []).find(
        (candidate) => candidate.number === number
      )
      if (!pr) throw new ForgeError('no-access', `No pull request ${slug(repo)}#${number}`)
      // Like --match-head-commit: refused when the head moved.
      if (pr.headSha !== headSha) {
        throw new ForgeError('unknown', 'Head branch was modified. Review and try the merge again.')
      }
      pr.state = 'merged'
      this.merged.push({ pr: `${slug(repo)}#${number}`, method, headSha })
    })
  }

  async listOpenIssues(repo: RepoRef): Promise<ForgeIssue[]> {
    return this.answer('listOpenIssues', repo, () => this.issues.get(slug(repo)) ?? [])
  }

  async listOpenPullRequests(repo: RepoRef): Promise<ForgePullRequest[]> {
    return this.answer('listOpenPullRequests', repo, () => this.pullRequests.get(slug(repo)) ?? [])
  }

  async getIssueState(key: IssueKey): Promise<'open' | 'closed'> {
    const parsed = parseIssueKey(key)
    if (!parsed) throw new ForgeError('unknown', `Not an issue key: ${key}`)
    return this.answer('getIssueState', { owner: parsed.owner, name: parsed.repo }, () =>
      this.closed.has(key) ? 'closed' : 'open'
    )
  }

  async canPush(repo: RepoRef, login: string): Promise<boolean> {
    return this.answer('canPush', repo, () => this.pushers.has(`${slug(repo)} ${login}`))
  }

  private async answer<T>(method: string, repo: RepoRef, value: () => T): Promise<T> {
    this.calls.push(`${method} ${slug(repo)}`)
    if (this.gate) await this.gate
    const failure = this.failures.get(slug(repo))
    if (failure) throw failure
    return structuredClone(value())
  }
}

function slug(repo: RepoRef): string {
  return `${repo.owner}/${repo.name}`
}
