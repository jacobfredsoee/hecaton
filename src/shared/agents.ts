// Agents as the main process and the window both see them.

import type { ModelAndEffort } from './models'

/** A short word for an agent's state, or Claude Code's own words when they are unknown. */
export type AgentBadge =
  'working' | 'idle' | 'permission prompt' | 'stopped' | 'starting' | (string & {})

export interface AgentView {
  sessionId: string
  /** The session name, for example `hecaton-memini-chat-2`. */
  name: string
  /** What the app shows, for example `Chat 2`. */
  label: string
  badge: AgentBadge
  /** The terminal attached to it, or null when it is stopped. */
  terminalId: string | null
  stopped: boolean
  /** For an agent of a pair: its id in the pair, for example `worker-1`. */
  agentId?: string
  /**
   * Its model line (#39, #103), for example "Opus 5.5, high effort": the model
   * and effort its status line reports, or until then the ones asked for,
   * marked as not confirmed; what was asked for too when it differs. Null
   * when nothing is known yet.
   */
  modelLine: string | null
  /** The model and effort it was asked to run on, each null for your default. */
  asked: ModelAndEffort
  /** A model and effort to restart it on once it is idle, each null for your default. */
  pendingChange: ModelAndEffort | null
  /** Whether it can be restarted on another model or effort. */
  canChangeModel: boolean
  /** The sessions this one replaced when it was restarted on another model or effort, for the window to follow. */
  replaces?: string[]
}

import type { MergeView, PairAttention, PairDescription, PairStatus } from './pairs'

/** A pair's agents, grouped under its issue (design section 16). */
export interface PairAgentsView {
  pairId: string
  issueKey: string
  /** `owner/name`. */
  repo: string
  issueNumber: number
  title: string
  branch: string | null
  status: PairStatus
  agents: AgentView[]
  /** Where the pair stands, from its event log and its sessions. */
  description: PairDescription
  /** What needs you about the pair, as the reconciler found it. */
  attention: PairAttention | null
  /** Its pull request and merge gates, once one is reported. */
  merge: MergeView | null
  /** Whether the app merges it as soon as every gate is open. */
  autoMerge: boolean
}

/** A pair waiting its turn (#100), or one that left the queue without starting, with why. */
export interface QueuedPairView {
  pairId: string
  issueKey: string
  /** `owner/name`. */
  repo: string
  issueNumber: number
  title: string
  /** Its place in line, 1 being next; null once it left the queue. */
  place: number | null
  /** Why it could not start when its turn came; null while it waits. */
  error: string | null
}

export interface AgentsView {
  projectId: string
  /** Chats and agents started with your own roles whose session runs, listed above the pairs. */
  agents: AgentView[]
  /**
   * Chats and agents started with your own roles whose session is stopped
   * (#102). The window lists them under Done, before the done pairs, with
   * Restart.
   */
  stoppedAgents: AgentView[]
  pairs: PairAgentsView[]
  /** Pairs waiting their turn, in line, then those that left the queue (#100). Listed below the pairs. */
  queued: QueuedPairView[]
  /** An interactive `claude` asking to trust a folder, before a chat can start there. */
  trust: { folder: string; terminalId: string } | null
  /** What is missing for sessions to work. Null until checked. */
  problems: string[] | null
  /** The last thing that went wrong, such as a chat that could not start. */
  error: string | null
  /** What New agent offers besides Chat: your own roles, and the files that are not valid roles (#34). */
  roleChoices: {
    roles: { name: string; title: string; description: string }[]
    invalid: { file: string; reason: string }[]
  }
}
