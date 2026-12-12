import { describe, expect, it } from 'vitest'
import { exitLine } from './early'
import { OutputWriter } from './writer'

function setup() {
  const written: string[] = []
  const writer = new OutputWriter((data) => written.push(data))
  return { writer, written, screen: () => written.join('') }
}

describe('OutputWriter', () => {
  it('writes nothing until the replay is in, then the replay first', () => {
    const { writer, written } = setup()
    writer.add({ data: 'live', offset: 5 })
    expect(written).toEqual([])
    writer.replay({ data: 'hello', end: 5 })
    expect(written).toEqual(['hello', 'live'])
  })

  it('writes output the replay already had only once, around a reload (#118)', () => {
    const { writer, screen } = setup()
    // Held while the page loaded, and so also in the replay.
    writer.add({ data: 'Attached to chat\r\n', offset: 0 })
    writer.add({ data: 'heard: hi\r\n', offset: 18 })
    writer.replay({ data: 'Attached to chat\r\nheard: hi\r\n', end: 29 })
    // Sent before the replay was made, and arriving after it.
    writer.add({ data: 'heard: hi\r\n', offset: 18 })
    writer.add({ data: '> ', offset: 29 })
    expect(screen()).toBe('Attached to chat\r\nheard: hi\r\n> ')
  })

  it('writes only the part of a piece the replay did not have', () => {
    const { writer, written } = setup()
    writer.replay({ data: 'abc', end: 3 })
    writer.add({ data: 'bcde', offset: 1 })
    writer.add({ data: 'ef', offset: 4 })
    expect(written).toEqual(['abc', 'de', 'f'])
  })

  it('writes the replay as it is: it may start with modes, and later than offset 0', () => {
    const { writer, written } = setup()
    writer.replay({ data: '\x1b[?2004hkept', end: 1004 })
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
    writer.replay({ data: 'hi bye', end: 6 })
    expect(written).toEqual(['hi bye', exitLine(0)])
  })

  it('counts only the first replay', () => {
    const { writer, written } = setup()
    writer.replay({ data: 'one', end: 3 })
    writer.replay({ data: 'one', end: 3 })
    writer.replay(null)
    expect(written).toEqual(['one'])
  })
})
