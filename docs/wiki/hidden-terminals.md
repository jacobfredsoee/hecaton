---
title: Hidden terminals
summary: How a hidden terminal stays in the page, how xterm pauses its renderer, how a terminal shown again fits its pane and syncs its scrollbar once that renderer runs, with `whenRendererRuns` and `syncScrollbar`, and how a test makes xterm resume late.
updated: 2026-12-21
---

## What it does

Every terminal stays in the page while it is hidden and keeps its output.
Shown again, it fits its pane, the view still follows its output or stays on
the lines it showed, and its scrollbar is as tall as its screen and scrolls
it (#188). That holds on a busy Mac too, where xterm can take a frame or
more to see the terminal again (#500). The pane around it is on
[[terminal-pane]].

## Where the code is

- `src/renderer/src/terminals/TerminalPane.tsx`: `TerminalPane` draws a
  `TerminalView` for every terminal it has, and hides all but the shown one.
- `src/renderer/src/terminals/TerminalView.tsx`: `TerminalView`, with its
  id as `data-terminal-id`. It fits its terminal and syncs its scrollbar
  once the terminal is on screen again and xterm's renderer runs.
- `src/renderer/src/terminals/registry.ts`: `whenRendererRuns` and
  `syncScrollbar`, the two reaches into xterm 6.0.0's private code, with
  `XtermRenderService` and `XtermViewport`, the parts of it each uses.
  `createTerminalInstance` gives a new xterm that is not on screen its
  program's size for the replay.
- `node_modules/@xterm/xterm/src/browser/services/RenderService.ts`: how
  xterm pauses and resumes its renderer, and when it fires `onRender`.
- Tests: `e2e/scrollbar.spec.ts` ([[end-to-end-tests]]).

## How it works

**Kept in the page.** `TerminalPane` draws a `TerminalView` for every
terminal it has, and all but the shown one ([[glossary]]) are `hidden`. A
hidden terminal keeps running, and its program's output reaches it as it
reaches the shown one. It is not fitted while hidden: it has no size.

**xterm pauses a hidden terminal's renderer.** xterm watches its
`.xterm-screen` element with an intersection observer of its own, and
pauses its renderer while that element is off screen. A paused renderer
draws nothing, and a resize it gets meanwhile reaches it only once it
resumes. `TerminalView` watches its own element with another intersection
observer. Both see the terminal come back, in no fixed order: on a busy Mac
xterm's can report a frame or more after the view's, and the order changes
from run to run (#500).

**Shown again.** When `TerminalView`'s observer sees the terminal on screen:

1. It waits for `whenRendererRuns`. If xterm's renderer runs already, as on
   a quiet Mac, that calls back at once. If it is still paused, it asks
   xterm to draw every row (`terminal.refresh`), since a paused renderer
   draws on resuming only what changed meanwhile, and calls back after
   xterm's first draw (`terminal.onRender`), in a microtask, so once xterm
   has finished that frame (see Gotchas).
2. Then the terminal fits its pane, and `syncScrollbar` brings its scrollbar
   up to date on the next frame: its height from the screen, its length from
   the buffer, and the thumb on the lines the view shows. The view does not
   move.
3. Only then does `TerminalView`'s `onScreen` become true, which lets its
   `ResizeObserver` and a released pane drag ([[terminal-pane]]) fit the
   terminal too.

The wait is cancelled when the terminal is hidden again first, or its view
unmounts.

- This also covers a new xterm sized while hidden, as the window makes for a
  project's terminals when the project is selected again: switching projects
  lets the other project's xterms go, and coming back gives each a new one,
  filled from the main process's replay ([[restart-and-reload]]).
- A fit or a scrollbar sync that reaches a paused renderer does two kinds of
  harm. The scrollbar syncs to the old height and keeps it: 360 px on a
  570 px screen, with the thumb at the bottom. And after the window shrank
  while the terminal was hidden, xterm's own scrollbar sync clamps the view
  to the old, taller screen and scrolls it up, away from the latest output.
- The scrollbar matters only outside the alternate screen, such as in a
  development terminal. `claude attach` draws on the alternate screen, with
  no scrollback, and takes the mouse wheel ([[claude-code-terminal]]), so a
  session's terminal has no scrollbar.

**The tests.** `e2e/scrollbar.spec.ts` shows a chat again after a switch of
projects and checks that it scrolls with its scrollbar, and shows a
development terminal on the fake tty again after the window shrank (#188).
Its #500 test makes xterm resume late on purpose, with the spec's
`showChatLate`: it hides every `.xterm-screen` in the page
(`display: none`), shows the chat, waits three frames, and shows the screens
again. xterm's observer then reports after the view's every time, which a
busy Mac does only now and then. It checks both kinds of harm: after a
switch of projects, and after the window shrank while the chat was hidden.

- `expectThumbAtBottom` polls three things together, from `scrollbarOff`:
  the screen fills its pane, the scrollbar is as tall as the screen, and the
  thumb is at the bottom. Until a terminal shown again fits its pane, its
  screen and its scrollbar are both of the old size with the thumb at the
  bottom, so a check of the thumb, then the height once, could pass on the
  old size (#500).
- The spec's `frames` waits for the window to draw a number of frames, with
  `requestAnimationFrame` through a local `FrameWindow`, since the e2e files
  have no DOM types ([[measuring-the-window]]).

## Decisions

- 2026-12-14 (#188): a terminal fits its pane only once it is on screen,
  and its scrollbar is then synced by `syncScrollbar`, which reaches into
  xterm's private viewport: xterm 6.0.0 has no public way to sync it, and
  nothing syncs it once the renderer has caught up. Ruled out: fitting a
  hidden terminal, or one just shown, at once, which synced the scrollbar
  against the old screen and scrolled the view up.
- 2026-12-21 (#500): a terminal shown again fits, and syncs its scrollbar,
  once xterm's renderer runs, not when `TerminalView`'s own observer sees
  it. #188 had assumed that both observers report in one task. Ruled out:
  syncing the scrollbar on xterm's next draw and fitting at once, as the
  issue suggested. That fixed the switch of projects, but after the window
  shrank, xterm's own sync after the fit still scrolled the view up, to rows
  84 to 108 of 120, in 3 runs of 3. The fit has to wait too.
- 2026-12-21 (#500): `whenRendererRuns` reads xterm's private paused flag
  and calls back at once when the renderer runs, so a quiet Mac does what it
  did before. Ruled out: always waiting for xterm's next draw, which needs
  only public API but draws a frame at the old size before every fit.
- 2026-12-21 (#500): the test makes xterm resume late by hiding its screens
  for three frames. Ruled out: making the Mac slow. CDP
  `Emulation.setCPUThrottlingRate` at 8x and a load average of 26 did not
  bring the failure out, and more load, up to 74, only made unrelated
  launches time out.

## Gotchas

- xterm 6.0.0 does not update its scrollbar after a hidden terminal is
  resized: the thumb kept the old height and sat at the top, and dragging it
  did not scroll. `syncScrollbar` reaches into xterm's private viewport
  (`_core._viewport`), and does nothing if that changes. Then
  `e2e/scrollbar.spec.ts` would fail.
- xterm has no public paused flag either. `whenRendererRuns` reads
  `_core._renderService._isPaused`, and calls back at once if that is gone,
  which is what the code did before #500. Then the #500 test in
  `scrollbar.spec.ts` would fail. `package.json` asks for `^6.0.0`, so only
  the lock file keeps a newer 6.x out: check both reaches when xterm is
  updated.
- xterm 6.0.0's public `terminal.onRender` is its renderer's
  `onRenderedViewportChange`. It does not fire for a draw xterm takes as a
  redraw, and xterm takes a resize or refresh asked for in the middle of its
  own draw as one. A fit made inside an `onRender` listener would make the
  next real change of the view reach no listener, such as xterm's links and
  decorations. So `whenRendererRuns` calls back in a microtask, after the
  draw.
- A test that fails only on a busy Mac can be an app bug that load brings
  out, as #500's was ([[failing-checks]]): the order of two observers is not
  fixed.
- The chats in `scrollbar.spec.ts` run the fake `claude`, whose `attach`
  prints plain lines and never switches screens, so they have a scrollbar
  that a real session's terminal does not ([[end-to-end-tests]]).

## Known debt

- 2026-12-21 (#505): the cast `(terminal as unknown as { _core?: ... })._core`
  is in two places in `registry.ts`, `syncScrollbar` and `whenRendererRuns`.
  A third reach into xterm's private code should share one accessor.
- 2026-12-21 (#505): the cancel function that `whenRendererRuns` returns does
  not stop a callback already queued as a microtask. The gap is only the
  rest of xterm's own frame, in which nothing hides or unmounts the view, so
  it is harmless.
- 2026-12-21 (#505): `showChatLate` in `e2e/scrollbar.spec.ts` hides every
  `.xterm-screen` in the page, not only the chat's. Harmless there, since
  the others are hidden at that point anyway.
