// The open and working agents in each project, for its tab:
// docs/wiki/project-activity.md (#82, #495, #502, #510).

/** One project's open agents, and how many of them work, as its tab shows them. */
export interface ProjectActivity {
  projectId: string
  /**
   * Agents whose session runs, whatever they are doing (#502): every agent in
   * the agents pane's top list, and every agent of a starting or running team
   * that is not stopped, gone, not started or failed. Not the ones under Done.
   */
  open: number
  /**
   * Of those, the agents at work (#510): a team agent whose state is
   * `working`, and an agent from the agent bar whose badge is `working`.
   * While one works the tab's ring turns; while none does, it shows a dot.
   */
  working: number
  /**
   * What the mark says: "1 agent open", "3 agents open, 1 working". Empty
   * when none is open.
   */
  label: string
}

/** Every project's open and working agents. */
export interface ActivityView {
  projects: ProjectActivity[]
}
