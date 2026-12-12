import type { JSX } from 'react'
import { keepAwakeTooltip } from '../../../shared/keep-awake'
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
  return (
    <button
      type="button"
      className="bar-toggle"
      aria-label="Keep awake"
      aria-pressed={view.on}
      // Busy while a change runs: a second click does nothing then.
      aria-busy={busy || undefined}
      title={keepAwakeTooltip(view)}
      onClick={() => set(!view.on)}
    >
      <CoffeeCup on={view.on} />
    </button>
  )
}

/**
 * A coffee cup. On and off differ in shape, not only in colour: on, the cup is
 * filled and steams; off, it is an outline with no steam.
 */
function CoffeeCup({ on }: { on: boolean }): JSX.Element {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <path className={on ? 'filled' : undefined} d="M4 10h12v4a5 5 0 0 1-5 5H9a5 5 0 0 1-5-5z" />
      <path d="M16 11.5h1.5a2.5 2.5 0 0 1 0 5H16" />
      {on && <path d="M7 3c-1 1.2 1 2.8 0 4.5M10.5 3c-1 1.2 1 2.8 0 4.5M14 3c-1 1.2 1 2.8 0 4.5" />}
    </svg>
  )
}
