import { useEffect, useState } from 'react'
import type { ProjectsState } from '../../../shared/projects'

/** The projects as the main process last reported them. Null until the first answer. */
export function useProjects(): ProjectsState | null {
  const [state, setState] = useState<ProjectsState | null>(null)
  useEffect(() => {
    let current = true
    const unsubscribe = window.hecaton.subscribe('projects.changed', (next) => {
      if (current) setState(next)
    })
    void window.hecaton.request('projects.list').then((result) => {
      if (current && result.ok) setState((previous) => previous ?? result.value)
    })
    return () => {
      current = false
      unsubscribe()
    }
  }, [])
  return state
}
