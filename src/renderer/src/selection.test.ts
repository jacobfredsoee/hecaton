import { describe, expect, it } from 'vitest'
import { NO_PROJECT, withChoice, type PerProject, type Selection } from './selection'

const chat: Selection = { kind: 'agent', sessionId: 'session-1' }
const other: Selection = { kind: 'agent', sessionId: 'session-2' }
const dev: Selection = { kind: 'dev', terminalId: 'terminal-1' }

describe('withChoice', () => {
  it('sets the project selection', () => {
    expect(withChoice<Selection>({}, 'memini', chat)).toEqual({ memini: chat })
  })

  it('replaces what the project had selected', () => {
    expect(withChoice<Selection>({ memini: chat }, 'memini', dev)).toEqual({ memini: dev })
    expect(withChoice<Selection>({ memini: dev }, 'memini', { kind: 'trust' })).toEqual({
      memini: { kind: 'trust' }
    })
  })

  it('clears the project selection with null', () => {
    expect(withChoice<Selection>({ memini: chat }, 'memini', null)).toEqual({})
    expect(withChoice<Selection>({}, 'memini', null)).toEqual({})
  })

  it('leaves every other project alone', () => {
    const current: PerProject<Selection> = { memini: chat, shop: other }
    expect(withChoice(current, 'memini', dev)).toEqual({ memini: dev, shop: other })
    expect(withChoice(current, 'memini', null)).toEqual({ shop: other })
    expect(withChoice(current, 'website', chat)).toEqual({
      memini: chat,
      shop: other,
      website: chat
    })
  })

  it('keeps the window with no project apart from every project', () => {
    const current: PerProject<Selection> = { memini: chat }
    const next = withChoice(current, NO_PROJECT, dev)
    expect(next).toEqual({ memini: chat, [NO_PROJECT]: dev })
    expect(withChoice(next, 'memini', null)).toEqual({ [NO_PROJECT]: dev })
  })

  it('returns a new record and leaves the one it was given unchanged', () => {
    const current: PerProject<Selection> = { memini: chat }
    const next = withChoice(current, 'shop', other)
    expect(next).not.toBe(current)
    expect(current).toEqual({ memini: chat })
  })

  it('keeps the selected issue per project the same way (#85)', () => {
    const issues: PerProject<string> = { memini: 'fredsoe-io/memini#7' }
    expect(withChoice(issues, 'shop', 'fredsoe-io/shop#3')).toEqual({
      memini: 'fredsoe-io/memini#7',
      shop: 'fredsoe-io/shop#3'
    })
    expect(withChoice(issues, 'memini', null)).toEqual({})
  })
})
