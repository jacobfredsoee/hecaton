import type { JSX, KeyboardEvent, MouseEvent } from 'react'
import {
  APPEARANCE_LABELS,
  APPEARANCE_SWITCH_NAME,
  SWITCH_POSITIONS,
  appearanceAt,
  appearanceForKey,
  appearanceTooltip,
  switchPosition
} from '../../../shared/appearance'
import { useAppearance } from './useAppearance'

/** A sun: a disc with eight rays, drawn in the colour the stylesheet gives it. */
const SUN = (
  <svg className="appearance-icon appearance-sun" viewBox="0 0 12 12" aria-hidden="true">
    <circle cx="6" cy="6" r="2.2" fill="currentColor" />
    <path
      d="M6 .8v1.6M6 9.6v1.6M.8 6h1.6M9.6 6h1.6M2.3 2.3l1.1 1.1M8.6 8.6l1.1 1.1M2.3 9.7l1.1-1.1M8.6 3.4l1.1-1.1"
      stroke="currentColor"
      strokeWidth="1.2"
      strokeLinecap="round"
    />
  </svg>
)

/**
 * A computer screen on a stand, for System (#171): the screen's outline, a
 * short stand and a base, with the sun's line width and round ends, and
 * nothing inside the screen, so it reads at this size.
 */
const SYSTEM = (
  <svg className="appearance-icon appearance-system" viewBox="0 0 12 12" aria-hidden="true">
    <rect
      x="1.8"
      y="1.8"
      width="8.4"
      height="6"
      rx="0.8"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.2"
    />
    <path
      d="M6 8.4v1.8M3.6 10.2h4.8"
      stroke="currentColor"
      strokeWidth="1.2"
      strokeLinecap="round"
    />
  </svg>
)

/** A crescent moon, in the same colour. */
const MOON = (
  <svg className="appearance-icon appearance-moon" viewBox="0 0 12 12" aria-hidden="true">
    <path d="M10.5 6.4A4.5 4.5 0 1 1 5.6 1.5a3.5 3.5 0 0 0 4.9 4.9z" fill="currentColor" />
  </svg>
)

/**
 * The appearance switch (#163), under Keep awake at the right end of the agent
 * bar: a track with a knob that sits left for Light, in the middle for System
 * and right for Dark, with a sun at the left end, a computer in the middle
 * (#171) and a moon at the right. The icon the knob sits on is drawn on it. It
 * sets the same choice as View > Appearance. A click on a third of the track
 * moves the knob there; for the keyboard and screen readers it is a slider
 * with three steps. It shows the choice the main process sends, so the knob
 * moves when the main process says so, whichever of the two set it.
 */
export function AppearanceSwitch(): JSX.Element | null {
  const { view, choose } = useAppearance()
  if (!view) return null
  const { appearance } = view

  const onClick = (event: MouseEvent<HTMLDivElement>): void => {
    const track = event.currentTarget.getBoundingClientRect()
    const next = appearanceAt(event.clientX - track.left, track.width)
    if (next !== appearance) choose(next)
  }

  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>): void => {
    const next = appearanceForKey(appearance, event.key)
    if (next === null) return
    // Arrow keys would scroll, and Home and End would jump the page.
    event.preventDefault()
    if (next !== appearance) choose(next)
  }

  return (
    <div
      className="appearance-switch"
      role="slider"
      tabIndex={0}
      aria-label={APPEARANCE_SWITCH_NAME}
      aria-orientation="horizontal"
      aria-valuemin={0}
      aria-valuemax={SWITCH_POSITIONS.length - 1}
      aria-valuenow={switchPosition(appearance)}
      aria-valuetext={APPEARANCE_LABELS[appearance]}
      title={appearanceTooltip(appearance)}
      data-appearance={appearance}
      onClick={onClick}
      onKeyDown={onKeyDown}
    >
      <span className="appearance-knob" />
      {SUN}
      {SYSTEM}
      {MOON}
    </div>
  )
}
