import type { NeedItem } from '../../shared/notifications'
import { useMainView } from './useMainView'

/** Everything that needs you, across all projects, as the main process last reported it. */
export function useNeeds(): NeedItem[] {
  return useMainView('needs.changed', 'needs.list')?.items ?? []
}
