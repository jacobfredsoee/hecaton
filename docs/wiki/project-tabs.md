---
title: The project tabs
summary: The strip at the top of the window: the project tabs as folder tabs, `+`, the usage bars and Settings held at its right end, and how the row of tabs scrolls sideways as VS Code's editor tabs do, with a mouse wheel, a thin thumb and the selected tab kept in view.
updated: 2026-12-21
---

## What it does

Across the top of the window ([[window]]), the strip holds a tab for each
project, `+` to add one, the usage bars ([[usage-bar]]) and **Settings**.
The tabs are folder tabs, as Chrome's are: the selected one opens into the
agent bar under it ([[agent-bar]]). With more tabs than room, the row of
tabs scrolls sideways, as VS Code's editor tabs do, and `+`, the usage bars
and **Settings** stay in view at the strip's right end, down to the window's
smallest width. How the tabs are ordered, dragged and moved from the
keyboard is on [[projects-and-repos]].

## Where the code is

- `src/renderer/src/projects/ProjectTabs.tsx`: `ProjectTabs`, with the tabs,
  `+`, the usage bars, **Settings** and the row's thumb, and `ActivityIcon`,
  the mark on a tab with open agents, a turning ring while one works and a
  still dot while none does ([[project-activity]]).
  Dragging a tab is `tabDrag.ts` ([[projects-and-repos]]).
- `src/renderer/src/projects/tabScroll.ts`: the pure decisions of the
  scroll, built like `tabDrag.ts`. `revealScroll`, where the row scrolls to
  show a whole tab; `scrollThumb`, where the thumb is drawn and how wide;
  `wheelScroll`, how far a wheel scrolls the row; `MIN_THUMB_WIDTH` (24 px)
  and `SCROLLBAR_LINGER_MS` (1 s).
- `src/renderer/src/projects/useTabScroll.ts`: `useTabScroll`, the work with
  the page, built like `usePaneWidths.ts` in `layout/`. It owns the row's
  ref, listens to the wheel, measures the thumb and reveals a tab
  (`reveal`).
- `src/renderer/src/styles.css`: the strip is `.tab-bar`, the row
  `.project-tabs`, a tab `.project-tab`, `+` `.project-add`, and the thumb
  `.project-tabs-scrollbar`.
- `src/renderer/src/theme/palette.ts`: `PROJECT_TABS` and
  `PROJECT_TAB_RULES`, the tabs' colours and their contrast limits
  ([[colours-and-themes]]).
- Tests: `tabScroll.test.ts` and `tabDrag.test.ts` in
  `src/renderer/src/projects/`, and `e2e/project-tabs.spec.ts`: the folder
  tabs in light and dark and a tab under the pointer (#182), and the right
  end, the wheel, the thumb and the selected tab kept in view (#485).

## How it works

**The folder tabs (#82, #182).**

- The strip behind them has a colour of its own, `--bg-strip`, darker than
  the agent bar under it, with a `--border` line between the two.
- The selected tab has the agent bar's background, `--bg-bar`, and opens into
  it with no line between them, so tab and bar read as one folder. It has
  rounded top corners (8 px) and small outward curves at its bottom corners,
  and its `--border` outline runs along its top and sides and curves out into
  the line under the other tabs. That shape is what marks it, so it is seen
  without telling colours apart ([[colours-and-themes]]).
- The other tabs sit flat on the strip with quieter text. A thin line,
  `--tab-separator`, stands between two tabs that are not selected. It is
  hidden next to the selected tab and next to one under the pointer, which
  gets a faint, rounded background (`--bg-tab-hover`).
- A tab holds its project's name, the mark while it has one or more open
  agents (#82, #495, #502, #510, [[project-activity]]), the count of what
  needs you ([[notifications]]), and × at its right end, which gets a small
  round background under the pointer.
  It is as wide as these need, so a name is never cut off. Its tooltip is
  the project's base folder.
- A tab can be dragged, or moved from the keyboard, into another place,
  which is kept ([[projects-and-repos]], #183). × asks before it forgets the
  project, with `ConfirmInline` ([[window]]).

**The right end (#485).** `+` comes right after the last tab while the tabs
fit. Once they do not, it sits right after the row's visible part, just left
of the usage bars, so a project can always be added. The usage bars and
**Settings** stay at the strip's right end; **Settings** is there only while
a project is selected. Only the row of tabs gives way: `.tab-bar` has
`min-width: 0`, so the strip is never wider than the window (the gotcha on
[[window]] says why it needs that), and `+`, `.usage` and
`.tab-bar-settings` have `flex-shrink: 0`.

**Scrolling, as VS Code's editor tabs scroll (#485).**

- A trackpad's sideways swipe scrolls the row; the browser does that.
- A mouse wheel turned up or down over the row scrolls it sideways: down to
  the right, up to the left. `wheelScroll` counts a wheel as a mouse wheel
  when it turns more up or down than sideways, and the row then scrolls by
  its `deltaY`. The row adds its own wheel listener, not passive, and calls
  `preventDefault`, so nothing else in the window scrolls with it.
- **The thumb.** Only a thumb is drawn, 4 px high, in the 6 px of strip above
  the 30 px tabs, in `--tab-separator`. It is as wide as the part of the row
  in view, never narrower than `MIN_THUMB_WIDTH`, and as far along as the
  row is scrolled (`scrollThumb`). It shows while the pointer is over the row
  (`.project-tabs:hover + .project-tabs-scrollbar`) or while the row
  scrolls (`data-scrolling`, cleared `SCROLLBAR_LINGER_MS` after the last
  scroll), and fades in and out over 150 ms, at once with reduced motion. It has `pointer-events: none`. With
  every tab in view there is no thumb.
- **The thumb is measured only when it is about to show:** when the pointer
  enters the row, and on each scroll. Its `left` is along the strip
  (`row.offsetLeft` plus its place along the row), as `.tab-bar` is
  `position: relative` and the thumb is drawn in it, over the row.

**The selected tab is kept in view (#485).** `reveal` scrolls the row only
as far as needed to show the whole tab (`revealScroll`): a tab in view
leaves the row where it is, one hidden on the right ends at the row's right
end, one hidden on the left starts at its left end, and a tab wider than the
row shows its start. The room kept beside it is the row's left padding,
8 px, the space for the selected tab's curves, read from the computed style.
A tab is revealed:

- whenever `selectedProjectId` changes, in a layout effect, whatever
  selected it: a click, a project just added (its tab is at the end), or a
  click on a notification, which selects through the same projects store as
  a click on a tab ([[notifications]]);
- on every click on a tab, also on the selected one when it is half hidden;
- after a move with Option+Shift+Left or Right, in its new place, in a layout
  effect declared before the one that gives its button the focus back, so
  `focus()` finds it in view and does not scroll the row a second time.

## Decisions

- 2026-12-13 (#182): the project tabs are folder tabs, as Chrome's are, and
  the selected one is marked by its shape, joined to the agent bar. Ruled
  out: the 2 px accent line along the bottom of the selected tab, which #83
  had given it; terminal tabs keep theirs.
- 2026-12-20 (#485): the row scrolls as VS Code's editor tabs do, with the
  right end always in view. The thumb sits at the top of the strip, above
  the tabs. Ruled out: the bottom, where VS Code puts it, since there it
  would run along the line where the selected tab opens into the agent bar
  (#182); and Chromium's own scrollbar, which takes height of its own and
  would lift the tabs off the agent bar, so `scrollbar-width: none` stays on
  the row.
- 2026-12-20 (#485): the thumb cannot be dragged (`pointer-events: none`),
  so it never takes a press meant for a tab. The issue did not ask for a
  thumb you can drag.
- 2026-12-20 (#485): the thumb is drawn in `--tab-separator`, which
  `PROJECT_TAB_RULES` already holds to 3:1 on the strip in both modes, so no
  new colour was needed.
- 2026-12-20 (#485): the thumb is measured only when it is about to show,
  when the pointer enters the row or the row scrolls, since it is hidden at
  every other moment. The worker first measured it after every render, in a
  `useLayoutEffect` with no dependencies, and dropped that on a lint
  warning: `react-hooks/exhaustive-deps` warns about a `setState` in an
  effect with no dependencies ([[stack-and-tooling]]).
- 2026-12-20 (#485): a notification for the project already selected does
  not scroll the row, since the selection does not change. Ruled out:
  subscribing `ProjectTabs` to `needs.open` for that case, which would have
  needed a real notification click to test ([[recording-notifications]]).
- 2026-12-20 (#485): the wheel is not blocked while a tab is dragged. A drop
  is worked out from how far the pointer moved, so it still lands where the
  tab is drawn. Left out by the issue: scrolling the row while a tab is
  dragged to its edge, and a list of all projects to pick from (VS Code's
  "Show Opened Editors"). Either is a new issue if it is wanted.

## Gotchas

- `+`, `.usage` and `.tab-bar-settings` must keep `flex-shrink: 0`, and
  `.tab-bar` its `min-width: 0`, or the strip's right end leaves the window
  again with many projects.
- The thumb shows on the row's `:hover` through the sibling selector, so it
  must stay the element right after `.project-tabs` in `ProjectTabs`.

## Known debt

- 2026-12-20 (#485): the thumb is not measured again on a window resize, or
  when a tab is removed without a scroll. It is hidden then until the
  pointer enters the row, which measures it first, so a wrong thumb is never
  seen. A `ResizeObserver` on the row would measure it again on a resize: set
  up in a `useEffect` with `[]`, with a callback that sets the thumb, it
  passes the lint.
