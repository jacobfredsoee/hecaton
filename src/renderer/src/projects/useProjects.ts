import type { ProjectsState } from '../../../shared/projects'
import { useMainView } from '../useMainView'

/** The projects as the main process last reported them. Null until the first answer. */
export function useProjects(): ProjectsState | null {
  return useMainView('projects.changed', 'projects.list')
}
