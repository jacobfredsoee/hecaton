// Where a pair stands: a pure function over its event log and its sessions,
// and once it is approved, its merge gates (design sections 11, 12 and 16,
// decision 8). Built over the team's list of agents, however many there are,
// and worded from roles, never from names.

import type {
  AgentState,
  Gate,
  PairDescription,
  PairPhase,
  TimelineEntry
} from '../../shared/pairs'
import type { TeamEvent } from '../events/log'

/**
 * How long a session may be missing from the session list after it was
 * started before it counts as gone. A session just started can take a poll or
 * two to be listed (design section 4); since the list includes stopped
 * sessions, one missing for longer was removed or has died.
 */
export const UNLISTED_GRACE_MS = 45_000

export interface DescribeAgent {
  id: string
  role: string
  /** Whether this agent's role is one whose approval counts. */
  approvalCounts: boolean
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
}

/** What an approved pair's badges say instead of "waiting for" the other agent (#89). */
type MergeStage = Extract<
  AgentState,
  { kind: 'approved' | 'ready-to-merge' | 'merging' | 'merged' }
>

const STAGE_PHASE: Record<MergeStage['kind'], PairPhase> = {
  approved: 'approved',
  'ready-to-merge': 'ready to merge',
  merging: 'merging',
  merged: 'merged'
}

/** Badges that give way to the pair's own state once it is approved. */
const QUIET = new Set<AgentState['kind']>(['waiting', 'idle'])

const WORKING = new Set(['implementing', 'checks', 'addressing-feedback', 'reviewing'])
const HANDOFF = new Set(['pr-opened', 'pr-updated', 'verdict'])
/** Reports after which an agent waits for another. */
const WAITS = new Set(['waiting', ...HANDOFF])

export function describePair({
  agents,
  events,
  maxRounds,
  now,
  merge = null
}: DescribeInput): PairDescription {
  // Reports can arrive out of order; the time each was made decides.
  const ordered = events
    .map((event, index) => ({ event, index }))
    .sort((a, b) => a.event.line.time.localeCompare(b.event.line.time) || a.index - b.index)
    .map(({ event }) => event)
  const accepted = ordered.filter((event) => event.kind === 'app' || event.rejected === null)
  const rejected = ordered.length - accepted.length

  // Who each agent waits for: those that do the work wait for those whose
  // approval counts, and the other way round.
  const rolesWhere = (approvalCounts: boolean): string[] => [
    ...new Set(
      agents.filter((agent) => agent.approvalCounts === approvalCounts).map((agent) => agent.role)
    )
  ]

  let pullRequest: number | null = null
  let requestedChanges = 0
  let lastVerdict: 'approve' | 'request-changes' | null = null
  let reviewedSinceUpdate = false
  const lastByAgent = new Map<string, TeamEvent & { kind: 'agent' }>()
  /** Agents handed something by the app since their last report. */
  const handedOff = new Set<string>()
  const timeline: TimelineEntry[] = []

  for (const event of accepted) {
    if (event.kind === 'app') {
      const { to } = event.line
      if (event.line.type === 'handoff-delivered' && typeof to === 'string') handedOff.add(to)
      timeline.push({ time: event.line.time, agent: null, text: appText(event.line.type) })
      continue
    }
    handedOff.delete(event.line.agent)
    const { line } = event
    lastByAgent.set(line.agent, event)
    if ((line.type === 'pr-opened' || line.type === 'pr-updated') && line.pr !== undefined) {
      pullRequest = line.pr
      reviewedSinceUpdate = false
    }
    if (line.type === 'verdict') {
      lastVerdict = line.verdict ?? null
      reviewedSinceUpdate = true
      if (line.verdict === 'request-changes') requestedChanges++
    }
    timeline.push({ time: line.time, agent: line.agent, text: agentText(line) })
  }

  const described = agents.map((agent) => {
    const last = lastByAgent.get(agent.id)
    // A hand-off since it reported that it waits is what it waited for (#88).
    const answered = handedOff.has(agent.id) && last !== undefined && WAITS.has(last.line.type)
    const state = agentState(
      agent,
      answered ? undefined : last,
      rolesWhere(!agent.approvalCounts),
      now
    )
    // A question or a failure it reported stands for the pair while its
    // session finishes its turn, so nothing merges meanwhile. Its badge says
    // working all the same.
    const standing =
      state.kind === 'working' && last ? reportedState(last, []) : (state as AgentState | null)
    return { id: agent.id, role: agent.role, state, label: stateLabel(state), standing }
  })

  const asking = described.find((agent) => agent.standing?.kind === 'needs-you')
  const question =
    asking?.standing?.kind === 'needs-you'
      ? { agent: asking.id, text: asking.standing.question }
      : null

  let phase: PairPhase
  if (described.some((agent) => agent.state.kind === 'permission-prompt'))
    phase = 'permission prompt'
  else if (question) phase = 'needs you'
  else if (described.some((agent) => agent.state.kind === 'vanished')) phase = 'session gone'
  else if (described.some((agent) => agent.standing?.kind === 'failed')) phase = 'failed'
  else if (requestedChanges >= maxRounds && lastVerdict === 'request-changes') phase = 'round limit'
  else if (pullRequest === null) phase = 'implementing'
  else if (!reviewedSinceUpdate) phase = 'in review'
  else phase = lastVerdict === 'approve' ? 'approved' : 'changes requested'

  // Approved: the badges say where the pair stands, not that each agent
  // waits for the other (#89). A new push or a change request ends it.
  const stage = phase === 'approved' ? mergeStage(merge) : null
  if (stage) {
    phase = STAGE_PHASE[stage.kind]
    for (const agent of described) {
      if (!QUIET.has(agent.state.kind)) continue
      agent.state = stage
      agent.label = stateLabel(stage)
    }
  }

  return {
    phase,
    label: stage ? stateLabel(stage) : phase,
    agents: described.map(({ id, role, state, label }) => ({ id, role, state, label })),
    question,
    pullRequest,
    round: { current: Math.min(requestedChanges + 1, Math.max(maxRounds, 1)), max: maxRounds },
    timeline,
    rejected
  }
}

/**
 * Where a pair approved by its log stands on its way to a merge, or null when
 * its Approved gate does not agree that the head commit is approved (or the
 * gates are not gathered yet), so the badges keep their usual wording. With
 * the project's Approved gate off there is no such gate to agree (#197).
 */
function mergeStage(merge: DescribeMerge | null): MergeStage | null {
  if (merge?.merged) return { kind: 'merged' }
  if (!merge?.gates) return null
  if (merge.gates.some((gate) => gate.name === 'approved' && !gate.open)) return null
  if (merge.merging) return { kind: 'merging' }
  const closed = merge.gates.filter((gate) => !gate.open)
  if (closed.length > 0) {
    const waitingFor = closed.flatMap((gate) => gate.waitingFor ?? [gate.label.toLowerCase()])
    return { kind: 'approved', waitingFor: [...new Set(waitingFor)] }
  }
  // Auto-merge merges it on the next run, unless something holds it back.
  return merge.autoMerge && !merge.held ? { kind: 'merging' } : { kind: 'ready-to-merge' }
}

/** Words in a list: `a`, `a and b`, `a, b and c`. */
function listed(words: string[]): string {
  return words.length > 1 ? `${words.slice(0, -1).join(', ')} and ${words.at(-1)}` : words.join('')
}

function agentState(
  agent: DescribeAgent,
  last: (TeamEvent & { kind: 'agent' }) | undefined,
  waitsFor: string[],
  now: number
): AgentState {
  // What the session list says about the session itself comes first: a
  // permission prompt always wins over the last reported state.
  if (agent.session === null) return { kind: 'not-started' }
  // Until the session list has loaded, nothing is known to be gone: go by the reports.
  if (agent.session === 'unknown') {
    return reportedState(last, waitsFor) ?? { kind: 'working' }
  }
  if (agent.session === 'unlisted') {
    // Not listed yet, just after its start, it counts as working. Missing
    // for longer, it is gone, and the pair must not look healthy.
    const missingFor = agent.startedAt === null ? Infinity : now - agent.startedAt
    return missingFor < UNLISTED_GRACE_MS ? { kind: 'working' } : { kind: 'vanished' }
  }
  if (agent.session.status === 'waiting' && agent.session.waitingFor === 'permission prompt') {
    return { kind: 'permission-prompt' }
  }
  if (agent.session.status === null) return { kind: 'stopped' }
  // A busy session is working, whatever it last reported (#88).
  if (agent.session.status === 'busy') return { kind: 'working' }
  if (!last) return { kind: 'idle' }
  return reportedState(last, waitsFor) ?? { kind: 'idle' }
}

function reportedState(
  last: (TeamEvent & { kind: 'agent' }) | undefined,
  waitsFor: string[]
): AgentState | null {
  if (!last) return null
  const { line } = last
  if (line.type === 'needs-you') return { kind: 'needs-you', question: line.question ?? '' }
  if (line.type === 'failed') return { kind: 'failed', reason: line.reason ?? '' }
  if (line.type === 'waiting' || HANDOFF.has(line.type)) return { kind: 'waiting', for: waitsFor }
  if (WORKING.has(line.type)) return { kind: 'working' }
  return null
}

export function stateLabel(state: AgentState): string {
  switch (state.kind) {
    case 'working':
      return 'working'
    case 'waiting':
      return state.for.length > 0 ? `waiting for ${listed(state.for)}` : 'waiting'
    case 'needs-you':
      return 'needs you'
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
        ? `approved, waiting for ${listed(state.waitingFor)}`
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
    case 'waiting':
      return 'is waiting'
    case 'needs-you':
      return `asks: ${line.question}`
    case 'failed':
      return `failed: ${line.reason}`
  }
}

function appText(type: string): string {
  switch (type) {
    case 'started':
      return 'Pair started'
    case 'reviewer-started':
      return 'Reviewer started'
    case 'handoff-delivered':
      return 'Hand-off delivered'
    case 'merged':
      return 'Merged'
    case 'cleaned':
      return 'Cleaned up'
    case 'stopped':
      return 'Pair stopped'
    case 'restarted':
      return 'An agent was restarted'
    default:
      return type
  }
}
