import { useCallback, useEffect, useRef, useState } from 'react'
import { DEFAULT_PROJECT_BOX_OPEN } from '../../../shared/layout'

/**
 * Whether the project box shows its repos (#126). One choice for the whole
 * app, not one per project, like the pane widths: the main process keeps it in
 * layout.json, so it is the same after a restart. Until the stored choice
 * arrives, the box is collapsed.
 */
export function useProjectBoxOpen(): [open: boolean, setOpen: (open: boolean) => void] {
  const [open, show] = useState(DEFAULT_PROJECT_BOX_OPEN)
  // A click made before the stored choice arrives wins over it.
  const changed = useRef(false)

  useEffect(() => {
    let current = true
    void window.hecaton.request('layout.get').then((result) => {
      if (current && result.ok && !changed.current) show(result.value.projectBoxOpen)
    })
    return () => {
      current = false
    }
  }, [])

  const setOpen = useCallback((next: boolean) => {
    changed.current = true
    show(next)
    void window.hecaton.request('layout.setProjectBoxOpen', { open: next }).then((result) => {
      if (!result.ok)
        console.error(`Keeping the project box open or closed failed: ${result.error.message}`)
    })
  }, [])

  return [open, setOpen]
}
