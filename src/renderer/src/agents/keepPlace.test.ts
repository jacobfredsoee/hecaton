import { describe, expect, it } from 'vitest'
import { keptScrollTop } from './keepPlace'

describe('keptScrollTop (#170)', () => {
  const before = {
    scrollTop: 300,
    rows: [
      { row: 'chat-5', top: 120 },
      { row: 'chat-6', top: 179 }
    ]
  }

  it('scrolls by how far the rows in view moved when one comes in on top', () => {
    // A row 59 px high came in above them.
    const tops = new Map([
      ['chat-9', -240],
      ['chat-5', 179],
      ['chat-6', 238]
    ])
    expect(keptScrollTop(before, { scrollTop: 300, tops })).toBe(359)
  })

  it('makes up for the area moving up the window too', () => {
    // A running row 27 px high left the area above, and a row 59 px high came in on top.
    const tops = new Map([
      ['chat-5', 152],
      ['chat-6', 211]
    ])
    expect(keptScrollTop(before, { scrollTop: 300, tops })).toBe(332)
  })

  it('scrolls back when rows above them went away', () => {
    const tops = new Map([
      ['chat-5', 61],
      ['chat-6', 120]
    ])
    expect(keptScrollTop(before, { scrollTop: 300, tops })).toBe(241)
  })

  it('goes by the next row in view when the first is no longer listed', () => {
    const tops = new Map([['chat-6', 150]])
    expect(keptScrollTop(before, { scrollTop: 300, tops })).toBe(271)
  })

  it('leaves the area at its top, so what comes in on top shows', () => {
    const atTop = { scrollTop: 0, rows: [{ row: 'chat-1', top: 40 }] }
    expect(keptScrollTop(atTop, { scrollTop: 0, tops: new Map([['chat-1', 99]]) })).toBeNull()
  })

  it('leaves it when nothing moved, or none of the rows is still listed', () => {
    const tops = new Map([
      ['chat-5', 120],
      ['chat-6', 179]
    ])
    expect(keptScrollTop(before, { scrollTop: 300, tops })).toBeNull()
    expect(keptScrollTop(before, { scrollTop: 300, tops: new Map() })).toBeNull()
    expect(keptScrollTop({ scrollTop: 300, rows: [] }, { scrollTop: 300, tops })).toBeNull()
  })

  it('never scrolls above the top', () => {
    const tops = new Map([['chat-5', -500]])
    expect(keptScrollTop(before, { scrollTop: 300, tops })).toBe(0)
  })
})
