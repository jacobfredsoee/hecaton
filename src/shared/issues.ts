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

/** The web address of a pull request. The one place that writes GitHub's host and its pages. */
export function pullRequestUrl(repo: string, number: number): string {
  return `https://github.com/${repo}/pull/${number}`
}

/** The web address of an issue, as `pullRequestUrl` is of a pull request. */
export function issueUrl(repo: string, number: number): string {
  return `https://github.com/${repo}/issues/${number}`
}

/**
 * An issue as text next to another issue `from`: `#12` in the same repo, and
 * `owner/name#12` in another.
 */
export function issueRef(key: IssueKey, from: IssueKey): string {
  const parsed = parseIssueKey(from)
  const repo = parsed ? `${parsed.owner}/${parsed.repo}#` : null
  return repo !== null && key.startsWith(repo) ? `#${key.slice(repo.length)}` : key
}

/**
 * How long after a merge an issue that is still open gets flagged
 * (docs/wiki/merging.md). GitHub closes the issue that "Closes #N" names a
 * little after the merge, so a pair waiting for it waits this long before
 * leaving (#117).
 */
export const STILL_OPEN_AFTER_MERGE_MS = 5 * 60_000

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
  /**
   * The login of who opened it, or empty when GitHub gave none. Auto queue
   * (#430) queues an issue only when its author can push to the repo.
   */
  author: string
  /** The open pull request that closes it, if any. */
  pullRequest: { number: number; url: string } | null
  /** From the "Blocked by" lines in its body. */
  blockers: BlockerView[]
  /** The pair working on it or waiting to, or the last one, if it failed or was stopped. */
  pair: {
    id: string
    status: PairStatus
    error: string | null
    /** Merged a while ago, yet the issue is still open (docs/wiki/merging.md). */
    stillOpenAfterMerge: boolean
    /** Its place in line while it is queued, 1 being next (#100); otherwise null. */
    place: number | null
    /** While it waits for its blockers (#117), with no place in line: its open blockers. Otherwise null. */
    waitsFor: string[] | null
    /** A team of one planner, from Clarify (#206): the row says "Clarifying" while it runs. */
    clarify: boolean
    /** Queued, or started, by auto queue (#430): the row under Queued says "auto". */
    autoQueued: boolean
  } | null
  /**
   * For a blocked issue (#117): whether "Start when unblocked" can queue it,
   * and if not, why, naming the open blockers no pair works on. Null for an
   * issue that is not blocked.
   */
  startWhenUnblocked: { allowed: true } | { allowed: false; reason: string } | null
  /**
   * Clarify (#206), in a project that has a role at the before step on:
   * whether it can start the planner on this issue, and if not, why: a team
   * runs on it, or it is queued. Null in a project with no such role, where
   * the issue view has Talk about it instead.
   */
  clarify: { allowed: true } | { allowed: false; reason: string } | null
}

export type ForgeErrorKind =
  'not-installed' | 'not-signed-in' | 'no-access' | 'rate-limited' | 'network' | 'unknown'

/** One repo's part of the list: loading, or failed with a reason. */
export interface RepoIssuesStatus {
  repo: string
  loading: boolean
  error: { kind: ForgeErrorKind; message: string } | null
  /**
   * Its default branch failed after a merge, and no later run has passed
   * (docs/wiki/merging.md).
   */
  mainFailed: boolean
}

import type { PairStatus } from './pairs'

/**
 * A project's label filter on its issue list (#76). An issue is shown when it
 * carries every "only" label and none of the "hide" labels. Each list keeps
 * the order the labels were added in.
 */
export interface LabelFilter {
  only: string[]
  hide: string[]
}

/** Where a label stands in the filter. */
export type LabelState = 'off' | 'only' | 'hide'

/** A label the filter can be set on: one on the listed issues, or one already in the filter. */
export interface LabelChoice {
  name: string
  /** How many listed open issues carry it, before the label filter. */
  count: number
  state: LabelState
}

export interface IssueListView {
  projectId: string
  /** True when the project has more than one repo, so rows show their repo. */
  showRepo: boolean
  repos: RepoIssuesStatus[]
  /** A pair is working on it (docs/wiki/issue-list.md). */
  running: IssueRow[]
  /**
   * A pair waits its turn for it, in line, the next one first (#100), then
   * those waiting for their blockers (#117).
   */
  queued: IssueRow[]
  ready: IssueRow[]
  /** At least one blocker is open. */
  blocked: IssueRow[]
  hasOpenPr: IssueRow[]
  /**
   * The project's label filter. The groups above hold only what it shows;
   * Running and Queued are never filtered.
   */
  filter: LabelFilter
  /** Every label on the listed open issues and every label in the filter, by name. */
  labels: LabelChoice[]
  /** How many issues the label filter leaves out. */
  filteredOut: number
  /** When the list was last fetched, in ms since the epoch. Null before the first fetch. */
  refreshedAt: number | null
  /** Whether the project's auto queue is on (#430), for the switch at the top of the list. */
  autoQueue: boolean
}

/** The groups of the issue list (docs/wiki/issue-list.md), as `IssueListView` names them, in the order the list shows them. */
export const ISSUE_GROUPS = ['running', 'queued', 'ready', 'blocked', 'hasOpenPr'] as const
export type IssueGroupName = (typeof ISSUE_GROUPS)[number]

/** The rows of every group, group by group in the list's order. */
export function issueRows(groups: Pick<IssueListView, IssueGroupName>): IssueRow[] {
  return ISSUE_GROUPS.flatMap((group) => groups[group])
}

/**
 * The issue shown in the middle of the window (#85), as the main process last
 * fetched it. The window asks for it when an issue is selected and again each
 * time the list changes, and keeps no copy beyond what it shows.
 *
 * `closed`: its repo's list is complete and it is not in it any more.
 * `not-listed`: it is not in the list for another reason, such as a label the
 * project hides, or a list that is cut off.
 */
export type IssueDetail =
  | {
      state: 'open'
      projectId: string
      key: IssueKey
      /** True when the project has more than one repo, so the view names the repo. */
      showRepo: boolean
      row: IssueRow
      /** Its group, before the label filter: a selected issue stays shown whatever the filter says. */
      group: IssueGroupName
      /** The description, as GitHub-flavoured Markdown. Text from GitHub, not trusted. */
      body: string
    }
  | { state: 'closed' | 'not-listed'; projectId: string; key: IssueKey }
