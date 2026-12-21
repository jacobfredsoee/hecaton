// The open agents in each project, and how many of them work, for its tab
// (docs/wiki/project-activity.md, #82, #495, #502, #510). Worked out for every
// project, not only the selected one, from the same agents views the window
// gets, so a tab that is not selected shows it too.

import type { AgentsView } from '../../shared/agents'
import type { ActivityView, ProjectActivity } from '../../shared/activity'
import { isActive, type AgentState } from '../../shared/pairs'
import { counted } from '../../shared/words'

/** A team agent in one of these states has no session that runs (#502). */
const NOT_OPEN: ReadonlySet<AgentState['kind']> = new Set([
  'stopped',
  'vanished',
  'not-started',
  'failed'
])

/**
 * A project's open agents, those whose session runs, whatever they are doing
 * (#502): every agent in the top list, a chat, talk or role agent from the
 * agent bar, idle ones too (#495), and every agent of a starting or running
 * team that is not stopped, gone, not started or failed. One under Done,
 * whose session stopped, does not count. Of those, the working ones (#510):
 * a team agent in the state `working`, and one from the agent bar with the
 * badge `working`. Starting, waiting, idle or at a permission prompt is open
 * but not working.
 */
export function projectActivity(view: AgentsView): ProjectActivity {
  const teamAgents = view.pairs
    .filter(isActive)
    .flatMap((pair) => pair.description.agents)
    .filter((agent) => !NOT_OPEN.has(agent.state.kind))
  const open = view.agents.length + teamAgents.length
  const working =
    view.agents.filter((agent) => agent.badge === 'working').length +
    teamAgents.filter((agent) => agent.state.kind === 'working').length
  return { projectId: view.projectId, open, working, label: activityLabel({ open, working }) }
}

/**
 * What the mark says: "1 agent open", "3 agents open", and the working ones
 * when there are any, "3 agents open, 1 working". Empty when none is open.
 */
export function activityLabel({
  open,
  working
}: Pick<ProjectActivity, 'open' | 'working'>): string {
  if (open === 0) return ''
  const words = `${counted(open, 'agent')} open`
  return working > 0 ? `${words}, ${working} working` : words
}

export interface ActivityServiceOptions {
  /** Every project's agents, as the window would get them. */
  collect(): AgentsView[]
  /** Some project's activity changed: the window updates its tabs. */
  onChange(view: ActivityView): void
}

/** Keeps every project's activity, and sends it to the window only when it changes. */
export class ActivityService {
  private current: ActivityView = { projects: [] }
  private sent = JSON.stringify(this.current)

  constructor(private readonly options: ActivityServiceOptions) {}

  view(): ActivityView {
    return this.current
  }

  /** Looks again at what runs in every project. */
  update(): void {
    this.current = { projects: this.options.collect().map(projectActivity) }
    const text = JSON.stringify(this.current)
    if (text === this.sent) return
    this.sent = text
    this.options.onChange(this.current)
  }
}
