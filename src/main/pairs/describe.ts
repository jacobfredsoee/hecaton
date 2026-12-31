// Where a pair stands: a pure function over its event log and its sessions, and
// once it is approved, its merge gates (docs/wiki/reconciler.md,
// docs/wiki/round-limit.md, docs/wiki/event-log.md, docs/wiki/badges.md, and
// decision 8). Built over the team's list of agents, however many there are,
// and worded from roles and their steps, never from names. A team with no agent
// at the review step (#198) is never in review or approved: once its pull
// request is reported, it waits for its merge gates. A team with an agent at
// before and none at build clarifies its issue (#206): it plans, has no pull
// request and no rounds, and is planned once its planner says so. In a team
// with an agent at the after step (#217), the badges also wait for it until it
// has reported its push or that it found nothing to file. A team that builds is
// planning too while a planning round runs at its round limit (#207), and its
// other agents wait for the planner. A team led by an agent at the lead step
// (#211) is deciding until its lead has settled the before step, and planning
// while a planner it brought in plans, at the start or later on (#212), as at
// the round limit. The lead's badge never says "waiting for": it waits for
// nobody, and once the before step is settled the team never waits for it. A
// question with the lead (#213) says "asked the taskmaster" on the badge of the
// agent that asked, also while a librarian the lead asked works on it (#220),
// and needs you only once it comes to you. One the lead passes on needs you on
// the lead, where you answer it, while the lead can act (#544), and its asker
// still says "asked the taskmaster". Every question is listed with where it
// stands, and an open one holds auto-merge back wherever it is, but the lead's
// own once the before step is settled (#507): it needs you on the lead's
// badge, and holds nothing.
// An agent at build, review or after that is idle after a report of work says
// "interrupted" (#518): its turn ended before it reported again.

import {
  joinAnd,
  type AgentState,
  type Gate,
  type MergeHold,
  type PairDescription,
  type PairPhase,
  type QuestionState,
  type TeamQuestion,
  type TimelineEntry
} from '../../shared/pairs'
import { requestAnswerText, type AppEventLine } from '../../shared/events'
import { choiceText } from '../../shared/models'
import { inTimeOrder, type TeamEvent } from '../events/log'
import type { Step } from '../roles/format'
import { isContinueSource, owesReports, WORKING } from './interrupted'
import { nextBeforeStep, type BeforeStep } from './lead'
import { teamQuestions } from './questions'
import { NO_ROUNDS, nextRounds } from './rounds'

/**
 * How long a session may be missing from the session list after it was
 * started before it counts as gone. A session just started can take a poll or
 * two to be listed (see docs/wiki/claude-code-sessions.md); since the list
 * includes stopped sessions, one missing for longer was removed or has died.
 */
export const UNLISTED_GRACE_MS = 45_000

/**
 * Whether a session missing from the session list counts as gone: it has
 * been missing for the whole grace since its start, or it has no start time.
 * Before that it counts as just started.
 */
export function pastGrace(startedAt: number | null, now: number): boolean {
  return startedAt === null || now - startedAt >= UNLISTED_GRACE_MS
}

export interface DescribeAgent {
  id: string
  role: string
  /** Its role's step (#198). A team with no agent at review has no review step. */
  step: Step | null
  /**
   * The agent's session as the session list reports it; `unlisted` when it was
   * started but is not in the list; `unknown` while the list has not loaded
   * yet; null when it was never started.
   */
  session: { status: string | null; waitingFor: string | null } | 'unlisted' | 'unknown' | null
  /** When the session was started, in milliseconds. */
  startedAt: number | null
}

/** A running pair's way to a merge, for the badges once it is approved (#89). */
export interface DescribeMerge {
  /** Its merge gates as last gathered, or null before they are. */
  gates: Gate[] | null
  /** Whether the app merges it as soon as every gate is open. */
  autoMerge: boolean
  /** Something the reconciler found needs you, which holds auto-merge back. */
  held: boolean
  /** Whether the app is merging it right now, from the button or auto-merge. */
  merging: boolean
  /** Whether it is merged, and waits for its clean-up. */
  merged: boolean
  /** What holds the merge back for the after step (#217), or null. */
  hold?: MergeHold | null
}

export interface DescribeInput {
  agents: DescribeAgent[]
  events: TeamEvent[]
  maxRounds: number
  /** The time now, in milliseconds. */
  now: number
  /**
   * The pair's merge gates and switch, for a running or merged pair. Without
   * them, an approved pair's badges keep their usual wording.
   */
  merge?: DescribeMerge | null
  /**
   * Whether the project has a role at the before step on (#207). At the
   * round limit the team is then planning, not at the limit, also before the
   * planning round has begun.
   */
  beforeStepOn?: boolean
  /**
   * How long the lead may sit idle after the line about a question before
   * the question comes to you (#213): SILENT_AFTER_MS unless a test
   * shortens it.
   */
  questionWaitMs?: number
}

/**
 * What an approved pair's badges say instead of "waiting for" the other agent
 * (#89), and those of a team with no review step once its pull request is
 * reported (#198): "waiting for" its closed gates.
 */
type MergeStage = Extract<
  AgentState,
  { kind: 'approved' | 'waiting' | 'ready-to-merge' | 'merging' | 'merged' }
>

const STAGE_PHASE: Record<MergeStage['kind'], PairPhase> = {
  approved: 'approved',
  waiting: 'waiting to merge',
  'ready-to-merge': 'ready to merge',
  merging: 'merging',
  merged: 'merged'
}

/** Badges that give way to the pair's own state once it is approved. */
const QUIET = new Set<AgentState['kind']>(['waiting', 'idle'])

const HANDOFF = new Set(['pr-opened', 'pr-updated', 'verdict'])
/** Reports after which an agent waits for another. */
const WAITS = new Set(['waiting', ...HANDOFF])

export function describePair({
  agents,
  events,
  maxRounds,
  now,
  merge = null,
  beforeStepOn = false,
  questionWaitMs
}: DescribeInput): PairDescription {
  const ordered = inTimeOrder(events)
  const accepted = ordered.filter((event) => event.kind === 'app' || event.rejected === null)
  const rejected = ordered.length - accepted.length

  // Who each agent waits for, by step (#198): an agent at review waits for
  // the role that pushed last, the roles at build before anyone has, and the
  // others for the roles at review. With nobody at review, there is no review
  // step: no rounds, and no one to wait for.
  const rolesAt = (step: Step): string[] => [
    ...new Set(agents.filter((agent) => agent.step === step).map((agent) => agent.role))
  ]
  const review = agents.some((agent) => agent.step === 'review')
  // A planner alone on its issue, from Clarify (#206): nobody builds, so no pull request.
  const plans =
    agents.some((agent) => agent.step === 'before') &&
    !agents.some((agent) => agent.step === 'build')
  let planned = false
  /** The role of the agent that pushed the head last, once one has (#217). */
  let pushedBy: string | null = null
  const waitsFor = (agent: DescribeAgent): string[] =>
    agent.step === 'review' ? (pushedBy ? [pushedBy] : rolesAt('build')) : rolesAt('review')
  // The agents that lead the issue (#211). A led team waits for its before step.
  const leads = new Set(agents.filter((agent) => agent.step === 'lead').map((agent) => agent.id))
  let before: BeforeStep = 'deciding'

  let pullRequest: number | null = null
  /** The rounds since the latest planned report, as decideTeam counts them (#207). */
  let rounds = NO_ROUNDS
  let lastVerdict: 'approve' | 'request-changes' | null = null
  let reviewedSinceUpdate = false
  const lastByAgent = new Map<string, TeamEvent & { kind: 'agent' }>()
  /** Agents handed something by the app since their last report. */
  const handedOff = new Set<string>()
  const timeline: TimelineEntry[] = []

  for (const event of accepted) {
    rounds = nextRounds(rounds, event, maxRounds)
    before = nextBeforeStep(before, event)
    if (event.kind === 'app') {
      const { to, agent } = event.line
      if (event.line.type === 'handoff-delivered' && typeof to === 'string') handedOff.add(to)
      // An edit the guard refused (#300) is the app's line, shown under its
      // agent. It says nothing of where the agent stands.
      const under = event.line.type === 'edit-blocked' && typeof agent === 'string' ? agent : null
      timeline.push({ time: event.line.time, agent: under, text: appText(event.line) })
      continue
    }
    const { line } = event
    // A request (#208) asks the app for something: it says nothing about
    // where its agent stands, so it is in the timeline only. The lead reports
    // only a question or a failure (#211): a request of its after one is what
    // it did next, so the question or the failure is over.
    if (line.type === 'request') {
      if (leads.has(line.agent)) lastByAgent.delete(line.agent)
      timeline.push({ time: line.time, agent: line.agent, text: agentText(line) })
      continue
    }
    handedOff.delete(line.agent)
    lastByAgent.set(line.agent, event)
    if ((line.type === 'pr-opened' || line.type === 'pr-updated') && line.pr !== undefined) {
      pullRequest = line.pr
      reviewedSinceUpdate = false
      pushedBy = line.role
    }
    if (line.type === 'planned') planned = true
    if (line.type === 'verdict') {
      lastVerdict = line.verdict ?? null
      reviewedSinceUpdate = true
    }
    timeline.push({ time: line.time, agent: line.agent, text: agentText(line) })
  }

  // Where each question stands (#213). The lead's `needs-you` that passed
  // questions on is its note, not a question of its own.
  const asked = teamQuestions({
    agents,
    events,
    now,
    ...(questionWaitMs !== undefined ? { waitMs: questionWaitMs } : {})
  })
  if (asked.passing) for (const id of leads) lastByAgent.delete(id)
  const openQuestions = new Map(
    asked.questions
      .filter((question) => question.open)
      .map((question) => [question.agent, question])
  )
  // A question the lead passed on needs you on the lead, where you answer it,
  // while the lead can act (#544); else on the agent that asked.
  const onLead = (state: QuestionState | undefined): boolean =>
    state === 'passed-on' && asked.leadCanAct
  const passedOn = asked.questions.filter((question) => question.open && onLead(question.state))
  /** What an agent's open question says on its badge: it needs you only once it comes to you. */
  const asking = (agentId: string, text: string): AgentState => {
    const question = openQuestions.get(agentId)
    if (question?.state === 'sent-to-planning') return { kind: 'waiting', for: rolesAt('before') }
    // With a librarian the lead asked (#220), it is still the lead's to answer.
    const withLead =
      ['with-lead', 'with-librarian', 'answered'].includes(question?.state ?? '') ||
      onLead(question?.state)
    if (question?.lead && withLead) return { kind: 'asked', to: question.lead }
    return { kind: 'needs-you', question: text }
  }
  /**
   * The lead at rest waits for nobody (#211): it is idle, or needs you with
   * the note of the newest question it passed on (#544).
   */
  const leadAtRest = (): AgentState => {
    const newest = passedOn.at(-1)
    return newest ? { kind: 'needs-you', question: newest.note?.text ?? '' } : { kind: 'idle' }
  }

  const described = agents.map((agent) => {
    const last = lastByAgent.get(agent.id)
    // A hand-off since it reported that it waits is what it waited for
    // (#88), and so is the answer's line or the planned line since it asked
    // the lead (#213).
    const waited =
      last !== undefined &&
      (WAITS.has(last.line.type) ||
        (last.line.type === 'needs-you' &&
          !leads.has(agent.id) &&
          asking(agent.id, '').kind !== 'needs-you'))
    const answered = handedOff.has(agent.id) && waited
    const reported = agentState(agent, answered ? undefined : last, waitsFor(agent), now, asking)
    const state: AgentState =
      leads.has(agent.id) && (reported.kind === 'waiting' || reported.kind === 'idle')
        ? leadAtRest()
        : reported
    // A question or a failure it reported stands for the pair while its
    // session finishes its turn, so nothing merges meanwhile. Its badge says
    // working all the same.
    const standing =
      state.kind === 'working' && last
        ? reportedState(last, [], asking)
        : (state as AgentState | null)
    return { id: agent.id, role: agent.role, state, label: stateLabel(state), standing }
  })

  // A led team past its before step never waits for its lead (#211, decision
  // 25): a lead that failed or whose session is gone shows on its badge, and
  // the team goes on to its merge. So does a lead that asked you its own
  // question (#507): you may have settled it elsewhere, with no request of the
  // lead left to close it. A question it passed on is its asker's, and holds.
  const holds = (agentId: string): boolean => !leads.has(agentId) || before !== 'settled'
  const holding = described.filter((agent) => holds(agent.id))
  const questions = asked.questions
    .map(({ agent, role, time, text, open, state, label, lead, note, lookedUp }): TeamQuestion => ({
      agent,
      role,
      time,
      text,
      open,
      holds: open && holds(agent),
      state,
      label,
      lead,
      note,
      ...(lookedUp ? { lookedUp } : {})
    }))
    .reverse()
  // A question passed on needs you wherever you answer it, also on the lead (#544).
  const needsYou =
    holding.some((agent) => agent.standing?.kind === 'needs-you') ||
    questions.some((question) => question.holds && question.state === 'passed-on')

  // At the round limit, a planning round runs, or begins, with a role at
  // before on (#207); otherwise the team is at the limit and needs you. A
  // round a request of the lead began (#212) shows the same way.
  const atLimit = rounds.count >= maxRounds && lastVerdict === 'request-changes'
  const requested = rounds.planning?.reason === 'request'
  const planningRound = (atLimit && (rounds.planning !== null || beforeStepOn)) || requested

  let phase: PairPhase
  if (described.some((agent) => agent.state.kind === 'permission-prompt'))
    phase = 'permission prompt'
  else if (needsYou) phase = 'needs you'
  else if (holding.some((agent) => agent.state.kind === 'vanished')) phase = 'session gone'
  else if (holding.some((agent) => agent.standing?.kind === 'failed')) phase = 'failed'
  else if (atLimit) phase = planningRound ? 'planning' : 'round limit'
  else if (requested) phase = 'planning'
  else if (plans) phase = planned ? 'planned' : 'planning'
  // A led team until its before step is settled (#211).
  else if (leads.size > 0 && before === 'deciding') phase = 'deciding'
  else if (leads.size > 0 && before === 'planning') phase = 'planning'
  else if (pullRequest === null) phase = 'implementing'
  // Nobody reviews it (#198): it waits for its merge gates.
  else if (!review) phase = 'waiting to merge'
  else if (!reviewedSinceUpdate) phase = 'in review'
  else phase = lastVerdict === 'approve' ? 'approved' : 'changes requested'

  // Approved, or with no review step past its pull request: the badges say
  // where the pair stands, not that each agent waits for the other (#89,
  // #198). A new push or a change request ends an approval. A question that
  // holds the team holds auto-merge back too, wherever it is (#213, #507).
  const held = merge && {
    ...merge,
    held: merge.held || questions.some((question) => question.holds)
  }
  const stage =
    phase === 'approved'
      ? mergeStage(held, 'approved')
      : phase === 'waiting to merge'
        ? mergeStage(held, 'unreviewed')
        : null
  // While a planning round runs, the others wait for the agents at before
  // (#207), once the team has one.
  const planners = rolesAt('before')
  if (planningRound && planners.length > 0) {
    for (const agent of described) {
      const step = agents.find((candidate) => candidate.id === agent.id)?.step
      if (step === 'before' || step === 'lead' || !QUIET.has(agent.state.kind)) continue
      agent.state = { kind: 'waiting', for: planners }
      agent.label = stateLabel(agent.state)
    }
  }

  if (stage) {
    phase = STAGE_PHASE[stage.kind]
    for (const agent of described) {
      if (leads.has(agent.id) || !QUIET.has(agent.state.kind)) continue
      agent.state = stage
      agent.label = stateLabel(stage)
    }
  }

  return {
    phase,
    label: stage ? stateLabel(stage) : phase,
    agents: described.map(({ id, role, state, label }) => ({ id, role, state, label })),
    questions,
    pullRequest,
    // A team with no review step has no rounds (#198).
    round: review
      ? { current: Math.min(rounds.count + 1, Math.max(maxRounds, 1)), max: maxRounds }
      : null,
    timeline,
    rejected
  }
}

/**
 * Where a pair stands on its way to a merge, or null while the gates are not
 * gathered yet, so the badges keep their usual wording. The after step's hold
 * (#217) is waited for after the closed gates, by its role.
 *
 * approved: the pair is approved by its log. Null too when its Approved gate
 * does not agree that the head commit is approved. With the project's
 * Approved gate off there is no such gate to agree (#197).
 *
 * unreviewed: the team has no review step (#198), so nothing waits for an
 * approval, and what is closed is said as "waiting for" it.
 */
function mergeStage(
  merge: DescribeMerge | null,
  way: 'approved' | 'unreviewed'
): MergeStage | null {
  if (merge?.merged) return { kind: 'merged' }
  if (!merge?.gates) return null
  if (way === 'approved' && merge.gates.some((gate) => gate.name === 'approved' && !gate.open)) {
    return null
  }
  if (merge.merging) return { kind: 'merging' }
  const waitingFor = [
    ...new Set([
      ...merge.gates
        .filter((gate) => !gate.open)
        .flatMap((gate) => gate.waitingFor ?? [gate.label.toLowerCase()]),
      ...(merge.hold ? [merge.hold.role] : [])
    ])
  ]
  if (waitingFor.length > 0) {
    return way === 'approved'
      ? { kind: 'approved', waitingFor }
      : { kind: 'waiting', for: waitingFor }
  }
  // Auto-merge merges it on the next run, unless something holds it back.
  return merge.autoMerge && !merge.held ? { kind: 'merging' } : { kind: 'ready-to-merge' }
}

/** What a `needs-you` report says on the agent's badge, from where its question stands (#213). */
type Asking = (agentId: string, question: string) => AgentState

const ASKS_YOU: Asking = (_agentId, question) => ({ kind: 'needs-you', question })

function agentState(
  agent: DescribeAgent,
  last: (TeamEvent & { kind: 'agent' }) | undefined,
  waitsFor: string[],
  now: number,
  asking: Asking
): AgentState {
  // What the session list says about the session itself comes first: a
  // permission prompt always wins over the last reported state.
  if (agent.session === null) return { kind: 'not-started' }
  // Until the session list has loaded, nothing is known to be gone: go by the reports.
  if (agent.session === 'unknown') {
    return reportedState(last, waitsFor, asking) ?? { kind: 'working' }
  }
  if (agent.session === 'unlisted') {
    // Not listed yet, just after its start, it counts as working. Missing
    // for longer, it is gone, and the pair must not look healthy.
    return pastGrace(agent.startedAt, now) ? { kind: 'vanished' } : { kind: 'working' }
  }
  if (agent.session.status === 'waiting' && agent.session.waitingFor === 'permission prompt') {
    return { kind: 'permission-prompt' }
  }
  if (agent.session.status === null) return { kind: 'stopped' }
  // A busy session is working, whatever it last reported (#88).
  if (agent.session.status === 'busy') return { kind: 'working' }
  if (!last) return { kind: 'idle' }
  const reported = reportedState(last, waitsFor, asking) ?? { kind: 'idle' }
  // Idle after a report of work, its turn ended before it reported again
  // (#518). The planner at rest after `planning` waits for your answers.
  return reported.kind === 'working' && agent.session.status === 'idle' && owesReports(agent.step)
    ? { kind: 'interrupted' }
    : reported
}

function reportedState(
  last: (TeamEvent & { kind: 'agent' }) | undefined,
  waitsFor: string[],
  asking: Asking = ASKS_YOU
): AgentState | null {
  if (!last) return null
  const { line } = last
  if (line.type === 'needs-you') return asking(line.agent, line.question ?? '')
  if (line.type === 'failed') return { kind: 'failed', reason: line.reason ?? '' }
  if (line.type === 'waiting' || HANDOFF.has(line.type)) return { kind: 'waiting', for: waitsFor }
  if (WORKING.has(line.type)) return { kind: 'working' }
  // Signed off (#215), or found nothing to file (#217): done with the pull
  // request, and waiting for nobody, as a worker that stops on an approval
  // is. An approved pair's own badges take over from idle.
  if (line.type === 'signed-off' || line.type === 'nothing-to-file') return { kind: 'idle' }
  return null
}

export function stateLabel(state: AgentState): string {
  switch (state.kind) {
    case 'working':
      return 'working'
    case 'interrupted':
      return 'interrupted'
    case 'waiting':
      return state.for.length > 0 ? `waiting for ${joinAnd(state.for)}` : 'waiting'
    case 'needs-you':
      return 'needs you'
    case 'asked':
      return `asked the ${state.to}`
    case 'permission-prompt':
      return 'permission prompt'
    case 'failed':
      return 'failed'
    case 'stopped':
      return 'stopped'
    case 'vanished':
      return 'session gone'
    case 'not-started':
      return 'not started'
    case 'idle':
      return 'idle'
    case 'approved':
      return state.waitingFor.length > 0
        ? `approved, waiting for ${joinAnd(state.waitingFor)}`
        : 'approved'
    case 'ready-to-merge':
      return 'ready to merge'
    case 'merging':
      return 'merging'
    case 'merged':
      return 'merged'
  }
}

function agentText(line: Extract<TeamEvent, { kind: 'agent' }>['line']): string {
  switch (line.type) {
    case 'implementing':
      return 'started working'
    case 'checks':
      return 'is running the checks'
    case 'pr-opened':
      return `opened PR #${line.pr}`
    case 'addressing-feedback':
      return 'is addressing the review'
    case 'pr-updated':
      return `pushed to PR #${line.pr}`
    case 'reviewing':
      return 'started reviewing'
    case 'verdict':
      return line.verdict === 'approve' ? 'approved' : 'requested changes'
    case 'signed-off':
      return 'signed off'
    case 'planning':
      return 'is planning'
    case 'planned':
      return 'updated the issue'
    case 'filing':
      return 'started on the wiki'
    case 'nothing-to-file':
      return 'found nothing to file'
    case 'waiting':
      return 'is waiting'
    case 'needs-you':
      return `asks: ${line.question}`
    case 'failed':
      return `failed: ${line.reason}`
    case 'request':
      // An answer to another agent (#209): who it is for. Its text is in its file.
      if (line.request === 'answer') return `answered ${line.to}`
      // A question for a librarian (#220): its text is in its file too.
      if (line.request === 'ask-librarian') return 'asked a librarian a question'
      // A choice (#432): what it chose, and for which step.
      if (line.request === 'choose') {
        return `asked to choose ${choiceText(line)} for the ${line.step} step`
      }
      // A pick (#222): the role, by its name, and the step.
      if (line.request === 'pick') return `asked to pick ${line.name} for the ${line.step} step`
      return `asked to ${line.request === 'skip-step' ? 'skip' : 'start'} the ${line.step} step`
  }
}

/**
 * Whether the clean-up fast-forwarded the repo's own folder, and if not why
 * (#578), from the `cleaned` event's `folder`. Null when it has none: after a
 * team in the main checkout, or in a log from before #578.
 */
function folderText(folder: unknown): string | null {
  if (typeof folder !== 'object' || folder === null) return null
  const { repo, defaultBranch, updated, reason, branch, error } = folder as Record<string, unknown>
  if (typeof repo !== 'string' || typeof defaultBranch !== 'string') return null
  if (updated === true) return `Updated the folder of ${repo} to the merged ${defaultBranch}.`
  const left = `Left the folder of ${repo} as it is:`
  if (reason === 'branch') {
    const on = typeof branch === 'string' ? `on branch ${branch}` : 'on a detached HEAD'
    return `${left} it is ${on}, not ${defaultBranch}.`
  }
  if (reason === 'changes') return `${left} it has changes not committed.`
  // Git's own line ends as git ends it, as other errors in app text do.
  if (reason === 'refused' && typeof error === 'string') {
    return `${left} git could not fast-forward it: ${error}`
  }
  return null
}

function appText(line: AppEventLine): string {
  // The app's answer to a request (#208), as the request command prints it.
  const answer = requestAnswerText(line)
  if (answer !== null) return answer
  const { type } = line
  switch (type) {
    case 'auto-queued':
      return 'Queued by auto queue'
    case 'started':
      return 'Team started'
    case 'build-step-started':
      return 'Build step started'
    case 'reviewer-started':
      return 'Reviewer started'
    case 'after-step-started':
      // Started because the lead did not decide whether it runs (#219).
      if (typeof line['undecided'] === 'string' && typeof line['role'] === 'string') {
        return `The ${line['undecided']} did not decide. The ${line['role']} runs.`
      }
      return 'After step started'
    case 'handoff-delivered':
      if (typeof line['to'] !== 'string') return 'Hand-off delivered'
      // The line that points an agent at an answer (#209).
      if (typeof line['message'] === 'string') return `Answer delivered to ${line['to']}`
      // The line that tells the lead of a question (#213).
      if (typeof line['source'] === 'string' && line['source'].split(' ')[1] === 'needs-you') {
        return `Question delivered to ${line['to']}`
      }
      // The line that asks the lead whether the after step runs (#219).
      if (typeof line['source'] === 'string' && line['source'].split(' ')[1] === 'after-step') {
        return `After step put to ${line['to']}`
      }
      // The line that tells an agent whose turn broke off to continue (#518).
      if (typeof line['source'] === 'string' && isContinueSource(line['source'])) {
        return `Told ${line['to']} to continue`
      }
      return 'Hand-off delivered'
    case 'merged':
      return 'Merged'
    case 'cleaned': {
      // What became of the repo's own folder after a worktree slot (#578).
      const folder = folderText(line['folder'])
      return folder === null ? 'Cleaned up' : `Cleaned up. ${folder}`
    }
    case 'stopped':
      return 'Team stopped'
    case 'restarted':
      return 'An agent was restarted'
    case 'planning-started':
      return 'Planning round started'
    case 'agent-stopped':
      // A librarian started for a question, once it was done (#220).
      return typeof line['agent'] === 'string' ? `Stopped ${line['agent']}` : 'Stopped an agent'
    case 'edit-blocked':
      // An edit outside the team's checkout, which the guard refused (#300).
      return typeof line['path'] === 'string'
        ? `Blocked an edit outside the checkout: ${line['path']}`
        : 'Blocked an edit outside the checkout'
    default:
      return type
  }
}
