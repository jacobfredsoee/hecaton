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
  createdAt: number
}

export interface PairsView {
  projectId: string
  pairs: PairView[]
}

/** What pressing Start gave: started, or the reason it was refused. */
export type StartResult = { started: true; pairId: string } | { started: false; reason: string }
