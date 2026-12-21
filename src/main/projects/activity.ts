// What runs in each project, for its tab (docs/wiki/agents-pane.md, #82, #495).
// Worked out for every project, not only the selected one, from the same agents
// views the window gets, so a tab that is not selected shows it too.

import type { AgentsView } from '../../shared/agents'
import type { ActivityView, ProjectActivity } from '../../shared/activity'
import { isActive } from '../../shared/pairs'

/**
 * A project runs while it has a pair that is starting or running, or any open
 * session from the agent bar: a chat, talk or role agent in the top list,
 * whatever its badge, idle ones too (#495). One under Done, whose session
 * stopped, does not count. It is "working" while any of its agents is at
 * work, and "waiting" while every one of them waits, an idle chat for you.
 */
export function projectActivity(view: AgentsView): ProjectActivity {
  const running = view.pairs.filter(isActive)
  const pairAgents = running.reduce(
    (count, pair) =>
      count + pair.description.agents.filter((agent) => agent.state.kind === 'working').length,
    0
  )
  const yours = view.agents.filter((agent) => agent.badge === 'working').length
  const pairs = running.length
  const sessions = view.agents.length
  const working = pairAgents + yours
  return {
    projectId: view.projectId,
    state: working > 0 ? 'working' : pairs > 0 || sessions > 0 ? 'waiting' : 'none',
    pairs,
    sessions,
    working,
    label: activityLabel({ pairs, sessions, working })
  }
}

/**
 * What the icon says: "1 team running, 2 sessions open, 1 agent working".
 * "all agents waiting" only when a team runs. Empty when nothing runs.
 */
export function activityLabel({
  pairs,
  sessions,
  working
}: Pick<ProjectActivity, 'pairs' | 'sessions' | 'working'>): string {
  const parts: string[] = []
  if (pairs > 0) parts.push(`${pairs} ${pairs === 1 ? 'team' : 'teams'} running`)
  if (sessions > 0) parts.push(`${sessions} ${sessions === 1 ? 'session' : 'sessions'} open`)
  if (working > 0) parts.push(`${working} ${working === 1 ? 'agent' : 'agents'} working`)
  else if (pairs > 0) parts.push('all agents waiting')
  return parts.join(', ')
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
