// The list of the Model field (#164): which of Claude Code's aliases it offers,
// and which one is highlighted, as plain data. The field itself is
// `ModelInput`; it only renders what these decide.

import { MODEL_ALIASES } from '../../../shared/models'

/**
 * How the list came to be open: `opened` by its arrow, Alt+Down or Down, which
 * offers every alias whatever the field holds; or `typed`, which offers those
 * that contain what was typed.
 */
export type ListOpening = 'opened' | 'typed'

/**
 * The aliases the list offers. Opened: all of them, so a field holding `opus`
 * still offers the others. Typed: the ones that contain the text, ignoring
 * case and spaces around it, and all of them for an empty field. When the text
 * is already the one alias it matches, there is nothing else to offer.
 */
export function shownAliases(
  text: string,
  opening: ListOpening,
  aliases: readonly string[] = MODEL_ALIASES
): readonly string[] {
  if (opening === 'opened') return aliases
  const typed = text.trim().toLowerCase()
  const matches = aliases.filter((alias) => alias.includes(typed))
  return matches.length === 1 && matches[0] === typed ? [] : matches
}

/** The list: closed (null), or open and how, with the highlighted alias if any. */
export interface ListState {
  opening: ListOpening | null
  active: string | null
}

export const CLOSED: ListState = { opening: null, active: null }

/**
 * What happens to the list.
 * - `open`: the arrow or Alt+Down (`highlight: 'current'`), or Down while it is
 *   closed (`highlight: 'first'`). The current value is highlighted if it is
 *   an alias; else Down highlights the first.
 * - `type`: the text changed by typing. Nothing is highlighted, so Enter keeps
 *   what was typed until an alias is chosen.
 * - `move`: Down (1) or Up (-1) while it is open, round the ends.
 * - `hover`: the pointer is over an alias.
 * - `close`: a pick, Escape, Tab or a click outside.
 */
export type ListEvent =
  | { kind: 'open'; highlight: 'current' | 'first' }
  | { kind: 'type' }
  | { kind: 'move'; by: 1 | -1 }
  | { kind: 'hover'; alias: string }
  | { kind: 'close' }

/** The list after an event, for the text in the field at that moment. */
export function listAfter(
  state: ListState,
  event: ListEvent,
  text: string,
  aliases: readonly string[] = MODEL_ALIASES
): ListState {
  switch (event.kind) {
    case 'open': {
      const current = text.trim()
      const active = aliases.includes(current)
        ? current
        : event.highlight === 'first'
          ? (aliases[0] ?? null)
          : null
      return { opening: 'opened', active }
    }
    case 'type':
      return { opening: 'typed', active: null }
    case 'move': {
      if (state.opening === null) return state
      const shown = shownAliases(text, state.opening, aliases)
      if (shown.length === 0) return state
      const at = state.active === null ? -1 : shown.indexOf(state.active)
      const next =
        at === -1
          ? event.by === 1
            ? 0
            : shown.length - 1
          : (at + event.by + shown.length) % shown.length
      return { ...state, active: shown[next] ?? null }
    }
    case 'hover':
      return state.opening === null ? state : { ...state, active: event.alias }
    case 'close':
      return CLOSED
  }
}

/** What the field shows of the list: the aliases offered, and the highlighted one among them. */
export function listView(
  state: ListState,
  text: string,
  aliases: readonly string[] = MODEL_ALIASES
): { shown: readonly string[]; active: string | null } {
  const shown = state.opening === null ? [] : shownAliases(text, state.opening, aliases)
  const active = state.active !== null && shown.includes(state.active) ? state.active : null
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
