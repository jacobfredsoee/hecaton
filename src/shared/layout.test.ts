import { describe, expect, it } from 'vitest'
import {
  DEFAULT_PANE_WIDTHS,
  MAX_PANE_WIDTH,
  MIN_PANE_WIDTHS,
  PANE_KEY_STEP,
  PANE_KEY_STEP_LARGE,
  TERMINAL_MIN_WIDTH,
  clampPaneWidth,
  keyPaneWidths,
  maxPaneWidth,
  movePaneWidth,
  resetPaneWidth,
  shownPaneWidths
} from './layout'

const terminal = (shown: { agents: number; issues: number }, total: number) =>
  total - shown.agents - shown.issues

describe('shownPaneWidths', () => {
  it('shows the chosen widths when the terminal keeps its minimum', () => {
    expect(shownPaneWidths({ agents: 300, issues: 500 }, 1400)).toEqual({
      agents: 300,
      issues: 500
    })
  })

  it('shows the default widths in the narrowest window', () => {
    // The window cannot be made narrower than 900.
    const shown = shownPaneWidths(DEFAULT_PANE_WIDTHS, 900)
    expect(shown).toEqual(DEFAULT_PANE_WIDTHS)
    expect(terminal(shown, 900)).toBeGreaterThanOrEqual(TERMINAL_MIN_WIDTH)
  })

  it('keeps each pane at its minimum or wider', () => {
    expect(shownPaneWidths({ agents: 10, issues: -5 }, 1400)).toEqual(MIN_PANE_WIDTHS)
  })

  it('keeps a chosen width at the upper bound or narrower', () => {
    expect(shownPaneWidths({ agents: 240, issues: 99_999 }, 99_999).issues).toBe(MAX_PANE_WIDTH)
  })

  it('takes a width that is not a number as the default', () => {
    expect(shownPaneWidths({ agents: Number.NaN, issues: 320 }, 1400)).toEqual(DEFAULT_PANE_WIDTHS)
  })

  describe('in a window too narrow for the chosen widths', () => {
    const chosen = { agents: 400, issues: 600 }

    it('shrinks the panes so the terminal keeps its minimum', () => {
      const shown = shownPaneWidths(chosen, 1000)
      expect(terminal(shown, 1000)).toBe(TERMINAL_MIN_WIDTH)
    })

    it('takes from each pane in proportion to how far it is above its minimum', () => {
      // 320 too wide. Agents is 220 above its minimum and issues 380, so
      // agents gives up 220/600 of it and issues 380/600.
      expect(shownPaneWidths(chosen, 1000)).toEqual({ agents: 283, issues: 397 })
    })

    it('never takes a pane below its minimum', () => {
      const shown = shownPaneWidths({ agents: 180, issues: 900 }, 1000)
      expect(shown.agents).toBe(MIN_PANE_WIDTHS.agents)
      expect(terminal(shown, 1000)).toBe(TERMINAL_MIN_WIDTH)
    })

    it('shows both panes at their minimum when even those leave the terminal too little', () => {
      expect(shownPaneWidths(chosen, 600)).toEqual(MIN_PANE_WIDTHS)
    })

    it('shows the chosen widths again once there is room', () => {
      expect(shownPaneWidths(chosen, 1000)).not.toEqual(chosen)
      expect(shownPaneWidths(chosen, 1320)).toEqual(chosen)
    })

    it('gives whole pixels that add up', () => {
      for (let total = 700; total <= 1400; total += 7) {
        const shown = shownPaneWidths({ agents: 333, issues: 777 }, total)
        expect(Number.isInteger(shown.agents) && Number.isInteger(shown.issues)).toBe(true)
        expect(shown.agents).toBeGreaterThanOrEqual(MIN_PANE_WIDTHS.agents)
        expect(shown.issues).toBeGreaterThanOrEqual(MIN_PANE_WIDTHS.issues)
        if (total >= MIN_PANE_WIDTHS.agents + MIN_PANE_WIDTHS.issues + TERMINAL_MIN_WIDTH) {
          expect(terminal(shown, total)).toBeGreaterThanOrEqual(TERMINAL_MIN_WIDTH)
        }
      }
    })
  })
})

describe('movePaneWidth', () => {
  const shown = { agents: 240, issues: 320 }

  it('gives the moved pane the width asked for', () => {
    expect(movePaneWidth(shown, 'issues', 470, 1400)).toEqual({ agents: 240, issues: 470 })
    expect(movePaneWidth(shown, 'agents', 300.4, 1400)).toEqual({ agents: 300, issues: 320 })
  })

  it('stops at the pane minimum', () => {
    expect(movePaneWidth(shown, 'agents', 20, 1400).agents).toBe(MIN_PANE_WIDTHS.agents)
  })

  it('stops where the terminal would get less than its minimum', () => {
    const moved = movePaneWidth(shown, 'issues', 5000, 1400)
    expect(moved.issues).toBe(1400 - 240 - TERMINAL_MIN_WIDTH)
    expect(shownPaneWidths(moved, 1400)).toEqual(moved)
  })

  it('keeps what you see in a narrow window: the other pane keeps its shown width', () => {
    const narrow = shownPaneWidths({ agents: 400, issues: 600 }, 1000)
    const moved = movePaneWidth(narrow, 'agents', 250, 1000)
    expect(moved).toEqual({ agents: 250, issues: narrow.issues })
    expect(shownPaneWidths(moved, 1000)).toEqual(moved)
  })
})

describe('maxPaneWidth', () => {
  it('leaves the terminal its minimum next to the other pane', () => {
    expect(maxPaneWidth({ agents: 240, issues: 320 }, 'agents', 1400)).toBe(
      1400 - 320 - TERMINAL_MIN_WIDTH
    )
  })

  it('is never below the pane minimum', () => {
    expect(maxPaneWidth({ agents: 240, issues: 900 }, 'agents', 1000)).toBe(MIN_PANE_WIDTHS.agents)
  })
})

describe('resetPaneWidth', () => {
  it('sets one pane back to its default and keeps the other', () => {
    expect(resetPaneWidth({ agents: 400, issues: 600 }, 'issues')).toEqual({
      agents: 400,
      issues: DEFAULT_PANE_WIDTHS.issues
    })
    expect(resetPaneWidth({ agents: 400, issues: 600 }, 'agents')).toEqual({
      agents: DEFAULT_PANE_WIDTHS.agents,
      issues: 600
    })
  })

  it('is shown at the default once there is room', () => {
    const reset = resetPaneWidth({ agents: 900, issues: 900 }, 'agents')
    expect(shownPaneWidths(reset, 1000).agents).toBeLessThan(DEFAULT_PANE_WIDTHS.agents)
    expect(shownPaneWidths(reset, 2000)).toEqual({
      agents: DEFAULT_PANE_WIDTHS.agents,
      issues: 900
    })
  })
})

describe('keyPaneWidths', () => {
  const shown = { agents: 240, issues: 320 }
  const key = (name: string, shiftKey = false) => ({ key: name, shiftKey })

  it('moves the agents handle with Left and Right', () => {
    expect(keyPaneWidths(shown, 'agents', key('ArrowRight'), 1400)?.agents).toBe(
      240 + PANE_KEY_STEP
    )
    expect(keyPaneWidths(shown, 'agents', key('ArrowLeft'), 1400)?.agents).toBe(240 - PANE_KEY_STEP)
  })

  it('makes the issue list wider with Left, since its handle is on its left edge', () => {
    expect(keyPaneWidths(shown, 'issues', key('ArrowLeft'), 1400)?.issues).toBe(320 + PANE_KEY_STEP)
    expect(keyPaneWidths(shown, 'issues', key('ArrowRight'), 1400)?.issues).toBe(
      320 - PANE_KEY_STEP
    )
  })

  it('takes a larger step with Shift', () => {
    expect(keyPaneWidths(shown, 'agents', key('ArrowRight', true), 1400)?.agents).toBe(
      240 + PANE_KEY_STEP_LARGE
    )
  })

  it('goes to the smallest and the largest width with Home and End', () => {
    expect(keyPaneWidths(shown, 'issues', key('Home'), 1400)?.issues).toBe(MIN_PANE_WIDTHS.issues)
    expect(keyPaneWidths(shown, 'issues', key('End'), 1400)?.issues).toBe(
      1400 - 240 - TERMINAL_MIN_WIDTH
    )
  })

  it('stays within the limits', () => {
    const atMinimum = { agents: MIN_PANE_WIDTHS.agents, issues: 320 }
    expect(keyPaneWidths(atMinimum, 'agents', key('ArrowLeft'), 1400)).toEqual(atMinimum)
  })

  it('ignores other keys', () => {
    expect(keyPaneWidths(shown, 'agents', key('ArrowUp'), 1400)).toBeNull()
    expect(keyPaneWidths(shown, 'agents', key('a'), 1400)).toBeNull()
  })
})

describe('clampPaneWidth', () => {
  it('makes a width whole and keeps it within the limits', () => {
    expect(clampPaneWidth('agents', 250.6)).toBe(251)
    expect(clampPaneWidth('issues', 1)).toBe(MIN_PANE_WIDTHS.issues)
    expect(clampPaneWidth('issues', Number.POSITIVE_INFINITY)).toBe(DEFAULT_PANE_WIDTHS.issues)
  })
})
