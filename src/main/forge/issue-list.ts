// The issue list of a project: docs/wiki/issue-list.md. Fetches every repo's
// open issues and pull requests through the Forge, groups them, and refreshes.

import {
  ISSUE_GROUPS,
  issueKey,
  issueUrl,
  parseIssueKey,
  STILL_OPEN_AFTER_MERGE_MS,
  type BlockerView,
  type IssueDetail,
  type IssueGroupName,
  type IssueKey,
  type IssueListView,
  type IssueRow,
  type LabelFilter
} from '../../shared/issues'
import { isActive, type PairStatus } from '../../shared/pairs'
import type { Repo } from '../../shared/projects'
import { errorMessage } from '../../shared/errors'
import { mapLimit } from '../projects/discovery'
import { parseBlockers } from './blocked-by'
import { EMPTY_LABEL_FILTER, filterIssues } from './label-filter'
import {
  ForgeError,
  OPEN_ISSUE_LIMIT,
  type Forge,
  type ForgeIssue,
  type ForgePullRequest
} from './forge'

export interface RepoIssues {
  repo: { owner: string; name: string }
  issues: ForgeIssue[]
  pullRequests: ForgePullRequest[]
  /**
   * False when `issues` may not be every open issue: the latest fetch failed,
   * has not happened yet, or was cut off. Only a complete list means a
   * missing issue is closed. Defaults to complete.
   */
  complete?: boolean
}

/** A pair as the issue list needs it. */
export interface PairOfIssue {
  id: string
  issueKey: IssueKey
  status: PairStatus
  error: string | null
  /** When it merged, or null. */
  mergedAt: number | null
  /** Its place in line while it is queued (#100), or null. */
  place: number | null
  /** When it was queued, or null. */
  queuedAt: number | null
  /** While it waits for its blockers (#117): its open blockers. Otherwise null. */
  waitsFor: string[] | null
  /** A team of one planner, from Clarify (#206). It merges nothing. */
  clarify: boolean
  /** Queued, or started, by auto queue (#430). */
  autoQueued: boolean
}

/** What is known about a blocker outside the project's repos. */
export interface BlockerState {
  state: 'open' | 'closed'
  unreadable: boolean
}

/**
 * Groups a project's open issues. Each group is sorted by number, lowest first,
 * and the same number in two repos in the order of `repos`, which is the
 * project's (#241); Queued is in line instead. Issues with a hidden label are
 * left out. An issue with an open blocker is "Blocked" (decision 5: blockers
 * lock the merge, so this wins over an open pull request). Otherwise an issue
 * that an open pull request closes is in "Has open PR", and every other one is
 * "Ready". (Running comes with pairs, and so does Queued: those in line
 * first, #100, then those waiting for their blockers, #117.)
 *
 * A blocker in one of the project's repos whose list is complete is open when
 * it is in that list. Any other blocker comes from `external`, including one in
 * a project repo whose list failed, is still loading or was cut off. One not
 * looked up yet counts as open.
 */
export function groupIssues(
  repos: RepoIssues[],
  hiddenLabels: readonly string[],
  external: ReadonlyMap<IssueKey, BlockerState> = new Map(),
  pairs: readonly PairOfIssue[] = [],
  now: number = Date.now()
): Pick<IssueListView, IssueGroupName> {
  const hidden = new Set(hiddenLabels)
  const completeRepos = completeRepoNames(repos)
  const open = new Set<IssueKey>()
  for (const { repo, issues } of repos) {
    for (const issue of issues) open.add(issueKey(repo.owner, repo.name, issue.number))
  }
  const blocker = (key: IssueKey): BlockerView => {
    const parsed = parseIssueKey(key)
    const repo = parsed ? `${parsed.owner}/${parsed.repo}` : ''
    const url = parsed ? issueUrl(repo, parsed.number) : ''
    if (completeRepos.has(repo)) {
      return { key, url, state: open.has(key) ? 'open' : 'closed', unreadable: false }
    }
    const known = external.get(key)
    return { key, url, state: known?.state ?? 'open', unreadable: known?.unreadable ?? false }
  }

  const closingPr = new Map<string, { number: number; url: string }>()
  for (const { pullRequests } of repos) {
    for (const pr of pullRequests) {
      for (const key of pr.closes) {
        if (!closingPr.has(key)) closingPr.set(key, { number: pr.number, url: pr.url })
      }
    }
  }

  const pairOf = new Map(
    pairs.map((pair) => [
      pair.issueKey,
      {
        id: pair.id,
        status: pair.status,
        error: pair.error,
        // The pull request closes it, so an issue still listed long after the merge is flagged.
        // A team that clarified it merged nothing (#206).
        stillOpenAfterMerge:
          !pair.clarify &&
          pair.mergedAt !== null &&
          now - pair.mergedAt >= STILL_OPEN_AFTER_MERGE_MS,
        place: pair.status === 'queued' ? pair.place : null,
        waitsFor: pair.status === 'queued' ? pair.waitsFor : null,
        clarify: pair.clarify,
        autoQueued: pair.autoQueued
      }
    ])
  )
  const queuedAt = new Map(pairs.map((pair) => [pair.issueKey, pair.queuedAt ?? 0]))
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
        author: issue.author,
        pullRequest: closingPr.get(key) ?? null,
        blockers: parseBlockers(issue.body, repo.owner, repo.name).map(blocker),
        pair: pairOf.get(key) ?? null,
        // Worked out with the pairs, by the issue list service (#117).
        startWhenUnblocked: null,
        // Worked out with the project's roles, by the issue list service (#206).
        clarify: null
      })
    }
  }
  // The sort is stable, so rows with the same number keep the order of the repos.
  rows.sort((a, b) => a.number - b.number)
  const isRunning = (row: IssueRow): boolean => row.pair !== null && isActive(row.pair)
  const isQueued = (row: IssueRow): boolean => row.pair?.status === 'queued'
  const isBlocked = (row: IssueRow): boolean => row.blockers.some((b) => b.state === 'open')
  const waiting = rows.filter((row) => !isRunning(row) && !isQueued(row))
  return {
    running: rows.filter(isRunning),
    // In line by place, then those waiting for their blockers by when each was queued.
    queued: rows
      .filter(isQueued)
      .sort(
        (a, b) =>
          (a.pair?.place ?? Infinity) - (b.pair?.place ?? Infinity) ||
          (queuedAt.get(a.key) ?? 0) - (queuedAt.get(b.key) ?? 0)
      ),
    ready: waiting.filter((row) => !isBlocked(row) && row.pullRequest === null),
    blocked: waiting.filter(isBlocked),
    hasOpenPr: waiting.filter((row) => !isBlocked(row) && row.pullRequest !== null)
  }
}

/**
 * Whether Clarify (#206) is on an issue's row and in its view, from whether
 * the project has a role at the before step on and the issue's team. Null
 * with no such role: the view has Talk about it instead. A team running or
 * queued on the issue disables it, with why; the row then has none.
 */
export function clarifyAction(clarifies: boolean, pair: IssueRow['pair']): IssueRow['clarify'] {
  if (!clarifies) return null
  if (pair && isActive(pair)) {
    return { allowed: false, reason: 'A team is working on this issue.' }
  }
  if (pair?.status === 'queued') {
    return { allowed: false, reason: 'This issue is queued. Remove it from the queue first.' }
  }
  return { allowed: true }
}

/**
 * Blockers that must be looked up: those in repos outside the project, and
 * those in project repos whose open-issue list is not complete.
 */
export function externalBlockers(repos: RepoIssues[], hiddenLabels: readonly string[]): IssueKey[] {
  const hidden = new Set(hiddenLabels)
  const projectRepos = completeRepoNames(repos)
  const keys = new Set<IssueKey>()
  for (const { repo, issues } of repos) {
    for (const issue of issues) {
      if (issue.labels.some((label) => hidden.has(label))) continue
      for (const key of parseBlockers(issue.body, repo.owner, repo.name)) {
        const parsed = parseIssueKey(key)
        if (parsed && !projectRepos.has(`${parsed.owner}/${parsed.repo}`)) keys.add(key)
      }
    }
  }
  return [...keys]
}

function completeRepoNames(repos: RepoIssues[]): Set<string> {
  return new Set(
    repos
      .filter(({ complete }) => complete !== false)
      .map(({ repo }) => `${repo.owner}/${repo.name}`)
  )
}

interface RepoState {
  issues: ForgeIssue[]
  pullRequests: ForgePullRequest[]
  error: { kind: ForgeError['kind']; message: string } | null
  fetchedAt: number | null
  inFlight: Promise<void> | null
  /** The latest fetch worked. `fetchedAt` is set on failures too. */
  lastFetchOk: boolean
  /** When the latest fetch that worked began, or null. Its issues were read after this. */
  okSince: number | null
}

export interface IssueListProject {
  repos: Repo[]
  hiddenLabels: string[]
  /** The window's label filter (#76). Pairs always see every issue. */
  labelFilter?: LabelFilter
  /** Whether the project's auto queue is on (#430), for the switch on the list. Left out: off. */
  autoQueue?: boolean
}

/** The groups of a project's issue list, before the label filter. */
export type IssueGroups = Pick<IssueListView, IssueGroupName>

export interface IssueListOptions {
  forge: Forge
  /** The project's repos and hidden labels, or null if the project is gone. */
  project(projectId: string): IssueListProject | null
  onChange(view: IssueListView): void
  /** The project's pairs, newest last, so each issue shows the latest. */
  pairs?(projectId: string): PairOfIssue[]
  /** The repos whose default branch failed after a merge, as `owner/name`. */
  redRepos?(projectId: string): string[]
  /**
   * Why "Start when unblocked" cannot queue a blocked issue to wait for its
   * open blockers, or null when it can (#117).
   */
  whenUnblocked?(projectId: string, issueKey: IssueKey, openBlockers: IssueKey[]): string | null
  /**
   * Whether the project has a role at the before step on, so its issues have
   * Clarify (#206). Left out: none has.
   */
  clarifies?(projectId: string): boolean
  /**
   * A refresh of the project's list ended (#430): auto queue looks at it.
   * Called once per refresh, after the window was sent the list.
   */
  onRefreshed?(projectId: string): void
  now?: () => number
}

/** How many blockers in other repos are looked up at once. */
const BLOCKER_LOOKUPS_AT_ONCE = 4

export class IssueListService {
  private readonly repos = new Map<string, RepoState>()
  private readonly blockers = new Map<IssueKey, BlockerState>()
  /** Projects whose every repo was fetched, and blockers looked up, in this run of the app. */
  private readonly loaded = new Set<string>()
  /** Per project: how many refreshes are under way. */
  private readonly refreshing = new Map<string, number>()

  constructor(private readonly options: IssueListOptions) {}

  /**
   * The project's list as last fetched, every issue in it, before the label
   * filter. Pairs and their gates read this, never the filtered view.
   */
  groups(projectId: string): IssueGroups {
    const project = this.options.project(projectId)
    const groups = groupIssues(
      this.repoIssues(project?.repos ?? []),
      project?.hiddenLabels ?? [],
      this.blockers,
      this.options.pairs?.(projectId) ?? [],
      (this.options.now ?? Date.now)()
    )
    // Clarify on every row, from the project's roles and the issue's team (#206).
    const clarifies = this.options.clarifies?.(projectId) ?? false
    const withClarify = Object.fromEntries(
      ISSUE_GROUPS.map((group) => [
        group,
        groups[group].map((row) => ({ ...row, clarify: clarifyAction(clarifies, row.pair) }))
      ])
    ) as IssueGroups
    const whenUnblocked = this.options.whenUnblocked
    if (!whenUnblocked) return withClarify
    // A blocked issue can wait for its blockers when a pair works on each (#117).
    return {
      ...withClarify,
      blocked: withClarify.blocked.map((row) => {
        const open = row.blockers.filter((b) => b.state === 'open').map((b) => b.key)
        const reason = whenUnblocked(projectId, row.key, open)
        return {
          ...row,
          startWhenUnblocked: reason === null ? { allowed: true } : { allowed: false, reason }
        }
      })
    }
  }

  /** The project's list as last fetched, narrowed by its label filter, for the window. */
  view(projectId: string): IssueListView {
    const project = this.options.project(projectId)
    const repos = project?.repos ?? []
    const states = repos.map((repo) => ({ repo, state: this.state(repo) }))
    const filtered = filterIssues(
      this.groups(projectId),
      project?.labelFilter ?? EMPTY_LABEL_FILTER
    )
    const red = new Set(this.options.redRepos?.(projectId) ?? [])
    const fetched = states.map(({ state }) => state.fetchedAt).filter((time) => time !== null)
    return {
      projectId,
      showRepo: repos.length > 1,
      repos: states.map(({ repo, state }) => ({
        repo: `${repo.owner}/${repo.name}`,
        loading: state.inFlight !== null,
        error: state.error,
        mainFailed: red.has(`${repo.owner}/${repo.name}`)
      })),
      ...filtered,
      refreshedAt: fetched.length > 0 ? Math.max(...fetched) : null,
      autoQueue: project?.autoQueue ?? false
    }
  }

  /**
   * One issue of the project's list with its description, for the issue view
   * in the middle of the window (#85). Read from the last fetch, before the
   * label filter, so a selected issue stays shown whatever the filter says.
   */
  detail(projectId: string, key: IssueKey): IssueDetail {
    const project = this.options.project(projectId)
    const parsed = parseIssueKey(key)
    const repo = project?.repos.find(
      (candidate) => candidate.owner === parsed?.owner && candidate.name === parsed.repo
    )
    const groups = this.groups(projectId)
    for (const group of ISSUE_GROUPS) {
      const row = groups[group].find((candidate) => candidate.key === key)
      if (!row || !repo) continue
      const body = this.state(repo).issues.find((issue) => issue.number === row.number)?.body
      return {
        state: 'open',
        projectId,
        key,
        showRepo: (project?.repos.length ?? 0) > 1,
        row,
        group,
        body: body ?? ''
      }
    }
    // Only a complete list means a missing issue is closed, as for blockers.
    const [listed] = repo ? this.repoIssues([repo]) : []
    const closed =
      listed?.complete === true && !listed.issues.some((issue) => issue.number === parsed?.number)
    return { state: closed ? 'closed' : 'not-listed', projectId, key }
  }

  /**
   * Fetches every repo of the project again. A repo that is already being
   * fetched is not fetched twice: the running request is awaited instead.
   */
  async refresh(projectId: string): Promise<void> {
    const project = this.options.project(projectId)
    if (!project) return
    this.refreshing.set(projectId, (this.refreshing.get(projectId) ?? 0) + 1)
    try {
      const fetches = project.repos.map((repo) => this.fetchRepo(projectId, repo))
      this.emit(projectId)
      await Promise.all(fetches)
      await this.resolveBlockers(project)
      if (project.repos.every((repo) => this.state(repo).lastFetchOk)) this.loaded.add(projectId)
    } finally {
      const left = (this.refreshing.get(projectId) ?? 1) - 1
      if (left > 0) this.refreshing.set(projectId, left)
      else this.refreshing.delete(projectId)
    }
    // Also covers a repo another project was already fetching, which emitted
    // only to that project.
    this.emit(projectId)
    this.options.onRefreshed?.(projectId)
  }

  /**
   * Whether the project's list is loaded and settled: every repo fetched and
   * the blockers looked up at least once in this run of the app, and no
   * refresh under way. A queued pair is checked against the list when its turn
   * comes (#100), and before the list is loaded every issue would seem gone.
   */
  settled(projectId: string): boolean {
    return this.loaded.has(projectId) && !this.refreshing.has(projectId)
  }

  /**
   * When the project's list was last read in full: the start of the oldest
   * fetch behind it, so every issue state in it was read after this. Null
   * until the list is loaded, and while a repo's latest fetch failed. A pair
   * waiting for a blocker whose pair merged after this keeps waiting, since
   * the merge may have closed it (#117).
   */
  listedAt(projectId: string): number | null {
    const project = this.options.project(projectId)
    if (!project || !this.loaded.has(projectId)) return null
    const since = project.repos.map((repo) => {
      const state = this.state(repo)
      return state.lastFetchOk ? state.okSince : null
    })
    if (since.some((time) => time === null)) return null
    return since.length > 0 ? Math.min(...(since as number[])) : null
  }

  // Blockers in other repos are looked up again on every refresh. One that
  // cannot be read counts as open and is marked as unreadable.
  private async resolveBlockers(project: IssueListProject): Promise<void> {
    const keys = externalBlockers(this.repoIssues(project.repos), project.hiddenLabels)
    await mapLimit(keys, BLOCKER_LOOKUPS_AT_ONCE, async (key) => {
      try {
        const state = await this.options.forge.getIssueState(key)
        this.blockers.set(key, { state, unreadable: false })
      } catch {
        this.blockers.set(key, { state: 'open', unreadable: true })
      }
    })
  }

  private repoIssues(repos: Repo[]): RepoIssues[] {
    return repos.map((repo) => {
      const state = this.state(repo)
      return {
        repo: { owner: repo.owner, name: repo.name },
        issues: state.issues,
        pullRequests: state.pullRequests,
        complete: state.lastFetchOk && state.issues.length < OPEN_ISSUE_LIMIT
      }
    })
  }

  private fetchRepo(projectId: string, repo: Repo): Promise<void> {
    const state = this.state(repo)
    if (state.inFlight) return state.inFlight
    const ref = { owner: repo.owner, name: repo.name }
    const began = (this.options.now ?? Date.now)()
    state.inFlight = (async () => {
      try {
        const [issues, pullRequests] = await Promise.all([
          this.options.forge.listOpenIssues(ref),
          this.options.forge.listOpenPullRequests(ref)
        ])
        Object.assign(state, {
          issues,
          pullRequests,
          error: null,
          lastFetchOk: true,
          okSince: began
        })
      } catch (error) {
        // One repo failing does not hide the others. Its last list stays, but no
        // longer counts as complete for reading blockers.
        state.lastFetchOk = false
        state.error =
          error instanceof ForgeError
            ? { kind: error.kind, message: error.message }
            : { kind: 'unknown', message: errorMessage(error) }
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
      state = {
        issues: [],
        pullRequests: [],
        error: null,
        fetchedAt: null,
        inFlight: null,
        lastFetchOk: false,
        okSince: null
      }
      this.repos.set(key, state)
    }
    return state
  }

  /** Sends the project's list again, for example after a pair started or stopped. */
  notify(projectId: string): void {
    this.emit(projectId)
  }

  private emit(projectId: string): void {
    if (this.options.project(projectId)) this.options.onChange(this.view(projectId))
  }
}
