import { useEffect, useState } from 'react'
import type { ProjectActivity } from '../../../shared/activity'

/** What runs in each project, by project id, as the main process last reported it (#82). */
export function useActivity(): ReadonlyMap<string, ProjectActivity> {
  const [projects, setProjects] = useState<ProjectActivity[]>([])
  useEffect(() => {
    let current = true
    const unsubscribe = window.hecaton.subscribe('activity.changed', (view) => {
      if (current) setProjects(view.projects)
    })
    void window.hecaton.request('activity.list').then((result) => {
      if (current && result.ok) setProjects(result.value.projects)
    })
    return () => {
      current = false
      unsubscribe()
    }
  }, [])
  return new Map(projects.map((project) => [project.projectId, project]))
}
