// Pairs as the main process and the window both see them. In the beta a pair
// is the only kind of team, so the window says "pair"; the record itself holds
// a list of agents, not a worker and a reviewer.

/** starting: being set up. running: working. failed: could not start. stopped: stopped by you. */
export type PairStatus = 'starting' | 'running' | 'failed' | 'stopped'

export interface PairAgentView {
  /** For example `worker-1`. */
  id: string
  role: string
  sessionName: string
  /** Null until the agent's session is started. */
  sessionId: string | null
  /** When the agent's session was started, in milliseconds. Null until then. */
  startedAt: number | null
}

/**
 * Something about a running pair that needs you, set by the reconciler. The
 * pair keeps its place while it waits (design section 11).
 */
export interface PairAttention {
  kind:
    | 'review-token-missing'
    | 'pull-request-mismatch'
    | 'round-limit'
    | 'session-stopped'
    | 'start-failed'
  message: string
}

export interface PairView {
  id: string
  issueKey: string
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
  createdAt: number
}

export interface PairsView {
  projectId: string
  pairs: PairView[]
}

/** What pressing Start gave: started, or the reason it was refused. */
export type StartResult = { started: true; pairId: string } | { started: false; reason: string }

/** What an agent in a pair is doing or waiting for, as its badge says it. */
export type AgentState =
  | { kind: 'working' }
  | { kind: 'waiting'; for: string[] }
  | { kind: 'needs-you'; question: string }
  | { kind: 'permission-prompt' }
  | { kind: 'failed'; reason: string }
  | { kind: 'stopped' }
  /** The session is missing from the session list, past the grace after its start. */
  | { kind: 'vanished' }
  | { kind: 'not-started' }
  | { kind: 'idle' }

export type PairPhase =
  | 'implementing'
  | 'in review'
  | 'changes requested'
  | 'approved'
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

/** Where a pair stands, from its event log and its sessions. */
export interface PairDescription {
  phase: PairPhase
  agents: { id: string; role: string; state: AgentState; label: string }[]
  /** The open question, when an agent reported needs-you. */
  question: { agent: string; text: string } | null
  pullRequest: number | null
  round: { current: number; max: number }
  timeline: TimelineEntry[]
  /** Reports ignored because of a wrong token, an unknown agent or a type the role may not send. */
  rejected: number
}
