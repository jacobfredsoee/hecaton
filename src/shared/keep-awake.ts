// Keep awake (#114, see docs/wiki/keep-awake.md): a toggle at the right end of
// the agent bar that keeps the computer from going to sleep while it is idle,
// so agents keep working while you are away. One for the whole app, not one per
// project.

import {
  EMBLEM_LINE_WIDTH,
  EMBLEM_VIEW_BOX,
  type Emblem,
  type EmblemPaint,
  type EmblemShape
} from './emblems'

/** What the toggle calls the computer it keeps awake (#461): a Mac, or a PC on Windows. */
export type KeepAwakeComputer = 'mac' | 'pc'

/** What the window draws for the keep-awake toggle. The main process decides all of it. */
export interface KeepAwakeView {
  /** Whether this computer can be kept awake: macOS and Windows. Elsewhere the toggle is hidden. */
  supported: boolean
  /** What the toggle calls this computer. */
  computer: KeepAwakeComputer
  /** Whether the process that keeps it awake runs now. */
  on: boolean
  /** Why it could not be turned on, or why it turned off by itself. Null when nothing went wrong. */
  problem: string | null
}

/** The computer's name in the toggle's text, such as "Keep this PC awake". */
export const KEEP_AWAKE_COMPUTER_NAMES = {
  mac: 'Mac',
  pc: 'PC'
} as const satisfies Readonly<Record<KeepAwakeComputer, string>>

/**
 * What closing the lid does while it is kept awake, so nobody relies on it
 * with the lid closed. `caffeinate -i` does not keep a MacBook awake then. On
 * Windows it depends on the PC's power settings (#461).
 */
const LID = {
  mac: 'Closing the lid still puts it to sleep.',
  pc: 'Closing the lid may still put it to sleep.'
} as const satisfies Readonly<Record<KeepAwakeComputer, string>>

/** What the toggle's tooltip says, line by line. */
export function keepAwakeTooltip(view: KeepAwakeView): string {
  return [
    `Keep this ${KEEP_AWAKE_COMPUTER_NAMES[view.computer]} awake: ${view.on ? 'on' : 'off'}`,
    LID[view.computer],
    ...(view.problem ? [view.problem] : [])
  ].join('\n')
}

/**
 * The toggle's name, written under its emblem, and what screen readers call it
 * (#172): "Keeping awake" while the computer is kept awake, "Keep awake" while
 * it is not. It follows what the main process says, as the cup does.
 */
export const KEEP_AWAKE_NAMES = {
  on: 'Keeping awake',
  off: 'Keep awake'
} as const satisfies Readonly<Record<'on' | 'off', string>>

/**
 * The colour of the cup (#154): grey when off, the gold of the app icon's
 * lintel when on. Off is grey but not dimmed: the toggle can always be clicked,
 * so it must not look like a disabled button.
 */
export const KEEP_AWAKE_CUP_PAINT = { off: 'grey', on: 'gold' } as const satisfies Readonly<
  Record<'on' | 'off', EmblemPaint>
>

/**
 * The line between the cup's parts, in the purple of the tile, so each part is
 * drawn flat, as in the app icon, and still stands apart from the one behind it.
 */
const SEAM = { paint: 'ink', width: EMBLEM_LINE_WIDTH } as const

/**
 * The cup on its saucer, from the back: the saucer, the handle and the hole in
 * it, the cup, and its mouth seen from a little above. Empty, the mouth shows
 * the inside of the cup, in the cup's colour. It sits low in the drawing, so
 * the steam has room above it (#154).
 */
function cup(paint: EmblemPaint): EmblemShape[] {
  return [
    { d: 'M7 40a15 2.4 0 1 0 30 0a15 2.4 0 1 0-30 0z', fill: paint, line: SEAM },
    { d: 'M32 24.5h4.5a5 5 0 0 1 0 10H32z', fill: paint, line: SEAM },
    // The hole in the handle, in the purple of the tile.
    { d: 'M34 27h2.5a2.5 2.5 0 0 1 0 5H34z', fill: 'ink' },
    { d: 'M9 22h26v5a11 11 0 0 1-11 11h-4a11 11 0 0 1-11-11z', fill: paint, line: SEAM },
    { d: 'M9 22a13 2.6 0 1 0 26 0a13 2.6 0 1 0-26 0z', fill: paint, line: SEAM }
  ]
}

/** The coffee, filling the cup to its mouth. */
const COFFEE: EmblemShape = {
  d: 'M11 22.3a11 1.8 0 1 0 22 0a11 1.8 0 1 0-22 0z',
  fill: 'ink'
}

/** Three wavy lines of steam rising from the coffee, with room above them. */
export const STEAM: EmblemShape = {
  d: 'M16 17c-1.4-1.2-1.4-2.1 0-3.3s1.4-2.1 0-3.3s-1.4-2.1 0-3.3M22 17c-1.4-1.2-1.4-2.1 0-3.3s1.4-2.1 0-3.3s-1.4-2.1 0-3.3M28 17c-1.4-1.2-1.4-2.1 0-3.3s1.4-2.1 0-3.3s-1.4-2.1 0-3.3',
  line: { paint: 'cream', width: EMBLEM_LINE_WIDTH }
}

/**
 * The toggle's emblem (#141, #154), on and off: a coffee cup on a saucer,
 * square like Generalist's, with no arms. On and off differ in shape, not only
 * in colour (#114): off, the cup is grey and empty, with no steam; on, it is
 * gold and full, with wavy lines of steam above it.
 */
export const KEEP_AWAKE_EMBLEMS: Readonly<Record<'on' | 'off', Emblem>> = {
  on: { viewBox: EMBLEM_VIEW_BOX, charge: [...cup(KEEP_AWAKE_CUP_PAINT.on), COFFEE, STEAM] },
  off: { viewBox: EMBLEM_VIEW_BOX, charge: cup(KEEP_AWAKE_CUP_PAINT.off) }
}
