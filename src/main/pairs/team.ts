// What a running team needs next, from its event log and its sessions: steps
// 2, 3 and 4 of the reconciler (docs/wiki/reconciler.md and
// docs/wiki/hand-offs.md). Pure: it takes what is known and returns what to
// do; the executor in service.ts does it.
//
// Stated by role facts and events, never by the names worker and reviewer
// (#198): the agents started when a pull request is reported are those at
// the review step; a pull request hand-off goes to each of them, and a fix
// waits for their verdicts; a verdict hand-off goes to the agent that pushed
// the head it reviewed (#216), and a hand-off to fix failed checks or a
// conflict (#88) to the agent that reported the pull request. The agents at
// the after step (#217) are started once the pull request is approved and
// signed off, and no fix goes out while one of them works. Once one of them
// has pushed, a conflict goes to whoever wrote the conflicting files (#218):
// the trial merge's files sorted into docs and code. Whose approval counts is
// read for that start; for the merge it is the gates'. A team with no agent
// at review starts nobody on its pull request, and its fixes go out at once.
// At the round limit, with a role at the before step on in the project, the
// issue goes back to a planning round (#207): the team's agent at before is
// started or brought back, and once it reports `planned` the count starts
// over and the agent that reported the pull request is told to read the
// issue again. An agent the team's lead brought back with a request (#208)
// is told the issue was sent back to it, and an agent whose question another
// answered (#209) to read the answer's message file, as more hand-offs. In a
// team with an agent at the lead step (#211), the agents at build are started
// once the lead has settled the before step. The lead is handed one line
// only, once per `failed` report of another agent of its team (#212), and
// works in no checkout, so it never holds a hand-off, a fix or a step back. A
// planning round its request began later on (#212) ends with the line to
// read the issue again for the agents at build that were at work by then,
// and the count of rounds goes on; once the round limit is reached in it, it
// ends as a round at the limit does. The lead is also told once of each
// question of another agent that goes to it (#213), as `teamQuestions` says,
// and an agent whose question it sent to planning reads the issue again when
// the planner is done, as the agents at build do. Once the after step is due
// in a led team (#219), the lead is asked with one line whether it runs, and
// the agents at after are started only when it does not decide: `afterStepCall`
// says what. Its request to start the step, or skip it, is carried out as
// every request is. An agent at build, review or after whose turn broke off
// before it reported (#518) is told once to continue, after the wait idle,
// and the team needs you if it stops again: `decideContinue` says when.

import type { PairAttention } from '../../shared/pairs'
import type { GateSwitches } from '../../shared/projects'
import { inTimeOrder, type TeamEvent } from '../events/log'
import type { TrialMerge } from '../checkouts/trial-merge'
import type { ChecksSummary } from '../forge/forge'
import type { Step } from '../roles/format'
import {
  afterStepLine,
  answerLine,
  failedLine,
  fixLine,
  handoffLine,
  plannedLine,
  questionLine,
  sentBackLine
} from '../roles/builtin'
import { afterStepCall, afterStepSource } from './after'
import { conflictSide, type ConflictSide } from './conflicts'
import { pastGrace } from './describe'
import { sameCommit } from './gates'
import { owedRedo } from './hold'
import { decideContinue } from './interrupted'
import { beforeStep } from './lead'
import { savedAnswer } from './messages'
import { decidePlanning, type PlanningStep } from './planning'
import { teamQuestions } from './questions'
import { broughtBack } from './requests'
import { NO_ROUNDS, nextRounds } from './rounds'
import { STUCK_AFTER_MS } from './stuck'

/** How many hand-offs to fix failed checks one pull request gets before the pair asks for you. */
export const CHECK_FIX_LIMIT = 3

export interface TeamAgentFacts {
  id: string
  role: string
  /**
   * Its role's step (#198): an agent at review is started on a pull request
   * and handed pushes. Null for a librarian started for a question (#220),
   * which is at no step of the issue's path.
   */
  step: Step | null
  /**
   * A librarian the lead asked a question (#220). It works in the base folder
   * and changes no files, so it holds no turn in the team's checkout.
   */
  forQuestion?: boolean
  /** Whether its role's verdict is what the Approved gate reads. */
  approvalCounts: boolean
  sessionId: string | null
  /** When its session was started, in milliseconds. */
  startedAt: number | null
  /** Its session's status as listed (null when stopped), or `unlisted`. */
  session: { status: string | null } | 'unlisted' | null
  /**
   * Since when its session has been idle, at the earliest, in milliseconds
   * (#518): when the app last saw it at work, or else first saw it in this
   * run of the app. Left out when it is not idle; for an idle one left out,
   * the wait to tell it to continue counts from the report or hand-off alone.
   */
  idleSince?: number
}

/** How verdicts are posted (docs/wiki/approval.md). */
export type ReviewIdentity =
  | { kind: 'comment' }
  | { kind: 'review-account'; account: string; tokenFile: string; tokenFileExists: boolean }

/**
 * What GitHub says about the pull request from the team's branch: its number
 * and whether it is open, null when there is none, or `unavailable` when it
 * was not looked up or the lookup failed.
 */
export type PullRequestFact = { number: number; open: boolean } | null | 'unavailable'

/** The pull request's head as GitHub last showed it, for the hand-offs that ask for a fix (#88). */
export interface PullRequestHead {
  number: number
  open: boolean
  sha: string
  /** Every check that counts on the head has finished, and at least one failed or was cancelled. */
  checksFailed: boolean
  /** GitHub says it conflicts with the default branch. */
  conflicting: boolean
}

/** Whether every check that counts has finished and at least one failed or was cancelled. */
export function checksFailedOnHead(checks: ChecksSummary | null): boolean {
  if (!checks) return false
  const failed = checks.checks.some((check) => check.bucket === 'fail' || check.bucket === 'cancel')
  return failed && !checks.checks.some((check) => check.bucket === 'pending')
}

export interface TeamState {
  branch: string
  agents: TeamAgentFacts[]
  events: TeamEvent[]
  maxRounds: number
  review: ReviewIdentity
  pullRequest: PullRequestFact
  /** False until the session list has loaded once: until then no session counts as stopped. */
  sessionsKnown: boolean
  now: number
  /** The repo's default branch, named in the conflict hand-off. */
  defaultBranch: string
  /** The pull request's head as the merge gates last read it, or null before they have. */
  head: PullRequestHead | null
  /**
   * Which merge gates the project has on, read from its settings on every run
   * (#197). With Checks off, a failed check stops no merge, so the worker is
   * not told to fix it; a conflict is still handed off.
   */
  gateSwitches: GateSwitches
  /** The project's wiki folder in the repo, such as `docs/wiki`: its files are docs (#218). */
  wikiFolder: string
  /**
   * What the trial merge of a head commit with the default branch found
   * (#218), with the commit it merged, or null before it has run.
   */
  trialMerge: ({ sha: string } & TrialMerge) | null
  /** The issue's key, which the planning round's lines name (#207). */
  issueKey: string
  /**
   * Whether the project has a role at the before step on (#207), read from
   * the roles' facts and its switches on every run, never from a name. At the
   * round limit the issue then goes back to a planning round instead of
   * needing you, also for a team that reached it before the switch.
   */
  beforeStepOn: boolean
  /**
   * While the subscription's five-hour or weekly window is used up, when it
   * resets, in milliseconds, from the usage snapshots; else null (#518). The
   * line that tells an agent to continue waits for it.
   */
  usedUpUntil: number | null
  /**
   * How long an agent may sit idle owing a report before it is told to
   * continue (#518): STUCK_AFTER_MS unless a test shortens it.
   */
  continueAfterMs?: number
}

export interface Handoff {
  /**
   * The report it passes on, as `<agent> <type> <time>`, or for a fix the app
   * asks for, `app checks-failed <pr> <sha>` or `app conflict <pr> <sha>`, or
   * for an agent brought back or answered, the request that did it,
   * `<agent> request <time>` (#208, #209), or for an agent told to continue,
   * `app continue <agent> <time>`, the time of the report or hand-off it
   * follows (#518). With `to`, it makes the hand-off unique.
   */
  source: string
  to: string
  sessionId: string
  line: string
  /**
   * For a conflict (#218): where its files are, and so which line it is. Its
   * event records it, so after a restart a conflict in both still owes the
   * redo.
   */
  conflict?: ConflictSide
  /** Why the conflicting files could not be worked out, when the worker got the usual line for that. */
  why?: string
  /** For an answer (#209): the message file the line points at. Its event records it. */
  message?: string
}

export interface TeamDecision {
  /**
   * Agents at build to start now, in a team led by an agent at the lead step
   * (#211), once the lead has settled the before step. `continued` says the
   * issue's branch had work when the team started (#64), so they carry on
   * from it.
   */
  build: { agentIds: string[]; continued: boolean } | null
  /** Agents at review to start now, and the pull request they are to review. */
  start: { agentIds: string[]; pr: number } | null
  /**
   * Agents at the after step to start now (#217), and the pull request they
   * file what the issue taught in: approved, signed off, and with nothing to
   * fix first. In a led team (#219), `undecided` is the role of the lead that
   * did not decide whether the step runs, so it runs all the same.
   */
  after: { agentIds: string[]; pr: number; undecided?: string } | null
  /** Hand-offs to type now. Each target session is idle as far as is known. */
  deliver: Handoff[]
  /**
   * The agents a hand-off waits for while their session is listed as busy
   * (#517): nothing is typed, and the executor times how long each waits
   * (`decideBusyHandoff`).
   */
  busy: string[]
  /**
   * Whether a start waits for GitHub to confirm the pull request: look it up
   * (again, when the last answer did not confirm it) and decide again.
   */
  lookUpPullRequest: boolean
  /**
   * Whether a conflict's hand-off waits for the trial merge of the head
   * (#218): run it, put it in the state and decide again.
   */
  lookUpConflict: boolean
  attention: PairAttention | null
  /** The latest pull request number reported, from accepted reports. */
  reported: number | null
  /**
   * A planning round to begin now (#207): start the team's agent at before,
   * or type the line into the idle one it has. Null when none is due.
   */
  plan: Extract<PlanningStep, { type: 'start' | 'type' }> | null
  /**
   * How far the issue's path has come, from accepted reports (#208): the
   * review step once a pull request is reported, the after step once it is
   * approved and signed off. A request cannot start a step ahead of it.
   */
  reached: { review: boolean; after: boolean }
}

type AgentEvent = Extract<TeamEvent, { kind: 'agent' }>

/** A pr-opened or pr-updated report: the head commit it named, and the agent that pushed it. */
interface Push {
  sha: string | undefined
  agent: string
}

/**
 * Whether an agent is not at work: never started, not listed, stopped or
 * idle. The team shares one checkout, in turns.
 */
function atRest(agent: TeamAgentFacts): boolean {
  return (
    agent.session === null ||
    agent.session === 'unlisted' ||
    agent.session.status === null ||
    agent.session.status === 'idle'
  )
}

/**
 * Who a verdict on this commit goes to (#216): the agent whose push report
 * named it, the later one if two did, or else the agent that pushed last.
 */
function pushedBy(pushes: Push[], sha: string | undefined): string | undefined {
  const named = pushes.findLast((push) => push.sha !== undefined && sameCommit(sha, push.sha))
  return (named ?? pushes.at(-1))?.agent
}

/**
 * The hand-off for a conflict on the head (#218), to whoever wrote the files
 * that conflict, or `look-up` while the trial merge of the head is still to
 * run. Before an agent at the after step has pushed, every conflict is in
 * code: the worker's, with no trial merge. When the files cannot be worked
 * out, the worker gets the usual line, and the hand-off says why.
 */
function conflictHandoff(
  state: Pick<TeamState, 'trialMerge' | 'wikiFolder' | 'defaultBranch'>,
  conflict: { pr: number; sha: string; worker: string; filer: string | undefined }
): Omit<Handoff, 'sessionId'> | 'look-up' {
  const { pr, sha, worker, filer } = conflict
  const usual = {
    source: `app conflict ${pr} ${sha}`,
    to: worker,
    line: fixLine('conflict', pr, state.defaultBranch),
    conflict: 'code' as const
  }
  const trial = state.trialMerge
  if (filer === undefined) return usual
  if (trial?.sha !== sha) return 'look-up'
  if ('error' in trial)
    return { ...usual, why: `The trial merge could not be done: ${trial.error}` }
  const side = conflictSide(trial.files, state.wikiFolder)
  if (side === null) {
    return { ...usual, why: 'The trial merge found no conflict, but GitHub shows one.' }
  }
  if (side === 'docs') {
    return {
      ...usual,
      to: filer,
      line: fixLine('docs-conflict', pr, state.defaultBranch),
      conflict: side
    }
  }
  if (side === 'both') {
    return { ...usual, line: fixLine('both-conflict', pr, state.defaultBranch), conflict: side }
  }
  return usual
}

/**
 * Whether the issue's branch had work when the team started (#64): its
 * `started` line says so. The agents at build then carry on from it.
 */
function branchContinued(ordered: readonly TeamEvent[]): boolean {
  const started = ordered.find((event) => event.kind === 'app' && event.line.type === 'started')
  return started?.kind === 'app' && started.line['continued'] === true
}

export function decideTeam(state: TeamState): TeamDecision {
  const ordered = inTimeOrder(state.events)
  const delivered = new Set<string>()
  /** The sources delivered, to anyone: a conflict is handed off once per head commit (#218). */
  const deliveredSources = new Set<string>()
  for (const event of ordered) {
    if (event.kind !== 'app' || event.line.type !== 'handoff-delivered') continue
    const { source, to } = event.line
    if (typeof source !== 'string' || typeof to !== 'string') continue
    delivered.add(`${source}>${to}`)
    deliveredSources.add(source)
  }
  // Who reviews (#198): started on a pull request, handed pushes, and waited for before a fix.
  const reviewers = state.agents.filter((agent) => agent.step === 'review')
  // Who files what the issue taught (#217): started on an approved, signed-off pull request.
  const filers = state.agents.filter((agent) => agent.step === 'after')
  // Who takes turns in the team's checkout: every agent but the one that
  // leads the issue (#211) and a librarian started for a question (#220),
  // which work in the base folder and change no files. So neither at work
  // holds a hand-off, a fix or a step back.
  const leads = state.agents.filter((agent) => agent.step === 'lead')
  const inTurns = state.agents.filter((agent) => agent.step !== 'lead' && !agent.forQuestion)
  // Where each question stands (#213), as describePair has it: by the report that asked it.
  const { questions } = teamQuestions({
    agents: state.agents.map((agent) => ({
      ...agent,
      session: state.sessionsKnown || agent.session === null ? agent.session : 'unknown'
    })),
    events: state.events,
    now: state.now
  })
  const questionAsked = new Map(questions.map((question) => [question.source, question]))

  // Walk the log in order: the pull request, the rounds, and the hand-offs they call for.
  let opened: AgentEvent | undefined
  let pr: number | undefined
  /** Every pr-opened or pr-updated report so far, in order. */
  const pushes: Push[] = []
  /** Each agent's latest verdict, and the commit it names. */
  const verdicts = new Map<string, { verdict: AgentEvent['line']['verdict']; sha?: string }>()
  /** Whether the agent that reported the pull request has signed off (#215). */
  let signedOff = false
  /** The rounds since the latest planned report, and the planning round that runs (#207). */
  let rounds = NO_ROUNDS
  let roundLimit = false
  /** The verdict that reached the round limit, as `<agent> verdict <time>`, and the count it reached. */
  let limitSource = ''
  let limitCount = 0
  const handoffs: Omit<Handoff, 'sessionId'>[] = []
  for (const event of ordered) {
    const before = rounds
    rounds = nextRounds(rounds, event, state.maxRounds)
    if (event.kind === 'app') {
      // An agent a request brought back (#208): told so once its session is idle.
      const sentBack = broughtBack(event.line)
      if (sentBack) {
        handoffs.push({
          source: sentBack.request,
          to: sentBack.agent,
          line: sentBackLine(state.issueKey)
        })
      }
      // An agent whose question was answered (#209): told to read the message file once idle.
      const answer = savedAnswer(event.line)
      if (answer) {
        handoffs.push({
          source: answer.request,
          to: answer.agent,
          line: answerLine(answer.fromRole, answer.message),
          message: answer.message
        })
      }
      continue
    }
    if (event.rejected !== null) continue
    const { line } = event
    const source = `${line.agent} ${line.type} ${line.time}`
    if (line.type === 'pr-opened') {
      opened ??= event
      pr = line.pr
      pushes.push({ sha: line.sha, agent: line.agent })
    } else if (line.type === 'pr-updated' && line.pr !== undefined) {
      pr = line.pr
      pushes.push({ sha: line.sha, agent: line.agent })
      if (roundLimit) continue
      // An agent started after this report reviews the new head anyway.
      const at = Date.parse(line.time)
      for (const agent of reviewers) {
        if (agent.startedAt !== null && agent.startedAt <= at) {
          handoffs.push({
            source,
            to: agent.id,
            line: handoffLine('pr-updated', line.pr, line.role)
          })
        }
      }
    } else if (line.type === 'signed-off') {
      signedOff ||= opened?.line.agent === line.agent
    } else if (line.type === 'verdict') {
      verdicts.set(line.agent, { verdict: line.verdict, sha: line.sha })
      if (roundLimit) continue
      if (line.verdict === 'request-changes' && rounds.count >= state.maxRounds) {
        roundLimit = true
        limitSource = source
        limitCount = rounds.count
        continue
      }
      // Decided from the pushes reported before it, so a later push never moves it.
      const to = pushedBy(pushes, line.sha)
      if (opened && pr !== undefined && to !== undefined) {
        handoffs.push({ source, to, line: handoffLine('verdict', pr, line.role) })
      }
    } else if (line.type === 'planned') {
      // The planning round is over (#207). At the round limit, also one a
      // request began and the limit reached (#212), the count starts over,
      // and the agent that reported the pull request reads the issue again,
      // then the review whose verdict was held back.
      roundLimit = false
      const round = before.planning
      if (round?.reason === 'round-limit' && opened && pr !== undefined) {
        handoffs.push({
          source,
          to: opened.line.agent,
          line: plannedLine(state.issueKey, line.role, pr)
        })
      } else if (round?.reason === 'request') {
        // A round a request of the lead began (#212): the agents at build
        // that were started by then read the issue again, with or without a
        // pull request. One started after it, as at the lead's first
        // decision, reads the planned issue anyway.
        const began = Date.parse(round.since)
        for (const agent of state.agents) {
          if (agent.step !== 'build' || agent.startedAt === null || agent.startedAt > began)
            continue
          handoffs.push({
            source,
            to: agent.id,
            line: plannedLine(state.issueKey, line.role, null)
          })
        }
      }
      // An agent whose question the lead sent to planning in this round
      // (#213) reads the issue again too, with the same line, once.
      for (const question of questions) {
        const sent = question.sentToPlanningAt
        if (!round || sent === null || sent < round.since || sent > line.time) continue
        if (handoffs.some((handoff) => handoff.source === source && handoff.to === question.agent))
          continue
        handoffs.push({
          source,
          to: question.agent,
          line: plannedLine(state.issueKey, line.role, null)
        })
      }
    } else if (line.type === 'needs-you') {
      // A question that goes to the lead (#213): it is told once, with
      // nothing of the question, while the question is with it.
      const question = questionAsked.get(source)
      if (question?.open && question.state === 'with-lead') {
        for (const lead of leads) {
          handoffs.push({ source, to: lead.id, line: questionLine(line.role) })
        }
      }
    } else if (line.type === 'failed' && leads.every((lead) => lead.id !== line.agent)) {
      // Another agent of a led team failed (#212): its lead is woken to
      // decide what to do, once per report. The lead's own failure wakes
      // nobody.
      for (const lead of leads) {
        handoffs.push({ source, to: lead.id, line: failedLine(line.role) })
      }
    }
  }

  // The round limit (#207): with a role at the before step on, or a planning
  // round begun already, the issue goes back to planning. The project's
  // switch as it is now decides. Otherwise it needs you, as it did before.
  const planning = roundLimit && (rounds.planning !== null || state.beforeStepOn)
  const planningStep =
    planning && opened && pr !== undefined
      ? decidePlanning({
          reason: { kind: 'round-limit', pr, rounds: limitCount },
          source: limitSource,
          issueKey: state.issueKey,
          begun: rounds.planning !== null,
          agent: state.agents.find((agent) => agent.step === 'before'),
          sessionsKnown: state.sessionsKnown,
          now: state.now
        })
      : null
  const plan = planningStep?.type === 'start' || planningStep?.type === 'type' ? planningStep : null

  // Fixes (#88): the head cannot merge, because its checks failed (with the
  // project's Checks gate on, #197) or it conflicts with the default branch.
  // Each is due once per head commit, to the agent that reported the pull
  // request, or a conflict to whoever wrote its files (#218). Only once every
  // agent at review has given its verdict on the head last handed over, and
  // no agent of the team is at work: the team shares one checkout, in turns.
  // A conflict may go to another agent than the one that reported the pull
  // request (#218), so that one must be at rest too. With nobody at review,
  // as soon as nobody works (#198). At the round limit, nothing more is
  // handed off until a planning round is over (#207).
  let checksLimit = false
  let lookUpConflict = false
  const head = state.head
  /** The head commit the latest pr-opened or pr-updated report named. */
  const pushed = pushes.at(-1)?.sha
  /** The agent at the after step that pushed to the pull request last, if one has (#218). */
  const filer = pushes.findLast((push) => filers.some((agent) => agent.id === push.agent))?.agent
  const settled =
    reviewers.every(
      (agent) =>
        pushed !== undefined && sameCommit(verdicts.get(agent.id)?.sha, pushed) && atRest(agent)
    ) && inTurns.every(atRest)
  if (opened && pr !== undefined && head?.open && head.number === pr && !roundLimit && settled) {
    const to = opened.line.agent
    // A conflict comes before failed checks on the same head, since updating the branch may fix them.
    const conflictDue = head.conflicting && !deliveredSources.has(`app conflict ${pr} ${head.sha}`)
    if (conflictDue) {
      const handoff = conflictHandoff(state, { pr, sha: head.sha, worker: to, filer })
      if (handoff === 'look-up') lookUpConflict = true
      else handoffs.push(handoff)
    }
    if (head.checksFailed && state.gateSwitches.checks && !conflictDue) {
      const source = `app checks-failed ${pr} ${head.sha}`
      const earlier = new Set(
        [...delivered]
          .map((key) => key.slice(0, key.lastIndexOf('>')))
          .filter((candidate) => candidate.startsWith(`app checks-failed ${pr} `))
      )
      if (!earlier.has(source) && earlier.size >= CHECK_FIX_LIMIT) checksLimit = true
      else handoffs.push({ source, to, line: fixLine('checks-failed', pr, state.defaultBranch) })
    }
  }

  // Whether every agent whose approval counts has approved the head last pushed.
  const approved =
    pushed !== undefined &&
    state.agents
      .filter((agent) => agent.approvalCounts)
      .every((agent) => {
        const given = verdicts.get(agent.id)
        return given?.verdict === 'approve' && sameCommit(given.sha, pushed)
      })

  // The redo (#218): after a conflict in code and in docs, once the push of
  // the agent it went to is approved (in a team where no approval counts:
  // once it has pushed), the agent at the after step that pushed last redoes
  // its changes to the docs. Once per such hand-off, with nothing to fix
  // first, nothing else to hand off and no agent at work: the team shares
  // one checkout, in turns. Owed in the order of the log, as the hold reads it.
  const owed = owedRedo(state.agents, state.events)
  if (
    owed?.pushed &&
    filer !== undefined &&
    opened &&
    pr !== undefined &&
    !roundLimit &&
    approved &&
    head?.open &&
    head.number === pr &&
    !head.checksFailed &&
    !head.conflicting &&
    inTurns.every(atRest) &&
    handoffs.every((handoff) => delivered.has(`${handoff.source}>${handoff.to}`))
  ) {
    const sha = owed.source.split(' ').at(-1)
    handoffs.push({
      source: `app docs-redo ${pr} ${sha}`,
      to: filer,
      line: fixLine('docs-redo', pr, state.defaultBranch)
    })
  }

  // The after step (#217): once every agent whose approval counts has
  // approved the head last pushed, the agent that reported the pull request
  // has signed off, the head as GitHub shows it is open with no failed check
  // and no conflict to fix first, and no agent is at work. Checks still
  // running do not hold it back. Once per pull request: an agent at after is
  // started only while it has no session. With nobody whose approval counts,
  // the sign-off is enough. In a led team (#219) the lead decides: it is
  // asked with a line, as a hand-off, and the step starts here only when it
  // does not decide. Its request starts the step itself, or skips it.
  let after: TeamDecision['after'] = null
  const filersToStart = filers.filter((agent) => agent.sessionId === null)
  const nextFiler = filersToStart[0]
  if (
    opened &&
    pr !== undefined &&
    nextFiler !== undefined &&
    !roundLimit &&
    approved &&
    signedOff &&
    head?.open &&
    head.number === pr &&
    !head.checksFailed &&
    !head.conflicting &&
    inTurns.every(atRest)
  ) {
    const agentIds = filersToStart.map((agent) => agent.id)
    const lead = leads[0]
    if (!lead) {
      after = { agentIds, pr }
    } else {
      const { sessionsKnown, now } = state
      const call = afterStepCall({ lead, events: state.events, pr, sessionsKnown, now })
      if (call === 'undecided') after = { agentIds, pr, undecided: lead.role }
      if (call === 'ask') {
        const counts = state.agents.some((agent) => agent.approvalCounts)
        const line = afterStepLine(pr, nextFiler.role, counts)
        handoffs.push({ source: afterStepSource(pr), to: lead.id, line })
      }
    }
  }

  // An agent whose turn broke off before it reported (#518): told once to
  // continue, after the wait idle, last of its hand-offs, so one due to it
  // goes first. At the round limit nothing more is handed off.
  const interrupted = roundLimit
    ? null
    : decideContinue({
        agents: state.agents,
        ordered,
        sessionsKnown: state.sessionsKnown,
        now: state.now,
        waitMs: state.continueAfterMs ?? STUCK_AFTER_MS,
        usedUpUntil: state.usedUpUntil
      })
  handoffs.push(...(interrupted?.handoffs ?? []))

  // Hand-offs: one per target per run, in order, each only once, and only into an idle session.
  const deliver: Handoff[] = []
  const busy: string[] = []
  const handled = new Set<string>()
  const stopped: TeamAgentFacts[] = []
  const gone: TeamAgentFacts[] = []
  for (const handoff of handoffs) {
    if (delivered.has(`${handoff.source}>${handoff.to}`) || handled.has(handoff.to)) continue
    handled.add(handoff.to)
    const target = state.agents.find((agent) => agent.id === handoff.to)
    if (!target?.sessionId || !state.sessionsKnown) continue
    const { session } = target
    if (session === null) continue
    if (session === 'unlisted') {
      if (pastGrace(target.startedAt, state.now)) gone.push(target)
      continue
    }
    if (session.status === null) stopped.push(target)
    else if (session.status === 'idle') deliver.push({ ...handoff, sessionId: target.sessionId })
    else if (session.status === 'busy') busy.push(target.id)
  }

  // Starting the agents at review, once a pull request is reported (#198).
  let start: TeamDecision['start'] = null
  let lookUpPullRequest = false
  let attention: PairAttention | null = null
  const toStart = reviewers.filter((agent) => agent.sessionId === null)
  if (opened && pr !== undefined && toStart.length > 0 && !roundLimit) {
    // The latest number reported: the worker may have opened another pull request since.
    const reported = pr
    const found = state.pullRequest
    if (state.review.kind === 'review-account' && !state.review.tokenFileExists) {
      attention = {
        kind: 'review-token-missing',
        message: `The review token file ${state.review.tokenFile} does not exist, so the ${toStart[0]?.role ?? 'agent'} was not started. Create it, or change the review account in Settings.`
      }
    } else if (found === 'unavailable') {
      lookUpPullRequest = true
    } else if (found === null || !found.open) {
      lookUpPullRequest = true
      attention = {
        kind: 'pull-request-mismatch',
        message: `PR #${reported} was reported, but GitHub shows no open pull request from ${state.branch}. Checking again.`
      }
    } else if (found.number !== reported) {
      lookUpPullRequest = true
      attention = {
        kind: 'pull-request-mismatch',
        message: `PR #${reported} was reported, but the open pull request from ${state.branch} is #${found.number}. Checking again.`
      }
    } else {
      start = { agentIds: toStart.map((agent) => agent.id), pr: reported }
    }
  }

  // The build step of a led team (#211): its agents at build wait until the
  // lead has settled the before step, by skipping it or by a planner that
  // has planned. Started once: only while they have no session.
  let build: TeamDecision['build'] = null
  const builders = state.agents.filter((agent) => agent.step === 'build' && !agent.sessionId)
  if (
    state.agents.some((agent) => agent.step === 'lead') &&
    builders.length > 0 &&
    beforeStep(state.events) === 'settled'
  ) {
    build = { agentIds: builders.map((agent) => agent.id), continued: branchContinued(ordered) }
  }

  if (!attention && roundLimit && !planning) {
    attention = {
      kind: 'round-limit',
      message: `Changes were requested ${limitCount} times, the most this project allows. No more hand-offs are delivered. Read the pull request and decide how to go on.`
    }
  }
  // The planning round waits for the agent at before, whose session stopped
  // or is gone: Restart brings it back (#207).
  if (!attention && (planningStep?.type === 'stopped' || planningStep?.type === 'gone')) {
    attention = {
      kind: 'session-stopped',
      message:
        planningStep.type === 'stopped'
          ? `The planning round waits for the ${planningStep.role}, but its session is stopped. Restart it to go on.`
          : `The planning round waits for the ${planningStep.role}, but its session is gone. Restart it to start it again.`
    }
  }
  if (!attention && checksLimit) {
    attention = {
      kind: 'checks-limit',
      message: `Checks failed on PR #${pr} again, after ${CHECK_FIX_LIMIT} hand-offs to fix them. No more are delivered for them. Read the checks and decide how to go on.`
    }
  }
  const roles = (agents: TeamAgentFacts[]): string =>
    [...new Set(agents.map((agent) => agent.role))].join(' and ')
  if (!attention && stopped.length > 0) {
    attention = {
      kind: 'session-stopped',
      message: `A hand-off is waiting, but the ${roles(stopped)} session is stopped. Restart it to deliver the hand-off.`
    }
  }
  if (!attention && gone.length > 0) {
    attention = {
      kind: 'session-stopped',
      message: `A hand-off is waiting, but the ${roles(gone)} session is gone, so it cannot be delivered.`
    }
  }
  if (!attention && interrupted?.attention) attention = interrupted.attention
  return {
    build,
    start,
    after,
    deliver,
    busy,
    lookUpPullRequest,
    lookUpConflict,
    attention,
    reported: pr ?? null,
    plan,
    reached: { review: opened !== undefined, after: approved && signedOff }
  }
}
