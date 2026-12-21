import type { ProjectActivity } from '../../../shared/activity'
import { useMainView } from '../useMainView'

/** The open agents in each project, by project id, as the main process last sent them (#502). */
export function useActivity(): ReadonlyMap<string, ProjectActivity> {
  const projects = useMainView('activity.changed', 'activity.list')?.projects ?? []
  return new Map(projects.map((project) => [project.projectId, project]))
}
