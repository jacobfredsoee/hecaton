import type { ProjectActivity } from '../../../shared/activity'
import { useMainView } from '../useMainView'

/** What runs in each project, by project id, as the main process last reported it (#82). */
export function useActivity(): ReadonlyMap<string, ProjectActivity> {
  const projects = useMainView('activity.changed', 'activity.list')?.projects ?? []
  return new Map(projects.map((project) => [project.projectId, project]))
}
