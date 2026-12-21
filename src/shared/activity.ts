// The open agents in each project, for its tab: docs/wiki/project-activity.md (#82, #495, #502).

/** One project's open agents, as its tab shows them. */
export interface ProjectActivity {
  projectId: string
  /**
   * Agents whose session runs, whatever they are doing (#502): every agent in
   * the agents pane's top list, and every agent of a starting or running team
   * that is not stopped, gone, not started or failed. Not the ones under Done.
   */
  open: number
  /** What the icon says: "1 agent open", "3 agents open". Empty when none is open. */
  label: string
}

/** Every project's open agents. */
export interface ActivityView {
  projects: ProjectActivity[]
}
