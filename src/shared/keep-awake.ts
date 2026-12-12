// Keep awake (#114, design section 16): a toggle at the right end of the agent
// bar that keeps the Mac from going to sleep while it is idle, so agents keep
// working while you are away. One for the whole app, not one per project.

import {
  EMBLEM_LINE_WIDTH,
  EMBLEM_VIEW_BOX,
  FANNED_ARMS,
  type Emblem,
  type EmblemShape
} from './agent-types'

/** What the window draws for the keep-awake toggle. The main process decides all of it. */
export interface KeepAwakeView {
  /** Whether this computer can be kept awake: macOS only, for now. Elsewhere the toggle is hidden. */
  supported: boolean
  /** Whether the process that keeps it awake runs now. */
  on: boolean
  /** Why it could not be turned on, or why it turned off by itself. Null when nothing went wrong. */
  problem: string | null
}

/** What the toggle's tooltip says, line by line. */
export function keepAwakeTooltip(view: KeepAwakeView): string {
  return [
    `Keep this Mac awake: ${view.on ? 'on' : 'off'}`,
    // `caffeinate -i` does not change this, so nobody relies on it with the lid closed.
    'Closing the lid still puts it to sleep.',
    ...(view.problem ? [view.problem] : [])
  ].join('\n')
}

/** The toggle's name, written under its emblem, and what screen readers call it. The same on and off. */
export const KEEP_AWAKE_NAME = 'Keep awake'

const GOLD_RIM = { paint: 'gold', width: EMBLEM_LINE_WIDTH } as const

/**
 * The cup: cream with a gold rim, like the chat's speech bubble. It is the
 * emblem's main colour, and covers where the arms start on the left.
 */
export const CUP: EmblemShape = {
  d: 'M35 13h26v5a11 11 0 0 1-11 11h-4a11 11 0 0 1-11-11z',
  fill: 'cream',
  line: GOLD_RIM
}

/** The saucer the cup stands on. */
const SAUCER: EmblemShape = {
  d: 'M33 31a15 2.4 0 1 0 30 0a15 2.4 0 1 0-30 0z',
  fill: 'cream',
  line: GOLD_RIM
}

/** The handle, on the right, where it covers where the arms start on that side. */
const HANDLE: EmblemShape = {
  d: 'M58 15.5h4.5a5 5 0 0 1 0 10H58z',
  fill: 'cream',
  line: GOLD_RIM
}

/** The hole in the handle, in the purple of the tile. */
const HANDLE_HOLE: EmblemShape = { d: 'M60 18h2.5a2.5 2.5 0 0 1 0 5H60z', fill: 'ink' }

/** The cup's mouth, seen from a little above: empty, it shows the cream inside. */
const MOUTH: EmblemShape = {
  d: 'M35 13a13 2.6 0 1 0 26 0a13 2.6 0 1 0-26 0z',
  fill: 'cream',
  line: GOLD_RIM
}

/** The coffee, filling the cup to its mouth. */
const COFFEE: EmblemShape = {
  d: 'M37.6 13.3a10.4 1.5 0 1 0 20.8 0a10.4 1.5 0 1 0-20.8 0z',
  fill: 'ink'
}

/** Three wisps of steam rising from the coffee. */
const STEAM: EmblemShape = {
  d: 'M42 9.4c-1.4-1.2-1.4-2.1 0-3.3s1.4-2.1 0-3.3M48 9.4c-1.4-1.2-1.4-2.1 0-3.3s1.4-2.1 0-3.3M54 9.4c-1.4-1.2-1.4-2.1 0-3.3s1.4-2.1 0-3.3',
  line: { paint: 'cream', width: EMBLEM_LINE_WIDTH }
}

const EMPTY_CUP: readonly EmblemShape[] = [SAUCER, HANDLE, HANDLE_HOLE, CUP, MOUTH]

/**
 * The toggle's emblem (#141), on and off: a coffee cup held up by the app
 * icon's arms, as the chat's bubble is. On and off differ in shape, not only
 * in colour: on, the cup is full and steams; off, it is empty, with no steam.
 * Both are in full colour, since the toggle can always be clicked.
 */
export const KEEP_AWAKE_EMBLEMS: Readonly<Record<'on' | 'off', Emblem>> = {
  on: { viewBox: EMBLEM_VIEW_BOX, arms: FANNED_ARMS, charge: [...EMPTY_CUP, COFFEE, STEAM] },
  off: { viewBox: EMBLEM_VIEW_BOX, arms: FANNED_ARMS, charge: EMPTY_CUP }
}
