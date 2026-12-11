import { useEffect, useState } from 'react'
import type { NeedItem } from '../../shared/notifications'

/** Everything that needs you, across all projects, as the main process last reported it. */
export function useNeeds(): NeedItem[] {
  const [items, setItems] = useState<NeedItem[]>([])
  useEffect(() => {
    let current = true
    const unsubscribe = window.hecaton.subscribe('needs.changed', (view) => {
      if (current) setItems(view.items)
    })
    void window.hecaton.request('needs.list').then((result) => {
      if (current && result.ok) setItems(result.value.items)
    })
    return () => {
      current = false
      unsubscribe()
    }
  }, [])
  return items
}
