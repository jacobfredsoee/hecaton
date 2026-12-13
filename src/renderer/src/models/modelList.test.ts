import { describe, expect, it } from 'vitest'
import { MODEL_ALIASES } from '../../../shared/models'
import { CLOSED, listAfter, listPlace, listView, shownAliases, type ListState } from './modelList'

const ALL = ['fable', 'opus', 'sonnet', 'haiku']

describe('the aliases the Model list offers (#164)', () => {
  it("are Claude Code's four aliases", () => {
    expect(MODEL_ALIASES).toEqual(ALL)
  })

  it('are all of them when the list is opened, whatever the field holds', () => {
    for (const text of ['', 'opus', 'so', 'claude-opus-5-5', 'Opus 5']) {
      expect(shownAliases(text, 'opened')).toEqual(ALL)
    }
  })

  it('are the ones that contain what was typed', () => {
    expect(shownAliases('so', 'typed')).toEqual(['sonnet'])
    expect(shownAliases('o', 'typed')).toEqual(['opus', 'sonnet'])
    expect(shownAliases('a', 'typed')).toEqual(['fable', 'haiku'])
    expect(shownAliases('ku', 'typed')).toEqual(['haiku'])
  })

  it('are all of them again once the field is cleared', () => {
    expect(shownAliases('', 'typed')).toEqual(ALL)
    expect(shownAliases('  ', 'typed')).toEqual(ALL)
  })

  it('ignore case and the spaces around what was typed', () => {
    expect(shownAliases('SO', 'typed')).toEqual(['sonnet'])
    expect(shownAliases(' son ', 'typed')).toEqual(['sonnet'])
  })

  it('are none for a full model name, which is typed and kept as it is (#39)', () => {
    expect(shownAliases('claude-opus-5-5', 'typed')).toEqual([])
    expect(shownAliases('opus[1m]', 'typed')).toEqual([])
  })

  it('are none when what was typed is already the one alias it matches', () => {
    expect(shownAliases('opus', 'typed')).toEqual([])
    expect(shownAliases('sonnet', 'typed')).toEqual([])
    // Still offered when it is not the only match.
    expect(shownAliases('opu', 'typed')).toEqual(['opus'])
  })
})

describe('the highlighted alias of the Model list (#164)', () => {
  const opened: ListState = { opening: 'opened', active: null }

  it('is the current value when the list is opened on an alias', () => {
    expect(listAfter(CLOSED, { kind: 'open', highlight: 'current' }, 'opus')).toEqual({
      opening: 'opened',
      active: 'opus'
    })
    expect(listAfter(CLOSED, { kind: 'open', highlight: 'first' }, 'sonnet')).toEqual({
      opening: 'opened',
      active: 'sonnet'
    })
  })

  it('is the first alias when Down opens the list on a field that holds none', () => {
    expect(listAfter(CLOSED, { kind: 'open', highlight: 'first' }, '')).toEqual({
      opening: 'opened',
      active: 'fable'
    })
    expect(listAfter(CLOSED, { kind: 'open', highlight: 'first' }, 'claude-opus-5-5')).toEqual({
      opening: 'opened',
      active: 'fable'
    })
  })

  it('is none when the arrow or Alt+Down opens the list on a field that holds no alias', () => {
    expect(listAfter(CLOSED, { kind: 'open', highlight: 'current' }, '')).toEqual(opened)
  })

  it('is none after typing, so Enter keeps what was typed', () => {
    const state = listAfter({ opening: 'opened', active: 'opus' }, { kind: 'type' }, 'so')
    expect(state).toEqual({ opening: 'typed', active: null })
    expect(listView(state, 'so')).toEqual({ shown: ['sonnet'], active: null })
  })

  it('moves down and up through the aliases offered, round the ends', () => {
    const down = (state: ListState, text = ''): ListState =>
      listAfter(state, { kind: 'move', by: 1 }, text)
    const up = (state: ListState, text = ''): ListState =>
      listAfter(state, { kind: 'move', by: -1 }, text)
    expect(down(opened).active).toBe('fable')
    expect(up(opened).active).toBe('haiku')
    expect(down(down(opened)).active).toBe('opus')
    expect(down({ opening: 'opened', active: 'haiku' }).active).toBe('fable')
    expect(up({ opening: 'opened', active: 'fable' }).active).toBe('haiku')
    // Only through those offered for what was typed.
    const typed: ListState = { opening: 'typed', active: null }
    expect(down(typed, 'o').active).toBe('opus')
    expect(down(down(typed, 'o'), 'o').active).toBe('sonnet')
    expect(down(down(down(typed, 'o'), 'o'), 'o').active).toBe('opus')
  })

  it('does not move while the list is closed or offers nothing', () => {
    expect(listAfter(CLOSED, { kind: 'move', by: 1 }, '')).toEqual(CLOSED)
    const typed: ListState = { opening: 'typed', active: null }
    expect(listAfter(typed, { kind: 'move', by: 1 }, 'claude-opus-5-5')).toEqual(typed)
  })

  it('follows the pointer while the list is open', () => {
    expect(listAfter(opened, { kind: 'hover', alias: 'sonnet' }, '')).toEqual({
      opening: 'opened',
      active: 'sonnet'
    })
    expect(listAfter(CLOSED, { kind: 'hover', alias: 'sonnet' }, '')).toEqual(CLOSED)
  })

  it('is gone when the list closes', () => {
    expect(listAfter({ opening: 'opened', active: 'opus' }, { kind: 'close' }, 'opus')).toEqual(
      CLOSED
    )
  })
})

describe('what the Model field shows of its list (#164)', () => {
  it('shows nothing while the list is closed', () => {
    expect(listView(CLOSED, 'opus')).toEqual({ shown: [], active: null })
  })

  it('shows every alias when opened with opus in the field, opus highlighted', () => {
    const state = listAfter(CLOSED, { kind: 'open', highlight: 'current' }, 'opus')
    expect(listView(state, 'opus')).toEqual({ shown: ALL, active: 'opus' })
  })

  it('drops a highlight the typed text no longer offers', () => {
    expect(listView({ opening: 'typed', active: 'opus' }, 'so')).toEqual({
      shown: ['sonnet'],
      active: null
    })
  })
})

describe('where the Model list goes (#164)', () => {
  const view = { width: 1200, height: 800 }
  const list = { width: 90, height: 100 }

  it('is just under the field, at its left edge', () => {
    expect(listPlace({ top: 100, bottom: 118, left: 40 }, list, view)).toEqual({
      top: 120,
      left: 40
    })
  })

  it('is over the field when there is no room under it', () => {
    expect(listPlace({ top: 700, bottom: 718, left: 40 }, list, view)).toEqual({
      top: 598,
      left: 40
    })
  })

  it('stays under the field when there is no room over it either', () => {
    expect(
      listPlace({ top: 50, bottom: 68, left: 40 }, list, { width: 1200, height: 120 })
    ).toEqual({ top: 70, left: 40 })
  })

  it('does not run past the right edge of the window', () => {
    expect(listPlace({ top: 100, bottom: 118, left: 1150 }, list, view)).toEqual({
      top: 120,
      left: 1110
    })
  })
})
