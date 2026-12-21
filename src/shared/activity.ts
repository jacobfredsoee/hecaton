// What runs in each project, for its tab: docs/wiki/agents-pane.md (#82, #495).

/**
 * none: nothing runs. waiting: something runs, but every agent waits (for
 * checks, for a review, for you, as an idle chat does). working: at least one
 * agent is at work.
 */
export type ActivityState = 'none' | 'waiting' | 'working'

/** One project's activity, as its tab shows it. */
export interface ProjectActivity {
  projectId: string
  state: ActivityState
  /** Pairs that are starting or running: not merged, done, stopped or failed. */
  pairs: number
  /**
   * Open sessions from the agent bar: chats, talks and role agents whose
   * session runs, whatever their badge (#495). Not the ones under Done.
   */
  sessions: number
  /** Agents at work now: in those pairs, and your chats and agents from the agent bar. */
  working: number
  /**
   * What the icon says, for example "1 team running, 2 sessions open, 1 agent
   * working". Empty when nothing runs.
   */
  label: string
}

/** Every project's activity. */
export interface ActivityView {
  projects: ProjectActivity[]
}
