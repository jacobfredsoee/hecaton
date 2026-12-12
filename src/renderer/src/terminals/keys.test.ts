import { describe, expect, it } from 'vitest'
import { NEW_LINE, terminalKeyAction, type KeyFacts } from './keys'

/** A key event with no modifier held, as a keydown unless `type` says otherwise. */
function key(key: string, facts: Partial<KeyFacts> = {}): KeyFacts {
  return {
    type: 'keydown',
    key,
    shiftKey: false,
    altKey: false,
    ctrlKey: false,
    metaKey: false,
    isComposing: false,
    ...facts
  }
}

const XTERM = { kind: 'xterm' }

describe('terminalKeyAction (#147)', () => {
  it('sends ESC and a carriage return for Shift+Enter', () => {
    expect(NEW_LINE).toBe('\x1b\r')
    expect(terminalKeyAction(key('Enter', { shiftKey: true }))).toEqual({
      kind: 'send',
      data: NEW_LINE
    })
  })

  it("drops Shift+Enter's keypress and keyup, so xterm sends no carriage return of its own", () => {
    expect(terminalKeyAction(key('Enter', { type: 'keypress', shiftKey: true }))).toEqual({
      kind: 'drop'
    })
    expect(terminalKeyAction(key('Enter', { type: 'keyup', shiftKey: true }))).toEqual({
      kind: 'drop'
    })
  })

  it('leaves Enter, Ctrl+Enter, Option+Enter and Cmd+Enter to xterm, as today', () => {
    for (const type of ['keydown', 'keypress', 'keyup']) {
      expect(terminalKeyAction(key('Enter', { type }))).toEqual(XTERM)
      expect(terminalKeyAction(key('Enter', { type, ctrlKey: true }))).toEqual(XTERM)
      expect(terminalKeyAction(key('Enter', { type, altKey: true }))).toEqual(XTERM)
      expect(terminalKeyAction(key('Enter', { type, metaKey: true }))).toEqual(XTERM)
    }
  })

  it('leaves Shift+Enter with any other modifier held to xterm', () => {
    for (const other of ['altKey', 'ctrlKey', 'metaKey'] as const) {
      expect(terminalKeyAction(key('Enter', { shiftKey: true, [other]: true }))).toEqual(XTERM)
    }
  })

  it('leaves Shift+Enter to an input method that is composing', () => {
    expect(terminalKeyAction(key('Enter', { shiftKey: true, isComposing: true }))).toEqual(XTERM)
  })

  it('leaves every other key to xterm, with or without Shift', () => {
    for (const name of ['a', 'A', 'Tab', 'Escape', 'Backspace', 'ArrowUp', ' ', 'Shift']) {
      expect(terminalKeyAction(key(name))).toEqual(XTERM)
      expect(terminalKeyAction(key(name, { shiftKey: true }))).toEqual(XTERM)
    }
  })
})
