// Agents as the main process and the window both see them.

/** A short word for an agent's state, or Claude Code's own words when they are unknown. */
export type AgentBadge = 'working' | 'idle' | 'permission prompt' | 'stopped' | (string & {})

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
}

export interface AgentsView {
  projectId: string
  agents: AgentView[]
  /** An interactive `claude` asking to trust a folder, before a chat can start there. */
  trust: { folder: string; terminalId: string } | null
  /** What is missing for sessions to work. Null until checked. */
  problems: string[] | null
  /** The last thing that went wrong, such as a chat that could not start. */
  error: string | null
}
