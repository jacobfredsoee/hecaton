// The window's appearance (#157, #163): System, Light or Dark, for the whole
// app. The main process keeps the choice. It is set in View > Appearance and
// with the switch under Keep awake in the agent bar, which are one choice and
// always agree. The window shows what the main process sends and sends back
// what you click.

/** What View > Appearance offers, in its order. */
export const APPEARANCES = ['system', 'light', 'dark'] as const

export type Appearance = (typeof APPEARANCES)[number]

/** With nothing saved the app follows the Mac. */
export const DEFAULT_APPEARANCE: Appearance = 'system'

/** What each choice is called, in View > Appearance and by the switch. */
export const APPEARANCE_LABELS: Readonly<Record<Appearance, string>> = {
  system: 'System',
  light: 'Light',
  dark: 'Dark'
}

/** What the window draws for the appearance switch. The main process decides it. */
export interface AppearanceView {
  appearance: Appearance
}

/**
 * The switch's three positions, left to right (#163): Light, System in the
 * middle, Dark. A sun at the track's left end and a moon at its right end say
 * which side is which.
 */
export const SWITCH_POSITIONS = ['light', 'system', 'dark'] as const satisfies readonly Appearance[]

/** The switch's name, for screen readers. */
export const APPEARANCE_SWITCH_NAME = 'Appearance'

/** Where a choice sits on the switch: 0 at the left, 2 at the right. */
export function switchPosition(appearance: Appearance): number {
  return SWITCH_POSITIONS.indexOf(appearance)
}

/** The choice at a position, kept on the track. */
function atPosition(position: number): Appearance {
  const last = SWITCH_POSITIONS.length - 1
  return SWITCH_POSITIONS[Math.min(last, Math.max(0, position))] ?? DEFAULT_APPEARANCE
}

/**
 * Where a key moves the switch from `current`, as a slider moves: Left and
 * Down one step towards Light, Right and Up one step towards Dark, Home to
 * Light and End to Dark. Null for any other key. At an end, a step that would
 * leave the track stays where it is.
 */
export function appearanceForKey(current: Appearance, key: string): Appearance | null {
  const position = switchPosition(current)
  switch (key) {
    case 'ArrowLeft':
    case 'ArrowDown':
      return atPosition(position - 1)
    case 'ArrowRight':
    case 'ArrowUp':
      return atPosition(position + 1)
    case 'Home':
      return atPosition(0)
    case 'End':
      return atPosition(SWITCH_POSITIONS.length - 1)
    default:
      return null
  }
}

/**
 * The choice a click on the track picks: its left third Light, its middle
 * third System, its right third Dark. `x` is from the track's left edge.
 */
export function appearanceAt(x: number, width: number): Appearance {
  if (!(width > 0)) return DEFAULT_APPEARANCE
  return atPosition(Math.floor((x / width) * SWITCH_POSITIONS.length))
}

/** What the switch's tooltip says: the position it is in. */
export function appearanceTooltip(appearance: Appearance): string {
  const name = `Appearance: ${APPEARANCE_LABELS[appearance]}`
  return appearance === 'system' ? `${name}\nLight or dark, as the system is set.` : name
}
