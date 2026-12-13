// The list of the Model field (#164): which entries it offers, the default
// (#169) and Claude Code's aliases, and which one is highlighted, as plain
// data. The field itself is `ModelInput`; it only renders what these decide.

import { MODEL_ALIASES } from '../../../shared/models'

/**
 * An entry of the list: the value the field gets when it is picked, and its
 * text. An alias is both; the default is the empty value, with the field's
 * placeholder as its text.
 */
export interface ListEntry {
  value: string
  text: string
}

/** The value of the default entry: empty, which means the default (#39). */
export const DEFAULT_VALUE = ''

/**
 * What the list holds (#169): first the default, with the same text as the
 * field's placeholder, such as "Default model" or "Role file: opus", then the
 * aliases.
 */
export function listEntries(
  placeholder: string,
  aliases: readonly string[] = MODEL_ALIASES
): readonly ListEntry[] {
  return [
    { value: DEFAULT_VALUE, text: placeholder },
    ...aliases.map((alias) => ({ value: alias, text: alias }))
  ]
}

/**
 * How the list came to be open: `opened` by its arrow, Alt+Down or Down, which
 * offers every entry whatever the field holds; or `typed`, which offers those
 * whose text contains what was typed.
 */
export type ListOpening = 'opened' | 'typed'

/**
 * The entries the list offers. Opened: all of them, so a field holding `opus`
 * still offers the default and the other aliases. Typed: the ones whose text
 * contains what was typed, ignoring case and spaces around it, so "def" offers
 * "Default model", and all of them for an empty field. When the text is
 * already the one alias it matches, there is nothing else to offer.
 */
export function shownEntries(
  text: string,
  opening: ListOpening,
  entries: readonly ListEntry[]
): readonly ListEntry[] {
  if (opening === 'opened') return entries
  const typed = text.trim().toLowerCase()
  const matches = entries.filter((entry) => entry.text.toLowerCase().includes(typed))
  return matches.length === 1 && matches[0]?.value === typed ? [] : matches
}

/** The list: closed (null), or open and how, with the value of the highlighted entry if any. */
export interface ListState {
  opening: ListOpening | null
  active: string | null
}

export const CLOSED: ListState = { opening: null, active: null }

/**
 * What happens to the list.
 * - `open`: the arrow or Alt+Down (`highlight: 'current'`), or Down while it is
 *   closed (`highlight: 'first'`). The current value's entry is highlighted:
 *   the default for an empty field, or its alias. Else Down highlights the
 *   first entry.
 * - `type`: the text changed by typing. Nothing is highlighted, so Enter keeps
 *   what was typed until an entry is chosen.
 * - `move`: Down (1) or Up (-1) while it is open, round the ends.
 * - `hover`: the pointer is over the entry with this value.
 * - `close`: a pick, Escape, Tab or a click outside.
 */
export type ListEvent =
  | { kind: 'open'; highlight: 'current' | 'first' }
  | { kind: 'type' }
  | { kind: 'move'; by: 1 | -1 }
  | { kind: 'hover'; value: string }
  | { kind: 'close' }

/** Whether an entry is the field's current value: the default when the field is empty. */
export function isCurrent(entry: ListEntry, text: string): boolean {
  return entry.value === text.trim()
}

/** The list after an event, for the text in the field at that moment. */
export function listAfter(
  state: ListState,
  event: ListEvent,
  text: string,
  entries: readonly ListEntry[]
): ListState {
  switch (event.kind) {
    case 'open': {
      const current = entries.find((entry) => isCurrent(entry, text))
      const active = current
        ? current.value
        : event.highlight === 'first'
          ? (entries[0]?.value ?? null)
          : null
      return { opening: 'opened', active }
    }
    case 'type':
      return { opening: 'typed', active: null }
    case 'move': {
      if (state.opening === null) return state
      const shown = shownEntries(text, state.opening, entries)
      if (shown.length === 0) return state
      const at = state.active === null ? -1 : shown.findIndex((e) => e.value === state.active)
      const next =
        at === -1
          ? event.by === 1
            ? 0
            : shown.length - 1
          : (at + event.by + shown.length) % shown.length
      return { ...state, active: shown[next]?.value ?? null }
    }
    case 'hover':
      return state.opening === null ? state : { ...state, active: event.value }
    case 'close':
      return CLOSED
  }
}

/** What the field shows of the list: the entries offered, and the value of the highlighted one among them. */
export function listView(
  state: ListState,
  text: string,
  entries: readonly ListEntry[]
): { shown: readonly ListEntry[]; active: string | null } {
  const shown = state.opening === null ? [] : shownEntries(text, state.opening, entries)
  const active =
    state.active !== null && shown.some((entry) => entry.value === state.active)
      ? state.active
      : null
  return { shown, active }
}

/** A size, in pixels. */
export interface Size {
  width: number
  height: number
}

/** The field's place in the window, as `getBoundingClientRect` gives it. */
export interface FieldBox {
  top: number
  bottom: number
  left: number
}

/** The space between the field and its list. */
const LIST_GAP = 2

/**
 * Where the list goes, in the window's coordinates: under the field, or over
 * it when only there it fits, and moved left so it does not run past the
 * window's right edge.
 */
export function listPlace(field: FieldBox, list: Size, view: Size): { top: number; left: number } {
  const fitsUnder = field.bottom + LIST_GAP + list.height <= view.height
  const fitsOver = field.top - LIST_GAP - list.height >= 0
  const top = !fitsUnder && fitsOver ? field.top - LIST_GAP - list.height : field.bottom + LIST_GAP
  const left = Math.max(0, Math.min(field.left, view.width - list.width))
  return { top, left }
}
