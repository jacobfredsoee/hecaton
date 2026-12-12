// Pairs as the main process and the window both see them. In the beta a pair
// is the only kind of team, so the window says "pair"; the record itself holds
// a list of agents, not a worker and a reviewer.

/** starting: being set up. running: working. failed: could not start. stopped: stopped by you. */
export type PairStatus = 'starting' | 'running' | 'failed' | 'stopped' | 'merged' | 'done'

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
    | 'checks-limit'
    | 'session-stopped'
    | 'start-failed'
    | 'cleanup-failed'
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
  /** Whether the app merges it as soon as every gate is open. */
  autoMerge: boolean
  createdAt: number
  /** When it stopped, failed or merged. */
  endedAt: number | null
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

export type GateName = 'approved' | 'checks' | 'blockers' | 'main-healthy'

/** One of the four merge gates (design section 15), open or closed, with why. */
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
}

/**
 * A pair whose pull request cannot merge while every agent is idle and nobody
 * acts on it (#88): the gate that holds it, with its reason.
 */
export interface PairStuck {
  gate: GateName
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
    /** passed, failed, running or none, as GitHub reports the checks that count. */
    checks: 'passed' | 'failed' | 'running' | 'none' | 'unknown'
    conflicts: 'none' | 'conflicting' | 'unknown'
  } | null
  gates: Gate[]
  /** Why the last automatic merge did not go through, when GitHub refused it. */
  autoMergeProblem?: string
  /** Set while the pair is stuck (#88). */
  stuck?: PairStuck
}
