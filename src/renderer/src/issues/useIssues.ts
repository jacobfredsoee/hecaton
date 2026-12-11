import { useEffect, useState } from 'react'
import type { IssueListView } from '../../../shared/issues'

/** The selected project's issue list, as the main process last reported it. */
export function useIssues(projectId: string | null): IssueListView | null {
  const [view, setView] = useState<IssueListView | null>(null)
  useEffect(() => {
    if (!projectId) return
    let current = true
    const unsubscribe = window.hecaton.subscribe('issues.changed', (next) => {
      if (current && next.projectId === projectId) setView(next)
    })
    void window.hecaton.request('issues.list', { projectId }).then((result) => {
      if (current && result.ok) {
        setView((previous) => (previous?.projectId === projectId ? previous : result.value))
      }
    })
    return () => {
      current = false
      unsubscribe()
    }
  }, [projectId])
  return view?.projectId === projectId ? view : null
}
