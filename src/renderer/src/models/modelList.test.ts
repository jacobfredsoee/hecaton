import { describe, expect, it } from 'vitest'
import { MODEL_ALIASES } from '../../../shared/models'
import {
  CLOSED,
  isCurrent,
  listAfter,
  listEntries,
  listPlace,
  listView,
  shownEntries,
  type ListEntry,
  type ListEvent,
  type ListState
} from './modelList'

const ALL = ['fable', 'opus', 'sonnet', 'haiku']

// The agent bar's field (#165): its placeholder, and so its default entry, says "Default model".
const ENTRIES = listEntries('Default model')

/** What an entry says, as the list shows it. */
const texts = (entries: readonly ListEntry[]): string[] => entries.map((entry) => entry.text)

const shown = (text: string, opening: 'opened' | 'typed'): string[] =>
  texts(shownEntries(text, opening, ENTRIES))

const after = (state: ListState, event: ListEvent, text: string): ListState =>
  listAfter(state, event, text, ENTRIES)

const view = (state: ListState, text: string): { shown: string[]; active: string | null } => {
  const { shown, active } = listView(state, text, ENTRIES)
  return { shown: texts(shown), active }
}

describe('the entries of the Model list (#164, #169)', () => {
  it("are Claude Code's four aliases", () => {
    expect(MODEL_ALIASES).toEqual(ALL)
  })

  it("are the default first, with the text of the field's placeholder, then the aliases", () => {
    expect(ENTRIES).toEqual([
      { value: '', text: 'Default model' },
      { value: 'fable', text: 'fable' },
      { value: 'opus', text: 'opus' },
      { value: 'sonnet', text: 'sonnet' },
      { value: 'haiku', text: 'haiku' }
    ])
    // Whatever the placeholder says: in Model and effort, and for a role in the settings.
    expect(listEntries('Default')[0]).toEqual({ value: '', text: 'Default' })
    expect(listEntries('Role file: opus')[0]).toEqual({ value: '', text: 'Role file: opus' })
  })
})

describe('the entries the Model list offers (#164, #169)', () => {
  it('are all of them, the default first, when the list is opened, whatever the field holds', () => {
    for (const text of ['', 'opus', 'so', 'claude-opus-5-5', 'Opus 5']) {
      expect(shown(text, 'opened')).toEqual(['Default model', ...ALL])
    }
  })

  it('are all of them, the default first, when nothing is typed', () => {
    expect(shown('', 'typed')).toEqual(['Default model', ...ALL])
    expect(shown('  ', 'typed')).toEqual(['Default model', ...ALL])
  })

  it('are the ones that contain what was typed', () => {
    expect(shown('so', 'typed')).toEqual(['sonnet'])
    expect(shown('ku', 'typed')).toEqual(['haiku'])
    expect(shown('op', 'typed')).toEqual(['opus'])
  })

  it('hold the default only when what was typed is in its text, like the aliases', () => {
    expect(shown('def', 'typed')).toEqual(['Default model'])
    expect(shown('model', 'typed')).toEqual(['Default model'])
    expect(shown('o', 'typed')).toEqual(['Default model', 'opus', 'sonnet'])
    expect(shown('a', 'typed')).toEqual(['Default model', 'fable', 'haiku'])
    expect(shown('fa', 'typed')).toEqual(['Default model', 'fable'])
    expect(shown('son', 'typed')).toEqual(['sonnet'])
  })

  it('ignore case and the spaces around what was typed', () => {
    expect(shown('SO', 'typed')).toEqual(['sonnet'])
    expect(shown(' son ', 'typed')).toEqual(['sonnet'])
    expect(shown('DEF', 'typed')).toEqual(['Default model'])
  })

  it('are none for a full model name, which is typed and kept as it is (#39)', () => {
    expect(shown('claude-opus-5-5', 'typed')).toEqual([])
    expect(shown('opus[1m]', 'typed')).toEqual([])
  })

  it('are none when what was typed is already the one alias it matches', () => {
    expect(shown('opus', 'typed')).toEqual([])
    expect(shown('sonnet', 'typed')).toEqual([])
    // Still offered when it is not the only match.
    expect(shown('opu', 'typed')).toEqual(['opus'])
  })

  it('hold the default when what was typed is in its text, whatever its text is', () => {
    const role = listEntries('Role file: opus')
    expect(texts(shownEntries('role', 'typed', role))).toEqual(['Role file: opus'])
    expect(texts(shownEntries('opus', 'typed', role))).toEqual(['Role file: opus', 'opus'])
  })
})

describe('the current entry of the Model list (#169)', () => {
  const [defaultEntry, fable] = ENTRIES as [ListEntry, ListEntry]

  it('is the default when the field is empty', () => {
    expect(isCurrent(defaultEntry, '')).toBe(true)
    expect(isCurrent(defaultEntry, '  ')).toBe(true)
    expect(isCurrent(fable, '')).toBe(false)
  })

  it('is the alias the field holds, and not the default then', () => {
    expect(isCurrent(fable, 'fable')).toBe(true)
    expect(isCurrent(defaultEntry, 'fable')).toBe(false)
  })

  it('is none for a full model name', () => {
    expect(ENTRIES.filter((entry) => isCurrent(entry, 'claude-opus-5-5'))).toEqual([])
  })
})

describe('the highlighted entry of the Model list (#164, #169)', () => {
  const opened: ListState = { opening: 'opened', active: null }

  it('is the current value when the list is opened on an alias', () => {
    expect(after(CLOSED, { kind: 'open', highlight: 'current' }, 'opus')).toEqual({
      opening: 'opened',
      active: 'opus'
    })
    expect(after(CLOSED, { kind: 'open', highlight: 'first' }, 'sonnet')).toEqual({
      opening: 'opened',
      active: 'sonnet'
    })
  })

  it('is the default when the list is opened on an empty field, the current value', () => {
    expect(after(CLOSED, { kind: 'open', highlight: 'current' }, '')).toEqual({
      opening: 'opened',
      active: ''
    })
    expect(after(CLOSED, { kind: 'open', highlight: 'first' }, '')).toEqual({
      opening: 'opened',
      active: ''
    })
  })

  it('is the first entry, the default, when Down opens the list on a full model name', () => {
    expect(after(CLOSED, { kind: 'open', highlight: 'first' }, 'claude-opus-5-5')).toEqual({
      opening: 'opened',
      active: ''
    })
  })

  it('is none when the arrow or Alt+Down opens the list on a full model name', () => {
    expect(after(CLOSED, { kind: 'open', highlight: 'current' }, 'claude-opus-5-5')).toEqual(opened)
  })

  it('is none after typing, so Enter keeps what was typed', () => {
    const state = after({ opening: 'opened', active: 'opus' }, { kind: 'type' }, 'so')
    expect(state).toEqual({ opening: 'typed', active: null })
    expect(view(state, 'so')).toEqual({ shown: ['sonnet'], active: null })
  })

  it('moves down and up through the entries offered, round the ends', () => {
    const down = (state: ListState, text = ''): ListState =>
      after(state, { kind: 'move', by: 1 }, text)
    const up = (state: ListState, text = ''): ListState =>
      after(state, { kind: 'move', by: -1 }, text)
    expect(down(opened).active).toBe('')
    expect(up(opened).active).toBe('haiku')
    expect(down(down(opened)).active).toBe('fable')
    expect(down({ opening: 'opened', active: '' }).active).toBe('fable')
    expect(up({ opening: 'opened', active: 'fable' }).active).toBe('')
    expect(down({ opening: 'opened', active: 'haiku' }).active).toBe('')
    expect(up({ opening: 'opened', active: '' }).active).toBe('haiku')
    // Only through those offered for what was typed.
    const typed: ListState = { opening: 'typed', active: null }
    expect(down(typed, 'o').active).toBe('')
    expect(down(down(typed, 'o'), 'o').active).toBe('opus')
    expect(down(down(down(typed, 'o'), 'o'), 'o').active).toBe('sonnet')
    expect(down(down(down(down(typed, 'o'), 'o'), 'o'), 'o').active).toBe('')
    expect(down(typed, 'so').active).toBe('sonnet')
    expect(down(down(typed, 'so'), 'so').active).toBe('sonnet')
  })

  it('does not move while the list is closed or offers nothing', () => {
    expect(after(CLOSED, { kind: 'move', by: 1 }, '')).toEqual(CLOSED)
    const typed: ListState = { opening: 'typed', active: null }
    expect(after(typed, { kind: 'move', by: 1 }, 'claude-opus-5-5')).toEqual(typed)
  })

  it('follows the pointer while the list is open, also onto the default', () => {
    expect(after(opened, { kind: 'hover', value: 'sonnet' }, '')).toEqual({
      opening: 'opened',
      active: 'sonnet'
    })
    expect(after(opened, { kind: 'hover', value: '' }, 'opus')).toEqual({
      opening: 'opened',
      active: ''
    })
    expect(after(CLOSED, { kind: 'hover', value: 'sonnet' }, '')).toEqual(CLOSED)
  })

  it('is gone when the list closes', () => {
    expect(after({ opening: 'opened', active: 'opus' }, { kind: 'close' }, 'opus')).toEqual(CLOSED)
  })
})

describe('what the Model field shows of its list (#164, #169)', () => {
  it('shows nothing while the list is closed', () => {
    expect(view(CLOSED, 'opus')).toEqual({ shown: [], active: null })
  })

  it('shows the default and every alias when opened with opus in the field, opus highlighted', () => {
    const state = after(CLOSED, { kind: 'open', highlight: 'current' }, 'opus')
    expect(view(state, 'opus')).toEqual({ shown: ['Default model', ...ALL], active: 'opus' })
  })

  it('shows the default and every alias when opened on an empty field, the default highlighted', () => {
    const state = after(CLOSED, { kind: 'open', highlight: 'current' }, '')
    expect(view(state, '')).toEqual({ shown: ['Default model', ...ALL], active: '' })
  })

  it('drops a highlight the typed text no longer offers', () => {
    expect(view({ opening: 'typed', active: 'opus' }, 'so')).toEqual({
      shown: ['sonnet'],
      active: null
    })
    expect(view({ opening: 'typed', active: '' }, 'so')).toEqual({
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
