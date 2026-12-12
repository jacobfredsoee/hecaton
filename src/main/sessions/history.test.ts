import { describe, expect, it } from 'vitest'
import { cutPoint, KEEP_CHARS, OutputHistory } from './history'

describe('OutputHistory', () => {
  it('returns where each piece starts, and replays everything while it is small', () => {
    const history = new OutputHistory()
    expect(history.append('Attached to ')).toBe(0)
    expect(history.append('chat\r\n')).toBe(12)
    expect(history.replay()).toEqual({ data: 'Attached to chat\r\n', end: 18 })
  })

  it('replays nothing for a terminal that printed nothing', () => {
    expect(new OutputHistory().replay()).toEqual({ data: '', end: 0 })
  })

  it('keeps at least the latest output it may keep, at most twice that, from the start of a line', () => {
    const history = new OutputHistory(10)
    for (let line = 0; line < 10; line++) history.append(`line ${line}\n`)
    const { data, end } = history.replay()
    expect(end).toBe(70)
    expect(data.length).toBeGreaterThanOrEqual(10)
    expect(data.length).toBeLessThanOrEqual(20)
    expect(data).toBe('line 8\nline 9\n')
  })

  it('never starts what it keeps inside an escape sequence', () => {
    const history = new OutputHistory(20)
    history.append('\x1b[38;5;123mred\x1b[0m'.repeat(4))
    const { data, end } = history.replay()
    expect(end).toBe(72)
    expect(data).toBe(`\x1b[0m\x1b[38;5;123mred\x1b[0m`)
  })

  it('replays the lasting modes set in output it no longer keeps', () => {
    const history = new OutputHistory(10)
    history.append('\x1b[?2004h\x1b[?1049h\x1b[?25l\x1b[?2026hstart\n')
    history.append('\x1b[?25h\x1b[?1000;1006h\n')
    history.append('x'.repeat(30))
    const { data } = history.replay()
    // Bracketed paste, the alternate screen, the cursor (shown again) and the
    // mouse, in the order they last changed. Synchronized output is a frame,
    // not a lasting mode, and is left out.
    expect(data).toBe(`\x1b[?2004h\x1b[?1049h\x1b[?25h\x1b[?1000h\x1b[?1006h${'x'.repeat(10)}`)
  })

  it('replays a mode turned off again as off', () => {
    const history = new OutputHistory(10)
    history.append('\x1b[?2004h\n')
    history.append('\x1b[?2004l\n')
    history.append('y'.repeat(30))
    expect(history.replay().data).toBe(`\x1b[?2004l${'y'.repeat(10)}`)
  })

  it('keeps half a MiB of characters by default', () => {
    const history = new OutputHistory()
    const line = `${'z'.repeat(1023)}\n`
    for (let n = 0; n < 1200; n++) history.append(line)
    const { data, end } = history.replay()
    expect(end).toBe(1200 * 1024)
    expect(data.length).toBeGreaterThanOrEqual(KEEP_CHARS)
    expect(data.length).toBeLessThanOrEqual(2 * KEEP_CHARS)
  })
})

describe('cutPoint', () => {
  it('keeps more, back to the start of a line or of an escape sequence', () => {
    expect(cutPoint('abc\ndef', 6, 10)).toBe(4)
    expect(cutPoint('abc\x1b[0mdef', 8, 10)).toBe(3)
    expect(cutPoint('abc\ndef', 4, 10)).toBe(4)
  })

  it('cuts where it was asked when there is neither close enough, but never inside a character', () => {
    expect(cutPoint('a\nbcdefgh', 6, 2)).toBe(6)
    expect(cutPoint('abcdef', 2, 10)).toBe(2)
    expect(cutPoint('ab😀c', 3, 10)).toBe(2)
  })
})
