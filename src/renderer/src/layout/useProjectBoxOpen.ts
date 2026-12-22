import type { IpcResult } from '../../../shared/ipc'
import { useKeptLayout } from './useKeptLayout'

/** Has the main process keep whether the project box is open. */
function keepProjectBoxOpen(open: boolean): Promise<IpcResult<boolean>> {
  return window.hecaton.request('layout.setProjectBoxOpen', { open })
}

/**
 * Whether the project box shows its repos (#126). One choice for the whole
 * app, not one per project, like the pane widths: the main process keeps it in
 * layout.json, so it is the same after a restart. Until the stored choice
 * arrives, the box is collapsed.
 */
export function useProjectBoxOpen(): [open: boolean, setOpen: (open: boolean) => void] {
  const { value: open, save } = useKeptLayout('projectBoxOpen', keepProjectBoxOpen)
  return [open, save]
}
