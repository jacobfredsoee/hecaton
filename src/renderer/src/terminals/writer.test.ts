import { describe, expect, it } from 'vitest'
import { exitLine } from './early'
import { OutputWriter } from './writer'

function setup() {
  const written: string[] = []
  /** What was written as answered by an earlier xterm. */
  const answered: string[] = []
  const writer = new OutputWriter((data, wasAnswered) => {
    written.push(data)
    if (wasAnswered) answered.push(data)
  })
  return { writer, written, answered, screen: () => written.join('') }
}

describe('OutputWriter', () => {
  it('writes nothing until the replay is in, then the replay first', () => {
    const { writer, written } = setup()
    writer.add({ data: 'live', offset: 5 })
    expect(written).toEqual([])
    writer.replay({ data: 'hello', end: 5, answered: 0 })
    expect(written).toEqual(['hello', 'live'])
  })

  it('writes output the replay already had only once, around a reload (#118)', () => {
    const { writer, screen } = setup()
    // Held while the page loaded, and so also in the replay.
    writer.add({ data: 'Attached to chat\r\n', offset: 0 })
    writer.add({ data: 'heard: hi\r\n', offset: 18 })
    writer.replay({ data: 'Attached to chat\r\nheard: hi\r\n', end: 29, answered: 0 })
    // Sent before the replay was made, and arriving after it.
    writer.add({ data: 'heard: hi\r\n', offset: 18 })
    writer.add({ data: '> ', offset: 29 })
    expect(screen()).toBe('Attached to chat\r\nheard: hi\r\n> ')
  })

  it('writes only the part of a piece the replay did not have', () => {
    const { writer, written } = setup()
    writer.replay({ data: 'abc', end: 3, answered: 0 })
    writer.add({ data: 'bcde', offset: 1 })
    writer.add({ data: 'ef', offset: 4 })
    expect(written).toEqual(['abc', 'de', 'f'])
  })

  it('writes the replay as it is: it may start with modes, and later than offset 0', () => {
    const { writer, written } = setup()
    writer.replay({ data: '\x1b[?2004hkept', end: 1004, answered: 0 })
    writer.add({ data: 'pt', offset: 1002 })
    writer.add({ data: '!', offset: 1004 })
    expect(written).toEqual(['\x1b[?2004hkept', '!'])
  })

  it('writes everything that came as events when there is no replay', () => {
    const { writer, written } = setup()
    writer.add({ data: 'No background session abc\r\n', offset: 0 })
    writer.add({ data: exitLine(1), offset: null })
    writer.replay(null)
    expect(written).toEqual(['No background session abc\r\n', exitLine(1)])
  })

  it('always writes the exit line, after the output before it', () => {
    const { writer, written } = setup()
    writer.add({ data: 'bye', offset: 3 })
    writer.add({ data: exitLine(0), offset: null })
    writer.replay({ data: 'hi bye', end: 6, answered: 0 })
    expect(written).toEqual(['hi bye', exitLine(0)])
  })

  it('writes the part of the replay an earlier xterm had as answered, the rest as new (#127)', () => {
    const { writer, written, answered } = setup()
    // The earlier xterm had the program's device attributes query, and answered it.
    writer.replay({ data: 'Attached\r\n\x1b[cheard: hi\r\n', end: 24, answered: 13 })
    writer.add({ data: '\x1b[c', offset: 24 })
    expect(written).toEqual(['Attached\r\n\x1b[c', 'heard: hi\r\n', '\x1b[c'])
    expect(answered).toEqual(['Attached\r\n\x1b[c'])
  })

  it('writes the whole replay as new when no xterm had it yet, as at app start (#127)', () => {
    const { writer, written, answered } = setup()
    writer.replay({ data: 'Attached\r\n\x1b[c', end: 13, answered: 0 })
    expect(written).toEqual(['Attached\r\n\x1b[c'])
    expect(answered).toEqual([])
  })

  it('writes the whole replay as answered when an earlier xterm had all of it (#127)', () => {
    const { writer, written, answered } = setup()
    writer.replay({ data: '\x1b[c> ', end: 5, answered: 5 })
    writer.add({ data: 'new', offset: 5 })
    expect(written).toEqual(['\x1b[c> ', 'new'])
    expect(answered).toEqual(['\x1b[c> '])
  })

  it('finds where the new output starts from the end of the replay, after its modes (#127)', () => {
    const { writer, written, answered } = setup()
    writer.replay({ data: '\x1b[?2004hkept', end: 1004, answered: 1002 })
    expect(written).toEqual(['\x1b[?2004hke', 'pt'])
    expect(answered).toEqual(['\x1b[?2004hke'])

    // What an earlier xterm had ends before what is kept: none of the replay was answered.
    const before = setup()
    before.writer.replay({ data: '\x1b[?2004hkept', end: 1004, answered: 990 })
    expect(before.written).toEqual(['\x1b[?2004hkept'])
    expect(before.answered).toEqual([])
  })

  it('counts only the first replay', () => {
    const { writer, written } = setup()
    writer.replay({ data: 'one', end: 3, answered: 0 })
    writer.replay({ data: 'one', end: 3, answered: 0 })
    writer.replay(null)
    expect(written).toEqual(['one'])
  })
})
