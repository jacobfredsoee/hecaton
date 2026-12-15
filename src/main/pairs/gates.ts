// The merge gates: docs/wiki/merge-gates.md. Pure: it takes what GitHub and the
// team's log say and returns each gate the project has on, open or closed,
// with a one-line reason. A gate switched off is left out (#197); with Checks
// off, Conflicts stands in its place, since GitHub still refuses a conflict.
// It works over the team's agents and their roles' facts: the Approved gate
// needs every role whose approval counts, never a role by name.

import { whoApproves } from '../../shared/approval'
import type { Gate } from '../../shared/pairs'
import type { BlockerView } from '../../shared/issues'
import type { GateSwitches } from '../../shared/projects'
import type { TeamEvent } from '../events/log'
import type { ChecksSummary, Pipeline, PullRequestInfo, Review } from '../forge/forge'

export interface GatesInput {
  /**
   * The pair's pull request as GitHub has it; `unreadable` with its number when
   * GitHub could not be asked; null when none is reported yet.
   */
  pullRequest: PullRequestInfo | { number: number; unreadable: true } | null
  /** Null when they could not be read. */
  checks: ChecksSummary | null
  /** The pull request's reviews. Null when they could not be read. Only read with a review account. */
  reviews: Review[] | null
  events: TeamEvent[]
  agents: { id: string; role: string; approvalCounts: boolean }[]
  /** How approvals are given (docs/wiki/approval.md). */
  review: { kind: 'comment' } | { kind: 'review-account'; account: string }
  /** The issue's "Blocked by" issues. Null when the issue is not in the issue list. */
  blockers: BlockerView[] | null
  /**
   * When the app first saw the pull request's current head commit, in
   * milliseconds, and the time now. With no checks at all, the Checks gate
   * waits five minutes from then for CI to register (decided on #20).
   */
  headSeenAt: number | null
  now: number
  /** The default branch's latest pipeline. Null when it could not be read. */
  pipeline: Pipeline | null
  defaultBranch: string
  /** The issues a running pair of the project works on, by key: a blocker among them is in hand (#88). */
  activeIssues?: ReadonlySet<string>
  /** `owner/name` of the pair's repo: its own blockers are named by number alone (#89). */
  repo?: string
  /** Which gates the project has on (#197). */
  switches: GateSwitches
}

const NO_PULL_REQUEST = 'No pull request yet.'

/** A page on GitHub, the only kind of link a gate offers. */
const GITHUB_URL = /^https:\/\/github\.com\/[^\s]*$/

/** The Approved gate of a team where nobody gives approvals, with the gate on (#197). */
export const YOUR_CLICK =
  'Nobody in this team gives approvals. Your click on Merge is the approval.'

/** How long a head commit with no checks at all waits for CI to register. */
export const NO_CHECKS_WAIT_MS = 5 * 60_000

/** A time of day as the reasons show it, for example 18:42. */
export function clockTime(ms: number): string {
  const date = new Date(ms)
  return `${String(date.getHours()).padStart(2, '0')}:${String(date.getMinutes()).padStart(2, '0')}`
}

/** Why a gate that needs the pull request is closed when it is not there to read, or null. */
function missing(pullRequest: GatesInput['pullRequest']): string | null {
  if (pullRequest === null) return NO_PULL_REQUEST
  if ('unreadable' in pullRequest) return `PR #${pullRequest.number} could not be read.`
  return null
}

export function computeGates(input: GatesInput): Gate[] {
  const { switches } = input
  const approver = whoApproves({
    approvedGate: switches.approved,
    approvers: input.agents.filter((agent) => agent.approvalCounts).length
  })
  const gates: Gate[] = []
  if (approver === 'team') gates.push(approved(input))
  // Pressing Merge is the approval, so the button is not held back by it.
  if (approver === 'you') gates.push(gate('approved', 'Approved', true, YOUR_CLICK))
  gates.push(switches.checks ? checks(input) : conflicts(input))
  if (switches.blockers) gates.push(blockers(input))
  if (switches.mainHealthy) gates.push(mainHealthy(input))
  return gates
}

function gate(name: Gate['name'], label: string, open: boolean, reason: string): Gate {
  return { name, label, open, reason }
}

/** A closed gate that something already under way will settle (#88). */
function inProgress(closed: Gate): Gate {
  return { ...closed, inProgress: true }
}

function short(sha: string): string {
  return sha.slice(0, 7)
}

/** Whether a reported commit is the head commit: the same, or a prefix of at least 7 characters. */
export function sameCommit(reported: string | undefined, head: string): boolean {
  if (!reported) return false
  const a = reported.toLowerCase()
  const b = head.toLowerCase()
  return a.length >= 7 && b.length >= 7 && (a.startsWith(b) || b.startsWith(a))
}

function approved({ pullRequest, reviews, events, agents, review }: GatesInput): Gate {
  const closed = (reason: string): Gate => gate('approved', 'Approved', false, reason)
  const absent = missing(pullRequest)
  if (absent !== null || pullRequest === null || 'unreadable' in pullRequest) {
    return closed(absent ?? NO_PULL_REQUEST)
  }
  const head = pullRequest.headSha

  if (review.kind === 'review-account') {
    if (reviews === null) return closed('The reviews could not be read.')
    // Comments do not change a review decision; approvals and change requests do.
    const latest = reviews
      .filter(
        (candidate) =>
          candidate.author.toLowerCase() === review.account.toLowerCase() &&
          (candidate.state === 'APPROVED' || candidate.state === 'CHANGES_REQUESTED')
      )
      .sort((a, b) => a.submittedAt.localeCompare(b.submittedAt))
      .at(-1)
    if (!latest) return closed(`No review from ${review.account} yet.`)
    if (latest.state === 'CHANGES_REQUESTED') return closed(`${review.account} requested changes.`)
    if (!sameCommit(latest.commit, head)) {
      return closed(
        `${review.account} approved an older commit (${short(latest.commit)}), not the head (${short(head)}).`
      )
    }
    return gate('approved', 'Approved', true, `Approved by ${review.account} on the head commit.`)
  }

  const approvers = agents.filter((agent) => agent.approvalCounts)
  if (approvers.length === 0) return closed('No one in this team gives approvals.')
  const ordered = events
    .map((event, index) => ({ event, index }))
    .sort((a, b) => a.event.line.time.localeCompare(b.event.line.time) || a.index - b.index)
    .map(({ event }) => event)
  for (const agent of approvers) {
    // Only accepted reports count: one with a wrong token is ignored.
    const verdict = ordered
      .filter(
        (event): event is Extract<TeamEvent, { kind: 'agent' }> =>
          event.kind === 'agent' &&
          event.rejected === null &&
          event.line.agent === agent.id &&
          event.line.type === 'verdict'
      )
      .at(-1)
    if (!verdict) return closed(`No verdict from the ${agent.role} yet.`)
    if (verdict.line.verdict !== 'approve') return closed(`The ${agent.role} requested changes.`)
    if (!sameCommit(verdict.line.sha, head)) {
      return closed(
        `The ${agent.role} approved an older commit (${short(verdict.line.sha ?? '')}), not the head (${short(head)}).`
      )
    }
  }
  const roles = [...new Set(approvers.map((agent) => agent.role))].join(' and ')
  return gate('approved', 'Approved', true, `Approved by the ${roles} on the head commit.`)
}

/**
 * Why GitHub would refuse to merge the pull request whatever its checks say,
 * or null: it is not there to read, not open, or a draft.
 */
function refusedByGitHub(pullRequest: GatesInput['pullRequest']): string | null {
  const absent = missing(pullRequest)
  if (absent !== null || pullRequest === null || 'unreadable' in pullRequest) {
    return absent ?? NO_PULL_REQUEST
  }
  if (pullRequest.state !== 'open') return `PR #${pullRequest.number} is ${pullRequest.state}.`
  // GitHub does not merge a draft.
  if (pullRequest.draft) return `PR #${pullRequest.number} is a draft.`
  return null
}

const HAS_CONFLICTS = 'The pull request has conflicts.'
const CONFLICTS_UNKNOWN = 'GitHub is still working out whether the pull request has conflicts.'

function checks({ pullRequest, checks: summary, headSeenAt, now }: GatesInput): Gate {
  const closed = (reason: string): Gate => ({
    ...gate('checks', 'Checks', false, reason),
    waitingFor: ['checks']
  })
  const refused = refusedByGitHub(pullRequest)
  if (refused !== null || pullRequest === null || 'unreadable' in pullRequest) {
    return closed(refused ?? NO_PULL_REQUEST)
  }
  if (summary === null) return closed('The checks could not be read.')
  const which = summary.requiredOnly ? 'required checks' : 'checks'
  const names = (buckets: string[]): string =>
    summary.checks
      .filter((check) => buckets.includes(check.bucket))
      .map((check) => check.name)
      .join(', ')
  if (summary.summary === 'failed') {
    const failed = closed(`Failed: ${names(['fail', 'cancel'])}.`)
    // Some may still be running; once they finish, the worker is told.
    return summary.checks.some((check) => check.bucket === 'pending') ? inProgress(failed) : failed
  }
  if (summary.summary === 'running') {
    return inProgress(closed(`Still running: ${names(['pending'])}.`))
  }
  // Right after a push GitHub may not have registered the runs yet, so no
  // checks at all counts as running for five minutes from when the app first
  // saw the head commit, not from the commit's own date; then as passed.
  if (summary.summary === 'none') {
    const until = (headSeenAt ?? now) + NO_CHECKS_WAIT_MS
    if (now < until) {
      return inProgress(
        closed(`No checks have reported on the head commit yet. Waiting until ${clockTime(until)}.`)
      )
    }
  }
  if (pullRequest.conflicts === 'conflicting') return closed(HAS_CONFLICTS)
  if (pullRequest.conflicts === 'unknown') return inProgress(closed(CONFLICTS_UNKNOWN))
  if (summary.summary === 'none') {
    return gate(
      'checks',
      'Checks',
      true,
      'No checks ran on the head commit, so there is nothing to wait for.'
    )
  }
  const count = summary.checks.length
  return gate(
    'checks',
    'Checks',
    true,
    `${count === 1 ? `The one ${which.replace('checks', 'check')}` : `All ${count} ${which}`} passed, and there are no conflicts.`
  )
}

/**
 * In place of Checks when the project has that gate off (#197): checks are not
 * read and not waited for, but what only GitHub decides still stops a merge.
 */
function conflicts({ pullRequest, defaultBranch }: GatesInput): Gate {
  const closed = (reason: string): Gate => ({
    ...gate('conflicts', 'Conflicts', false, reason),
    waitingFor: ['conflicts']
  })
  const refused = refusedByGitHub(pullRequest)
  if (refused !== null || pullRequest === null || 'unreadable' in pullRequest) {
    return closed(refused ?? NO_PULL_REQUEST)
  }
  if (pullRequest.conflicts === 'conflicting') return closed(HAS_CONFLICTS)
  if (pullRequest.conflicts === 'unknown') return inProgress(closed(CONFLICTS_UNKNOWN))
  return gate('conflicts', 'Conflicts', true, `No conflicts with ${defaultBranch}.`)
}

function blockers({ blockers: list, activeIssues, repo }: GatesInput): Gate {
  if (list === null) {
    return {
      ...gate(
        'blockers',
        'Blockers',
        false,
        'The issue is not in the issue list, so its blockers are not known.'
      ),
      waitingFor: ['blockers']
    }
  }
  const open = list.filter((blocker) => blocker.state !== 'closed' || blocker.unreadable)
  if (open.length > 0) {
    const named = open
      .map((blocker) => `${blocker.key}${blocker.unreadable ? ' (cannot be read)' : ' (open)'}`)
      .join(', ')
    const closed: Gate = {
      ...gate('blockers', 'Blockers', false, `Blocked by ${named}.`),
      // The pair's own repo's issues by number, others by their full key.
      waitingFor: open.map((blocker) =>
        repo !== undefined && blocker.key.startsWith(`${repo}#`)
          ? blocker.key.slice(repo.length)
          : blocker.key
      )
    }
    // A running pair works on every one of them: someone is acting on it.
    const inHand = open.every((blocker) => !blocker.unreadable && activeIssues?.has(blocker.key))
    return inHand ? inProgress(closed) : closed
  }
  return gate(
    'blockers',
    'Blockers',
    true,
    list.length === 0 ? 'Not blocked by any issue.' : 'Every issue it is blocked by is closed.'
  )
}

function mainHealthy({ pipeline, defaultBranch }: GatesInput): Gate {
  const label = 'Main healthy'
  // The run's page on GitHub, and nothing else, is offered as a link.
  const link = pipeline?.url && GITHUB_URL.test(pipeline.url) ? { link: pipeline.url } : {}
  const closed = (reason: string): Gate => ({
    ...gate('main-healthy', label, false, reason),
    waitingFor: [defaultBranch]
  })
  if (pipeline === null) return closed(`The latest run on ${defaultBranch} could not be read.`)
  switch (pipeline.status) {
    case 'failed':
      return { ...closed(`The latest run on ${defaultBranch} failed.`), ...link }
    case 'running':
      return {
        ...inProgress(closed(`The latest run on ${defaultBranch} is still running.`)),
        ...link
      }
    case 'passed':
      return gate('main-healthy', label, true, `The latest run on ${defaultBranch} passed.`)
    case 'none':
      return gate('main-healthy', label, true, `${defaultBranch} has no pipeline runs.`)
  }
}
