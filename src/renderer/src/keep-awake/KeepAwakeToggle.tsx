import type { JSX } from 'react'
import {
  KEEP_AWAKE_EMBLEMS,
  KEEP_AWAKE_NAMES,
  keepAwakeTooltip,
  type KeepAwakeView
} from '../../../shared/keep-awake'
import { EmblemButton } from '../agents/EmblemButton'
import { useKeepAwake } from './useKeepAwake'

/**
 * Keep awake (#114): a toggle at the right end of the agent bar that keeps the
 * Mac from going to sleep while it is idle. For the whole app, so it works with
 * or without a project. It shows whether caffeinate really runs, and is hidden
 * where the computer cannot be kept awake.
 */
export function KeepAwakeToggle(): JSX.Element | null {
  const { view, busy, set } = useKeepAwake()
  if (!view?.supported) return null
  return <KeepAwakeButton view={view} busy={busy} onToggle={() => set(!view.on)} />
}

interface KeepAwakeButtonProps {
  /** As the main process last sent it. */
  view: KeepAwakeView
  /** While a change runs. */
  busy: boolean
  onToggle: () => void
}

/**
 * The toggle as drawn, from what the main process sent. It is drawn like an
 * agent type's icon (#141, #154): a square with a cup on a saucer, gold, full
 * and steaming when on, grey and empty when off, with its name under it:
 * "Keeping awake" when on, "Keep awake" when off (#172). Both follow the view,
 * not the click, so while a change runs they stay as they were until the main
 * process says the new state.
 */
export function KeepAwakeButton({ view, busy, onToggle }: KeepAwakeButtonProps): JSX.Element {
  const state = view.on ? 'on' : 'off'
  return (
    <EmblemButton
      emblem={KEEP_AWAKE_EMBLEMS[state]}
      name={KEEP_AWAKE_NAMES[state]}
      title={keepAwakeTooltip(view)}
      pressed={view.on}
      // Busy while a change runs: a second click does nothing then.
      busy={busy}
      onClick={onToggle}
    />
  )
}
