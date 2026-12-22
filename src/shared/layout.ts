// The window's layout (docs/wiki/terminal-pane.md): the widths of the side
// panes (#75), the height of the strip under a team agent's terminal (#522),
// and whether the project box on top of the issue list is open (#126,
// docs/wiki/projects-and-repos.md). The agents pane on the left and the issue
// list on the right have a chosen width each; the terminal takes what is left.
// The strip has a chosen largest height; the terminal takes what is left above
// it. Pure: the window measures, these functions decide.

/** A side pane whose width can be chosen. */
export type SidePane = 'agents' | 'issues'

/** A width in CSS pixels for each side pane. */
export interface PaneWidths {
  agents: number
  issues: number
}

/** The layout the main process keeps in layout.json. One for the whole app, not one per project. */
export interface Layout {
  paneWidths: PaneWidths
  /** The strip's largest height under a team agent's terminal (#522). */
  stripHeight: number
  /** Whether the project box shows its repos (#126). Collapsed, it shows only the folder and Rescan. */
  projectBoxOpen: boolean
}

export const DEFAULT_PANE_WIDTHS: Readonly<PaneWidths> = { agents: 240, issues: 320 }

/** The project box starts collapsed (#126). */
export const DEFAULT_PROJECT_BOX_OPEN = false

/** No side pane is ever shown narrower than this. */
export const MIN_PANE_WIDTHS: Readonly<PaneWidths> = { agents: 180, issues: 220 }

/** An upper bound for a chosen width, so a stored value stays sane. The window limits it further. */
export const MAX_PANE_WIDTH = 4000

/**
 * The terminal keeps at least this much. With the window's own minimum width
 * of 900, the default widths always fit next to it.
 */
export const TERMINAL_MIN_WIDTH = 320

/**
 * The strip's chosen height to start with. In a window of the default height,
 * 900, it fits over the terminal's minimum. In the shortest window, 600, the
 * strip gives up height down to its minimum.
 */
export const DEFAULT_STRIP_HEIGHT = 240

/** The layout before the main process has said what it keeps (#524): each part at its default. */
export const DEFAULT_LAYOUT: Readonly<Layout> = {
  paneWidths: DEFAULT_PANE_WIDTHS,
  stripHeight: DEFAULT_STRIP_HEIGHT,
  projectBoxOpen: DEFAULT_PROJECT_BOX_OPEN
}

/** No strip is ever capped lower than this: room for its facts row. */
export const MIN_STRIP_HEIGHT = 80

/** An upper bound for a chosen height, so a stored value stays sane. The window limits it further. */
export const MAX_STRIP_HEIGHT = 4000

/** The terminal keeps at least this much height over the strip. */
export const TERMINAL_MIN_HEIGHT = 200

/** How far an arrow key moves a handle, and with Shift held. */
export const PANE_KEY_STEP = 16
export const PANE_KEY_STEP_LARGE = 64

export function otherPane(pane: SidePane): SidePane {
  return pane === 'agents' ? 'issues' : 'agents'
}

/** A chosen width made whole and kept within the pane's limits. */
export function clampPaneWidth(pane: SidePane, width: number): number {
  if (!Number.isFinite(width)) return DEFAULT_PANE_WIDTHS[pane]
  return clamp(Math.round(width), MIN_PANE_WIDTHS[pane], MAX_PANE_WIDTH)
}

/**
 * The widths the side panes are shown at, for the chosen widths and the width
 * of the area the three panes share. The chosen widths are shown as they are
 * when they leave the terminal its minimum. When the area is too narrow, both
 * panes give up width in proportion to how far each is above its own minimum,
 * so the chosen widths come back as soon as there is room again. No pane goes
 * below its minimum, even if the terminal then gets less than its own.
 */
export function shownPaneWidths(chosen: PaneWidths, total: number): PaneWidths {
  const agents = clampPaneWidth('agents', chosen.agents)
  const issues = clampPaneWidth('issues', chosen.issues)
  const floor = MIN_PANE_WIDTHS.agents + MIN_PANE_WIDTHS.issues
  const room = Math.max(Math.floor(total - TERMINAL_MIN_WIDTH), floor)
  const excess = agents + issues - room
  if (excess <= 0) return { agents, issues }
  // Both are whole numbers, and excess <= the slack of the two together.
  const agentsSlack = agents - MIN_PANE_WIDTHS.agents
  const slack = agentsSlack + (issues - MIN_PANE_WIDTHS.issues)
  const agentsCut = Math.round((excess * agentsSlack) / slack)
  return { agents: agents - agentsCut, issues: issues - (excess - agentsCut) }
}

/** The widest a pane can be next to the other pane's shown width, leaving the terminal its minimum. */
export function maxPaneWidth(shown: PaneWidths, pane: SidePane, total: number): number {
  const room = Math.floor(total - TERMINAL_MIN_WIDTH - shown[otherPane(pane)])
  return clamp(room, MIN_PANE_WIDTHS[pane], MAX_PANE_WIDTH)
}

/**
 * The widths after moving a pane's handle so that the pane would be `wanted`
 * wide. A move chooses what you see: the other pane keeps its shown width,
 * and the moved one stays within its limits and leaves the terminal its
 * minimum. So the moved pane is shown exactly as wide as it is chosen.
 */
export function movePaneWidth(
  shown: PaneWidths,
  pane: SidePane,
  wanted: number,
  total: number
): PaneWidths {
  const width = clamp(Math.round(wanted), MIN_PANE_WIDTHS[pane], maxPaneWidth(shown, pane, total))
  return { ...shown, [pane]: width }
}

/** The chosen widths with one pane back at its default. The other keeps its choice. */
export function resetPaneWidth(chosen: PaneWidths, pane: SidePane): PaneWidths {
  return { ...chosen, [pane]: DEFAULT_PANE_WIDTHS[pane] }
}

/**
 * The widths after a key pressed on a pane's handle, or null for a key the
 * handle does not use. The handle sits on the pane's inner edge, so on the
 * agents pane Right makes it wider and on the issue list Left does. Home and
 * End give the pane its smallest and its largest width.
 */
export function keyPaneWidths(
  shown: PaneWidths,
  pane: SidePane,
  key: { key: string; shiftKey: boolean },
  total: number
): PaneWidths | null {
  const step = key.shiftKey ? PANE_KEY_STEP_LARGE : PANE_KEY_STEP
  const wider = pane === 'agents' ? 'ArrowRight' : 'ArrowLeft'
  const narrower = pane === 'agents' ? 'ArrowLeft' : 'ArrowRight'
  switch (key.key) {
    case wider:
      return movePaneWidth(shown, pane, shown[pane] + step, total)
    case narrower:
      return movePaneWidth(shown, pane, shown[pane] - step, total)
    case 'Home':
      return movePaneWidth(shown, pane, MIN_PANE_WIDTHS[pane], total)
    case 'End':
      return movePaneWidth(shown, pane, MAX_PANE_WIDTH, total)
    default:
      return null
  }
}

/** A chosen strip height made whole and kept within the strip's limits. */
export function clampStripHeight(height: number): number {
  if (!Number.isFinite(height)) return DEFAULT_STRIP_HEIGHT
  return clamp(Math.round(height), MIN_STRIP_HEIGHT, MAX_STRIP_HEIGHT)
}

/**
 * The tallest the strip can be in a middle `total` high, the height the
 * terminal and the strip share, leaving the terminal its minimum. Never below
 * the strip's own minimum, even if the terminal then gets less than its own.
 */
export function maxStripHeight(total: number): number {
  return clamp(Math.floor(total - TERMINAL_MIN_HEIGHT), MIN_STRIP_HEIGHT, MAX_STRIP_HEIGHT)
}

/**
 * The strip's largest height now: the chosen height, lower while the middle is
 * too short for it, so that the chosen height comes back as soon as there is
 * room again. Never below the strip's minimum.
 */
export function largestStripHeight(chosen: number, total: number): number {
  return Math.min(clampStripHeight(chosen), maxStripHeight(total))
}

/**
 * The height the strip is shown at (#522), for its chosen height, the height
 * of the middle and the height of its content. The chosen height is the
 * strip's largest: a strip whose content is shorter is as short as its
 * content, and one with more scrolls inside it. When the middle is too short
 * for the chosen height, the strip gives up height down to its minimum.
 */
export function shownStripHeight(chosen: number, total: number, content: number): number {
  return Math.max(0, Math.min(Math.ceil(content), largestStripHeight(chosen, total)))
}

/**
 * The chosen height after moving the strip's handle so that the strip would be
 * `wanted` high: within the strip's limits, leaving the terminal its minimum.
 */
export function moveStripHeight(wanted: number, total: number): number {
  return clamp(Math.round(wanted), MIN_STRIP_HEIGHT, maxStripHeight(total))
}

/**
 * The chosen height after a key pressed on the strip's handle, from the height
 * it is shown at, or null for a key the handle does not use. The handle is on
 * the strip's top edge, so Up makes it taller. Home and End give the strip its
 * smallest and its largest height.
 */
export function keyStripHeight(
  shown: number,
  key: { key: string; shiftKey: boolean },
  total: number
): number | null {
  const step = key.shiftKey ? PANE_KEY_STEP_LARGE : PANE_KEY_STEP
  switch (key.key) {
    case 'ArrowUp':
      return moveStripHeight(shown + step, total)
    case 'ArrowDown':
      return moveStripHeight(shown - step, total)
    case 'Home':
      return MIN_STRIP_HEIGHT
    case 'End':
      return maxStripHeight(total)
    default:
      return null
  }
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(Math.max(value, min), Math.max(min, max))
}
