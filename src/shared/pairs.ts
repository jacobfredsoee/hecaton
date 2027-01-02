// Pairs as the main process and the window both see them. The code still calls
// the agents on an issue a pair; they are a team of one to five roles (see
// docs/wiki/teams.md), and every text the window shows says "team" (#199). The
// record itself holds a list of agents, not a worker and a reviewer.

import type { Effort } from './effort'
import { issueRef } from './issues'

/**
 * queued: waits for a place under "Teams at once" (#100), or for its blockers
 * to close (#117). starting: being set up. running: working. failed: could not
 * start. stopped: stopped by you.
 */
export type PairStatus =
  'queued' | 'starting' | 'running' | 'failed' | 'stopped' | 'merged' | 'done'

/** A team at work on its issue: starting or running. */
export function isActive(pair: { status: PairStatus }): boolean {
  return pair.status === 'starting' || pair.status === 'running'
}

/**
 * Whether a team with this status is not yet cleaned up: from its start until
 * it is cleaned up after its merge, so a merged team still counts for the
 * moments before its cleanup.
 */
export function statusRuns(status: PairStatus): boolean {
  return isActive({ status }) || status === 'merged'
}

/** What became of pressing Restart on an agent whose session stopped or is gone. */
export type RestartResult =
  { restarted: true; how: 'resumed' | 'started' } | { restarted: false; reason: string }

/** What became of pressing Merge. */
export type MergeResult = { merged: true } | { merged: false; reason: string }

export interface PairAgentView {
  /** For example `worker-1`. */
  id: string
  role: string
  sessionName: string
  /** Null until the agent's session is started. */
  sessionId: string | null
  /** When the agent's session was started, in milliseconds. Null until then. */
  startedAt: number | null
  /** The model it was started on; null for your default (#39). */
  model: string | null
  /** The effort it was started at; null for your default (#103). */
  effort: Effort | null
  /**
   * For a librarian the lead asked a question (#220): the message file that
   * holds the question. Left out for every other agent.
   */
  question?: string
  /** The name it gave itself (#532). Left out until it has one. */
  ownName?: string
}

/**
 * Something about a running pair that needs you, set by the reconciler. The
 * pair keeps its place while it waits (docs/wiki/queue.md). `lead-silent`: the
 * agent that leads the issue sits idle and has not decided whether it is
 * planned first (#212). `did-not-continue`: an agent stopped before it
 * reported, and did not go on after the app told it to continue (#518).
 * `session-busy`: a hand-off has waited on a session that stays busy after
 * its agent said it rests (#517).
 */
export interface PairAttention {
  kind:
    | 'review-token-missing'
    | 'pull-request-mismatch'
    | 'round-limit'
    | 'checks-limit'
    | 'session-stopped'
    | 'session-busy'
    | 'start-failed'
    | 'cleanup-failed'
    | 'lead-silent'
    | 'did-not-continue'
  message: string
  /**
   * The agent it is about, whose terminal to open, for `did-not-continue`
   * (#518) and `session-busy` (#517).
   */
  agent?: string
}

export interface PairView {
  id: string
  issueKey: string
  /**
   * A team of one planner on its issue, started by Clarify (#206): no
   * checkout, branch or pull request. It ends when the issue is clear.
   */
  clarify: boolean
  issueNumber: number
  title: string
  /** `owner/name`. */
  repo: string
  status: PairStatus
  /** Why it failed, when it did. */
  error: string | null
  branch: string | null
  agents: PairAgentView[]
  /** What needs you about this pair, or null. */
  attention: PairAttention | null
  /** Whether the app merges it as soon as every gate is open. */
  autoMerge: boolean
  createdAt: number
  /** When it stopped, failed or merged. */
  endedAt: number | null
  /** When it was queued (#100), or null for a pair that started at once. */
  queuedAt: number | null
  /** Its place in line while it is queued, 1 being next; otherwise null. */
  place: number | null
  /**
   * While it waits for its blockers (#117), with no place in line: its open
   * blockers, as issue keys. Otherwise null.
   */
  waitsFor: string[] | null
  /** Queued, or started, by auto queue (#430), not by you. */
  autoQueued: boolean
}

export interface PairsView {
  projectId: string
  pairs: PairView[]
}

/**
 * What pressing Start gave: started, queued with its place in line (#100),
 * queued to wait for its open blockers with "Start when unblocked" (#117), or
 * why it was refused. `pairId` with a reason is the team the start made,
 * which failed: the issue says why from its record (#618).
 */
export type StartResult =
  | { started: true; pairId: string }
  | { started: false; queued: true; pairId: string; place: number; waitsFor?: undefined }
  | { started: false; queued: true; pairId: string; place: null; waitsFor: string[] }
  | { started: false; queued?: false; reason: string; pairId?: string }

/**
 * What pressing Clarify gave (#206): the team of one planner started, with
 * its session to show, or why it was refused. It is never queued. `pairId`
 * with a reason is the team it made, which failed, as for Start (#618).
 */
export type ClarifyResult =
  | { started: true; pairId: string; sessionId: string }
  | { started: false; reason: string; pairId?: string }

/** A place in line as the window says it (#100): `1st in line`, `2nd in line`, `11th in line`. */
export function placeInLine(place: number): string {
  const lastTwo = place % 100
  const suffix =
    lastTwo >= 11 && lastTwo <= 13 ? 'th' : (['th', 'st', 'nd', 'rd'][place % 10] ?? 'th')
  return `${place}${suffix} in line`
}

/** Names in a sentence: `#1`, `#1 and #2`, `#1, #2 and #3`. */
export function joinAnd(names: readonly string[]): string {
  if (names.length <= 1) return names[0] ?? ''
  return `${names.slice(0, -1).join(', ')} and ${names[names.length - 1] ?? ''}`
}

/** Words in a sentence, with "or": `a`, `a or b`, `a, b or c`. */
export function joinOr(words: readonly string[]): string {
  if (words.length <= 1) return words[0] ?? ''
  return `${words.slice(0, -1).join(', ')} or ${words[words.length - 1] ?? ''}`
}

/**
 * What "Start when unblocked" says it did (#117), with the issue's open
 * blockers: `#113 starts after #111 and #103 are closed.`
 */
export function startsAfter(issueKey: string, waitsFor: readonly string[]): string {
  const refs = waitsFor.map((key) => issueRef(key, issueKey))
  return `${issueRef(issueKey, issueKey)} starts after ${joinAnd(refs)} ${
    refs.length === 1 ? 'is' : 'are'
  } closed.`
}

/**
 * What a pair waiting for its blockers shows instead of a place in line
 * (#117): `waits for #111, #103`.
 */
export function waitsForText(issueKey: string, waitsFor: readonly string[]): string {
  return `waits for ${waitsFor.map((key) => issueRef(key, issueKey)).join(', ')}`
}

/** What pressing Remove on a queued pair gave (#100). */
export type RemoveResult = { removed: true } | { removed: false; reason: string }

/** What an agent in a pair is doing or waiting for, as its badge says it. */
export type AgentState =
  | { kind: 'working' }
  /**
   * Idle after a report of work (#518): its turn ended before it reported
   * again, such as when Claude Code lost its connection or hit the usage limit.
   */
  | { kind: 'interrupted' }
  | { kind: 'waiting'; for: string[] }
  | { kind: 'needs-you'; question: string }
  /**
   * Its question went to the role that leads the issue (#213), named in `to`:
   * `asked the taskmaster`, also once that role passed it on to you, since you
   * answer it there (#544).
   */
  | { kind: 'asked'; to: string }
  | { kind: 'permission-prompt' }
  | { kind: 'failed'; reason: string }
  | { kind: 'stopped' }
  /** The session is missing from the session list, past the grace after its start. */
  | { kind: 'vanished' }
  | { kind: 'not-started' }
  | { kind: 'idle' }
  /**
   * The pair is approved on its head commit and waits for the merge gates
   * still closed (#89): the checks, a blocking issue, the default branch.
   */
  | { kind: 'approved'; waitingFor: string[] }
  /** Approved with every gate open and auto-merge off: it waits for your click on Merge (#89). */
  | { kind: 'ready-to-merge' }
  /** The app is merging the pull request (#89). */
  | { kind: 'merging' }
  /** Merged, until the app has cleaned up and the pair is listed under Done (#89). */
  | { kind: 'merged' }

/**
 * Where a pair stands. A team with no review step (#198) goes from
 * implementing to waiting to merge once its pull request is reported, and is
 * never in review, approved or asked for changes. A team that clarifies its
 * issue (#206) is planning until its planner reports that it planned. A team
 * led by a taskmaster (#211) is deciding until its before step is settled.
 */
export type PairPhase =
  | 'deciding'
  | 'planning'
  | 'planned'
  | 'implementing'
  | 'in review'
  | 'changes requested'
  | 'approved'
  | 'waiting to merge'
  | 'ready to merge'
  | 'merging'
  | 'merged'
  | 'needs you'
  | 'permission prompt'
  | 'session gone'
  | 'failed'
  | 'round limit'

export interface TimelineEntry {
  time: string
  /** The agent's id, or null for the app's own events. */
  agent: string | null
  text: string
}

/**
 * Where a question an agent asked with `needs-you` stands (#213), as the last
 * thing that became of it: `with-lead`, with the role that leads the issue;
 * `with-librarian`, while a librarian the lead asked works on it (#220);
 * `answered` by it with a message file; `sent-to-planning` by it;
 * `passed-on` to you by it, with its note; `with-you`, as in a team with no
 * lead; `closed` when the agent that asked reported again with none of
 * these done for it but its coming to you.
 */
export type QuestionState =
  | 'with-lead'
  | 'with-librarian'
  | 'answered'
  | 'sent-to-planning'
  | 'passed-on'
  | 'with-you'
  | 'closed'

/** One question an agent of a team asked (#213), with where it stands. */
export interface TeamQuestion {
  /** The agent that asked, and its role. */
  agent: string
  role: string
  /** When it asked: the time of its `needs-you` report, which names the question. */
  time: string
  text: string
  /** Until the agent that asked reports again. */
  open: boolean
  /**
   * Whether it holds the team back: its phase, and auto-merge. Every open
   * question does, but the lead's own not once the before step is settled
   * (#507), as a failed lead does not (#211): it is still with you.
   */
  holds: boolean
  state: QuestionState
  /** Where it stands as the Questions list says it: `with the taskmaster`, `passed to you`. */
  label: string
  /** The role that leads the issue, when the question went to it; null when it came to you. */
  lead: string | null
  /**
   * What is said under it, in full, as plain text: the lead's answer or its
   * note, by its role; or with no role, why it came to you: "The taskmaster
   * did not answer."
   */
  note: { role: string | null; text: string } | null
  /**
   * The answer of a librarian the lead asked about it (#220), in full, as
   * plain text, by its role. Left out when none answered.
   */
  lookedUp?: { role: string; text: string }
}

/** Where a pair stands, from its event log and its sessions. */
export interface PairDescription {
  phase: PairPhase
  /**
   * Where the pair stands in a few words, as the strip shows it: the phase,
   * and once the pair is approved, the same words as its agents' badges, for
   * example `approved, waiting for checks` (#89). For a team with no review
   * step, once its gates are read: `waiting for checks` (#198).
   */
  label: string
  agents: { id: string; role: string; state: AgentState; label: string }[]
  /** Every question its agents asked, the newest first, also once closed (#213). */
  questions: TeamQuestion[]
  pullRequest: number | null
  /** Its round of requested changes; null for a team with no review step, which has no rounds (#198). */
  round: { current: number; max: number } | null
  timeline: TimelineEntry[]
  /** Reports ignored because of a wrong token, an unknown agent or a type the role may not send. */
  rejected: number
}

/**
 * The merge gates (docs/wiki/merge-gates.md). `conflicts` stands in for
 * `checks` when a project has its Checks gate off (#197): what only GitHub
 * decides still stops a merge.
 */
export type GateName = 'approved' | 'checks' | 'conflicts' | 'blockers' | 'main-healthy'

/**
 * One of the merge gates a project has on (docs/wiki/merge-gates.md), open or
 * closed, with why.
 */
export interface Gate {
  name: GateName
  /** What the window shows, for example `Approved`. */
  label: string
  open: boolean
  /** One line saying why it is open or closed. */
  reason: string
  /**
   * Set when it is closed only until something already under way settles it:
   * checks or the default branch's run still running, GitHub still working out
   * conflicts, or every open blocker being worked on by a running pair (#88).
   */
  inProgress?: true
  /** The default branch's latest run on GitHub, for the Main healthy gate. */
  link?: string
  /**
   * For a closed gate: what an approved pair waits for, as its badges name it
   * after "waiting for" (#89). For example `checks`, `#12` or `main`.
   */
  waitingFor?: string[]
}

/**
 * The merge waiting for the after step (#217): from Start until each agent at
 * that step has reported its push or that it found nothing to file. Not a
 * gate: it has no switch of its own, since the role's switch at Start decides
 * whether a team has the step.
 */
export interface MergeHold {
  /** The role it waits for, as the badges name it after "waiting for": `librarian`. */
  role: string
  /** What the strip says next to Merge: `Waiting for the librarian.` */
  reason: string
}

/**
 * A pair whose pull request cannot merge while every agent is idle and nobody
 * acts on it (#88): the gate that holds it, with its reason, or the after
 * step's hold (#217), which the stuck rule reads like a closed gate.
 */
export interface PairStuck {
  gate: GateName | 'after-step'
  label: string
  reason: string
  /** Since when nobody has acted on it, in milliseconds. */
  since: number
  /** For the Main healthy gate: the failed run on the default branch, when known. */
  link?: string
}

/** A pair's pull request as the strip shows it, with the merge gates. */
export interface MergeView {
  pullRequest: {
    number: number
    url: string
    /**
     * passed, failed, running or none, as GitHub reports the checks that
     * count. Left out when the project's Checks gate is off and they are not
     * read (#197).
     */
    checks?: 'passed' | 'failed' | 'running' | 'none' | 'unknown'
    conflicts: 'none' | 'conflicting' | 'unknown'
  } | null
  /** The gates the project has on, in order (#197): a gate that is off is not in the list. */
  gates: Gate[]
  /** Set while the merge waits for the after step (#217), for the button and auto-merge alike. */
  hold?: MergeHold
  /** Why the last automatic merge did not go through, when GitHub refused it. */
  autoMergeProblem?: string
  /** Set while the app is merging the pull request, from the button or auto-merge (#89). */
  merging?: true
  /** Set while the pair is stuck (#88). */
  stuck?: PairStuck
}
