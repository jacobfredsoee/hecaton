// An in-memory Forge for unit tests.

import {
  ForgeError,
  type Forge,
  type ForgeIssue,
  type ForgePullRequest,
  type RepoRef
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
