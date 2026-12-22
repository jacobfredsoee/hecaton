---
title: Pane sizes
summary: The sizes you choose in the window with a handle, the side panes' widths and the height of the strip under a team agent's terminal, their limits, how a drag or a key moves them through `useResizeHandle`, and how `layout.json` keeps them.
updated: 2026-12-22
---

## What it does

Two kinds of size in the window are yours to choose, each by dragging a
handle: the width of each side pane, the agents pane on the left and the
issue list on the right (#75), and the largest height of the strip under a
team agent's terminal (#522). The terminal takes what is left
([[terminal-pane]]). Each has limits, so nothing disappears; each gives up
room in a window too small for it and gets it back when there is room. They
are one layout for the whole app, kept by the main process in
`layout.json` ([[data-on-disk]]), next to whether the project box is open
([[projects-and-repos]]).

## Where the code is

- `src/shared/layout.ts`, the pure part. The widths: `shownPaneWidths`,
  `maxPaneWidth`, `movePaneWidth`, `keyPaneWidths`, `resetPaneWidth`,
  `DEFAULT_PANE_WIDTHS`, `MIN_PANE_WIDTHS` and `TERMINAL_MIN_WIDTH`. The
  strip's height: `shownStripHeight`, `largestStripHeight`,
  `maxStripHeight`, `moveStripHeight`, `keyStripHeight`, `clampStripHeight`,
  `DEFAULT_STRIP_HEIGHT`, `MIN_STRIP_HEIGHT`, `MAX_STRIP_HEIGHT` and
  `TERMINAL_MIN_HEIGHT`. Both: `PANE_KEY_STEP` and `PANE_KEY_STEP_LARGE`.
- `src/renderer/src/layout/`: `useResizeHandle.ts`, the drag and the keys of
  every handle, along an axis; `PaneHandle.tsx` and `usePaneWidths.ts` for
  the side panes; `StripFrame.tsx`, the strip's frame (`#team-status`) with
  its handle and its scrolling area, and `useStripHeight.ts`, which measures
  `.terminal-body`, the height the terminal and the strip share
  (`TerminalPane.tsx`).
- `src/renderer/src/styles.css`: `.pane-handle`, `.strip-frame`,
  `.strip-scroll` and `.strip-handle`.
- `src/main/layout/store.ts`: `LayoutStore`, over `layout.json`.
- IPC: `layout.get`, `layout.setPaneWidths` and `layout.setStripHeight`,
  whose height is a whole number from 80 to 4000.
- Tests: `src/shared/layout.test.ts`, `src/main/layout/store.test.ts` and
  `src/main/ipc/handlers.test.ts`; end to end, `layout.spec.ts`, which reads
  the rows of a team agent's terminal from the fake `claude attach`
  ([[end-to-end-terminal-helpers]]).

## How it works

**Pane widths (#75).** Each side pane has a minimum width, the agents 180 px
and the issues 220 px, and the terminal keeps at least 320 px. The defaults,
240 px and 320 px, fit next to it at the window's smallest width.

- When the window is too narrow for the chosen widths, both side panes give
  up width in proportion to how far each is above its minimum, for as long
  as that lasts, and the chosen widths come back when there is room. The
  pure `shownPaneWidths` decides: the chosen widths and the width of the
  panes' area in, the shown widths out.
- A drag chooses what you see: the dragged pane follows the pointer, within
  its limits, and the other keeps the width it is shown at. Only in a window
  too narrow for the chosen widths does that differ from its chosen width.

**The strip's height (#522).** What you choose is the strip's largest
height, 240 px by default. A strip whose content is shorter is as short as
its content, so a quiet team leaves no empty band, and one with more scrolls
inside it while the terminal keeps its height. The Questions list and the
timeline have no height of their own, so the strip has one scrollbar.

- The terminal keeps at least 200 px, and the strip is never capped below
  80 px, room for its facts row. When the middle is too short for the chosen
  height, the strip gives up height down to its minimum, and the chosen
  height comes back when there is room. The pure `shownStripHeight` decides:
  the chosen height, the height of `.terminal-body` and the strip's content
  height in, the shown height out.
- The browser draws the cap: the frame's `max-height` is
  `largestStripHeight`. The frame measures its content, its own height and
  what is hidden below the fold, only for the handle's value and where a
  change starts.
- A drag or a key starts from the height the strip is shown at, as a side
  pane's drag does, so Down on a quiet strip shortens it at once.
  `aria-valuenow` is the shown height.

**The handles.** The side panes' inner edges and the strip's top edge each
have one, a separator that takes keyboard focus; the strip's is horizontal,
"Resize the team status", and there only while the strip is.
`useResizeHandle` does the drag and the keys of all three, along an axis;
each handle gives it its own move, key, show and save.

- Double-clicking a handle sets its pane, or the strip, back to the default.
  The other pane keeps its width.
- The arrow keys move a handle 16 px at a time, 64 px with Shift; Up makes
  the strip taller. Home and End give the smallest and the largest size.
- The widths and the strip's height are one layout for the whole app, not
  one per project, kept by the main process in `layout.json`, not in the
  window's storage.
- The terminal refits when a size changes, as it does when the window is
  resized, but not on every pointer move: `holdTerminalFits` holds it until
  the drag ends, or the key is released, so the program in it gets one
  resize per drag.
- A change shows each value at once and saves only at its end. One that ends
  where it started shows the chosen value again if it showed another
  (`showed`), so a shown value never stands in for the chosen one.

## Decisions

- 2026-12-12 (#75): the pane widths are one layout for the whole app, kept
  by the main process, and a drag refits the terminal once, when it ends.
  Ruled out: a layout per project, the window's own storage, and a refit
  on every pointer move, which would flood the session with resizes.
- 2026-12-22 (#522): the strip, which #75 left out on purpose, gets a handle
  on its top edge, and what it chooses is the strip's largest height, so a
  long question can no longer take half the middle of a laptop screen. The
  numbers are the issue's (240, 80 and 200 px), kept although the shortest
  window has no room for them (Gotchas). Ruled out: a cap alone or a handle
  alone, a height per project, and collapsing the strip.
- 2026-12-22 (#522): the Questions list and the timeline lost their own caps
  (120 px and 60 px), so the strip scrolls as one. Ruled out: keeping them,
  which in a tall strip showed two scrollbars side by side.
- 2026-12-22 (#522): the frame's `max-height` draws the cap, so a strip
  whose content changes has the right height with no lag. Ruled out: an
  explicit height from the measured content, a frame behind every change.
- 2026-12-22 (#522): `PaneHandle`'s drag and keys became `useResizeHandle`,
  which both kinds of handle use, and a change records whether it showed a
  value. Ruled out: a second copy for the strip, and telling a change that
  ended where it started by comparing references, which held for the
  widths' objects but never for the strip's number.

## Gotchas

- The side panes' minimums win over the terminal's: `shownPaneWidths` never
  shows a side pane below its minimum, even if the terminal then gets less
  than 320 px. The window's minimum width of 900 px keeps that from
  happening.
- The strip's minimum wins over the terminal's too, and here the window's
  minimum height does not keep that from happening: in a window 600 px high
  the terminal and the strip share less than 300 px ([[window]]). There the
  default never fits: the strip gives up height down to what leaves the
  terminal 200 px, and at 900 by 600, where that is less than 80 px, the
  strip's 80 px wins and the terminal gets 186 px.
- While a handle is held, no terminal refits, not even on a resize of the
  window.
- To make a strip taller than its height in an end-to-end test, narrow it:
  the report command caps a question at 300 characters ([[report-command]]),
  so `layout.spec.ts` first widens the issue list with End.

## Known debt

- 2026-12-22 (#525): `usePaneWidths` and `useStripHeight` each measure
  their room with a `ResizeObserver`, one the width and one the height. Two
  copies. Reading a part of the layout from `layout.get` and keeping it is
  in three hooks, with `useProjectBoxOpen`, filed as #524.
- 2026-12-22 (#525): a key starts from the shown height, so Up on a quiet
  strip (content 120 px, chosen 240) keeps 136 px: it lowers the cap,
  though the strip looks the same.
- 2026-12-22 (#525): `useStripHeight` starts `total` at
  `window.innerHeight` until its first measure, in an effect, so the first
  frame can cap the strip against a middle taller than the real one.
- 2026-12-22 (#525): `useResizeHandle` has no unit test of its own, as the
  window has no setup for rendering hooks. The end-to-end tests of both
  kinds of handle in `layout.spec.ts` cover it.
- 2026-12-22 (#525): the opening comments of `src/shared/layout.ts`,
  `src/main/layout/store.ts` and `src/renderer/src/layout/useResizeHandle.ts`
  cite `docs/wiki/terminal-pane.md` for the sizes, which #522 split off to
  this page. [[terminal-pane]] links here, so the next change to one of
  those files repoints its comment.
