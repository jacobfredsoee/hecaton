// The issue list of a project: design section 8. Fetches every repo's open
// issues and pull requests through the Forge, groups them, and refreshes.

import { issueKey, type IssueListView, type IssueRow } from '../../shared/issues'
import type { Repo } from '../../shared/projects'
import { ForgeError, type Forge, type ForgeIssue, type ForgePullRequest } from './forge'

export interface RepoIssues {
  repo: { owner: string; name: string }
  issues: ForgeIssue[]
  pullRequests: ForgePullRequest[]
}

/**
 * Groups a project's open issues, newest first. Issues with a hidden label are
 * left out. An issue that an open pull request closes is in "Has open PR",
 * every other one is "Ready". (Blocked and Running come later.)
 */
export function groupIssues(
  repos: RepoIssues[],
  hiddenLabels: readonly string[]
): Pick<IssueListView, 'ready' | 'hasOpenPr'> {
  const hidden = new Set(hiddenLabels)
  const closingPr = new Map<string, { number: number; url: string }>()
  for (const { pullRequests } of repos) {
    for (const pr of pullRequests) {
      for (const key of pr.closes) {
        if (!closingPr.has(key)) closingPr.set(key, { number: pr.number, url: pr.url })
      }
    }
  }

  const rows: IssueRow[] = []
  for (const { repo, issues } of repos) {
    for (const issue of issues) {
      if (issue.labels.some((label) => hidden.has(label))) continue
      const key = issueKey(repo.owner, repo.name, issue.number)
      rows.push({
        key,
        repo: `${repo.owner}/${repo.name}`,
        number: issue.number,
        title: issue.title,
        labels: issue.labels,
        url: issue.url,
        updatedAt: issue.updatedAt,
        pullRequest: closingPr.get(key) ?? null
      })
    }
  }
  rows.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt) || b.number - a.number)
  return {
    ready: rows.filter((row) => row.pullRequest === null),
    hasOpenPr: rows.filter((row) => row.pullRequest !== null)
  }
}

interface RepoState {
  issues: ForgeIssue[]
  pullRequests: ForgePullRequest[]
  error: { kind: ForgeError['kind']; message: string } | null
  fetchedAt: number | null
  inFlight: Promise<void> | null
}

export interface IssueListProject {
  repos: Repo[]
  hiddenLabels: string[]
}

export interface IssueListOptions {
  forge: Forge
  /** The project's repos and hidden labels, or null if the project is gone. */
  project(projectId: string): IssueListProject | null
  onChange(view: IssueListView): void
  now?: () => number
}

export class IssueListService {
  private readonly repos = new Map<string, RepoState>()

  constructor(private readonly options: IssueListOptions) {}

  /** The project's list as last fetched. */
  view(projectId: string): IssueListView {
    const project = this.options.project(projectId)
    const repos = project?.repos ?? []
    const states = repos.map((repo) => ({ repo, state: this.state(repo) }))
    const grouped = groupIssues(
      states.map(({ repo, state }) => ({
        repo: { owner: repo.owner, name: repo.name },
        issues: state.issues,
        pullRequests: state.pullRequests
      })),
      project?.hiddenLabels ?? []
    )
    const fetched = states.map(({ state }) => state.fetchedAt).filter((time) => time !== null)
    return {
      projectId,
      showRepo: repos.length > 1,
      repos: states.map(({ repo, state }) => ({
        repo: `${repo.owner}/${repo.name}`,
        loading: state.inFlight !== null,
        error: state.error
      })),
      ...grouped,
      refreshedAt: fetched.length > 0 ? Math.max(...fetched) : null
    }
  }

  /**
   * Fetches every repo of the project again. A repo that is already being
   * fetched is not fetched twice: the running request is awaited instead.
   */
  async refresh(projectId: string): Promise<void> {
    const project = this.options.project(projectId)
    if (!project) return
    const fetches = project.repos.map((repo) => this.fetchRepo(projectId, repo))
    this.emit(projectId)
    await Promise.all(fetches)
    // A repo another project was already fetching emitted only to that project.
    this.emit(projectId)
  }

  private fetchRepo(projectId: string, repo: Repo): Promise<void> {
    const state = this.state(repo)
    if (state.inFlight) return state.inFlight
    const ref = { owner: repo.owner, name: repo.name }
    state.inFlight = (async () => {
      try {
        const [issues, pullRequests] = await Promise.all([
          this.options.forge.listOpenIssues(ref),
          this.options.forge.listOpenPullRequests(ref)
        ])
        Object.assign(state, { issues, pullRequests, error: null })
      } catch (error) {
        // One repo failing does not hide the others. Its last list stays.
        state.error =
          error instanceof ForgeError
            ? { kind: error.kind, message: error.message }
            : { kind: 'unknown', message: error instanceof Error ? error.message : String(error) }
      } finally {
        state.fetchedAt = (this.options.now ?? Date.now)()
        state.inFlight = null
        this.emit(projectId)
      }
    })()
    return state.inFlight
  }

  private state(repo: Repo): RepoState {
    const key = `${repo.owner}/${repo.name}`
    let state = this.repos.get(key)
    if (!state) {
      state = { issues: [], pullRequests: [], error: null, fetchedAt: null, inFlight: null }
      this.repos.set(key, state)
    }
    return state
  }

  private emit(projectId: string): void {
    if (this.options.project(projectId)) this.options.onChange(this.view(projectId))
  }
}
