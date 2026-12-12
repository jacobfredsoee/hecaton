// Keep awake (#114, design section 16): a toggle at the right end of the agent
// bar that keeps the Mac from going to sleep while it is idle, so agents keep
// working while you are away. One for the whole app, not one per project.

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
