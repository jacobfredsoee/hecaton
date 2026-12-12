// What a key sends to a terminal's program where it differs from xterm's own
// (#147). xterm sends a plain carriage return for Shift+Enter, the same as for
// Enter, so Claude Code cannot tell them apart and sends the message. Shift+Enter
// sends ESC and a carriage return instead, what Option+Enter sends where Option
// is Meta, which Claude Code, fish and zsh read as a new line. Every other key
// is left to xterm.

/** ESC then carriage return: a new line in the prompt, where Enter sends it. */
export const NEW_LINE = '\x1b\r'

/** What the decision needs of a key event. A DOM `KeyboardEvent` has it all. */
export interface KeyFacts {
  /** `keydown`, `keypress` or `keyup`. */
  type: string
  key: string
  shiftKey: boolean
  altKey: boolean
  ctrlKey: boolean
  metaKey: boolean
  /** True while an input method is composing text. Its keys are its own. */
  isComposing: boolean
}

/**
 * What a terminal does with a key event: `xterm` leaves it to xterm, as for
 * any key; `send` sends `data` and xterm sends nothing; `drop` has xterm send
 * nothing.
 */
export type KeyAction = { kind: 'xterm' } | { kind: 'send'; data: string } | { kind: 'drop' }

export function terminalKeyAction(event: KeyFacts): KeyAction {
  const shiftEnter =
    event.key === 'Enter' &&
    event.shiftKey &&
    !event.altKey &&
    !event.ctrlKey &&
    !event.metaKey &&
    !event.isComposing
  if (!shiftEnter) return { kind: 'xterm' }
  // The keydown sends the new line. xterm would send its own carriage return
  // on the keypress after it, so that and the keyup send nothing.
  return event.type === 'keydown' ? { kind: 'send', data: NEW_LINE } : { kind: 'drop' }
}
