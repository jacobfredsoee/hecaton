---
title: Measuring the window in tests
summary: Why an end-to-end test must not depend on the window's size, how a test measures the window with `boxOf` and `within` and no DOM types, and how it checks that something moves and stands still with reduce motion.
updated: 2027-01-01
---

## What it does

Many [[end-to-end-tests]] check how the window looks: where an element sits,
how wide it is, whether its text fits. They measure the real window of the
launched app, which is never shown, and the size of that window is not the
same on every Mac. This page says how a test measures, and how it stays
true on any screen.

## Where the code is

- `e2e/pair-setup.ts`: the measuring helpers the specs share: `boxOf`,
  `textEdges`, `textOverflow`, `fieldShape` and `within`, and the `Box` type
  that `boxOf` returns and `within` takes. A spec imports them instead of
  writing its own copy (#314, #493).
- `e2e/colours.ts`: the window's colours as tests read them, with a local
  `StyleWindow` for `getComputedStyle`.
- `src/main/window.ts`: `createMainWindow`, which asks for 1400 x 900, and
  `keepRoomForPage`, which keeps the page at 900 x 600 or more ([[window]]).
- `tsconfig.node.json`: the types the e2e files are checked with.

## How it works

**The e2e files have no DOM types.** They are typechecked with
`tsconfig.node.json`, whose `lib` is `ES2023` alone, so code that runs in the
window through `evaluate`, such as `getComputedStyle`, does not typecheck as
it is. A file that needs it declares a local `StyleWindow` with only what it
reads and casts `globalThis` to it, as `e2e/colours.ts` does. To wait for
frames, `e2e/scrollbar.spec.ts` declares a `FrameWindow` with
`requestAnimationFrame` the same way, for its `frames`.

**Boxes, not styles.** To measure where elements sit, read their boxes with
`boxOf` from `e2e/pair-setup.ts` (see Decisions), which calls Playwright's
`boundingBox()` and needs no DOM types, and take a length such as a gap from
the layout instead of a style: the row test in `e2e/clarify.spec.ts` reads
the row's gap as the space between the issue's number and its title.

**Motion.** To check that an element moves, read its animation's name with
`toHaveCSS('animation-name', ...)` on the element the CSS animates, and
`none` when it stands still. To check that it stands still with "reduce
motion" on, switch it with `page.emulateMedia({ reducedMotion: 'reduce' })`,
check again, and switch back with `'no-preference'` or `null` before the
test goes on. `moves` in `e2e/activity.spec.ts` does this for the tab's
ring ([[project-activity]]). A transition is checked the same way with
`transition-duration`, `0s` with reduce motion, as `e2e/tab-order.spec.ts`
does for a dragged tab and `e2e/appearance-switch.spec.ts` for the
switch's knob.

## Decisions

- 2026-12-15 (#280): the test of Done keeping its place (#170), in
  `e2e/agents-scroll.spec.ts`, checks that each row that was in view is still
  in view at the same pixel, and ignores a row that comes into view above
  them. When a running chat finishes, its row leaves what runs, so Done starts
  higher by that row's height and can show one more row on top. The pane is
  right to do that ([[agents-pane]]), and whether it happens depends on the
  window's height. Ruled out:
  checking that exactly the same rows are in view, which passed on one Mac and
  failed on another; and pinning the test to one window size, since the
  comment on #280 asks for a check that gives the same result on any screen,
  without depending on how many rows fit.
- 2026-12-15 (#314): a test reads an element's box through one `boxOf` in
  `e2e/pair-setup.ts`, which returns Playwright's box or throws
  `Not on screen`. It has no option or mode: a test that wants other numbers,
  such as `x + width` for a right edge or a rounded width, works them out
  where it uses them. Ruled out: the eleven copies it replaced (seven
  `boxOf`, `width` in `layout.spec.ts`, `box` in `agents-scroll.spec.ts`,
  `span` in `clarify.spec.ts` and the check in `fieldShape`), which changed
  together; and keeping them as thin wrappers over `boxOf`.

- 2026-12-21 (#493): one `within(box, room)` in `e2e/pair-setup.ts` says
  whether a box lies wholly inside another from left to right, give or take
  half a pixel. It takes two boxes and has no option or mode. `inside` in
  `e2e/pairs.spec.ts` keeps its `false` for no box and calls it otherwise;
  `inView` in `e2e/agent-bar.spec.ts` narrows the room to the window's right
  end (`{ ...room, width: right - room.x }`) and calls it. Ruled out: a
  parameter of `within` for the window's edge; and the three copies it
  replaced, one of which allowed no half pixel.

## Gotchas

- **The window may not be 1400 x 900.** The app asks for that size, and macOS
  shrinks a window created taller than the work area of the screen it opens
  on, even one a test never shows. So a test that counts how many rows or
  lines fit, or which ones are in view, can pass on one Mac and fail on
  another, or on the same Mac with another display as the main one (#280).
  Check where the elements you care about are instead, as the Done test in
  `e2e/agents-scroll.spec.ts` does (see Decisions). Or set the size with
  `setSize` before you measure, as the second test in that file does, and
  `e2e/agent-bar.spec.ts` and `e2e/project-tabs.spec.ts` do (the window's
  minimum size). To make a row overflow on any screen, add to it until its
  `scrollWidth` is larger than its `clientWidth`, as the scrolling test in
  `e2e/project-tabs.spec.ts` adds projects (#485). On the hidden
  window of a test, macOS keeps a size set this way, even one past the work
  area, but never one below the window's minimum (checked with Electron 45.7.0
  on 2026-12-15, #296). The minimum is a page of 900 x 600 plus the frame, so
  it differs between systems (#582): read it with `getMinimumSize()`, as
  `e2e/agent-bar.spec.ts` does. The second test asks for 1200 x 560 and gets
  a page 600 px high. `launchApp` waits for the page to load, so the minimum
  is set before a test's first resize.
- **Text is taller in Windows' font**, so rows and content are too. A drag or
  a height that only just fits on the Mac may not fit there: the strip test in
  `e2e/layout.spec.ts` drags 80 px, not 100, for this (#582).

## Known debt

- 2026-12-15 (#296): `rowsInView` in `e2e/agents-scroll.spec.ts` finds
  Done's rows in view the same way as `placeOf` in
  `src/renderer/src/agents/DoneArea.tsx`. Two copies, and the test's is the
  independent measure the app is checked against, so it was let go.
- 2026-12-15 (#296): a scratch copy of the Done test in
  `e2e/agents-scroll.spec.ts` that took Chat 40 from idle straight to done,
  without the "working" step the spec has, sometimes did not show
  "Done (33)" within 20 s: 5 of 12 runs, run one at a time. With the step, 6
  of 6 passed. Not chased: it may come from the fake `claude` or from how the
  app lists sessions.
- 2026-12-15 (#312): six files declare their own `StyleWindow`, each with
  only the part of the window it reads: `e2e/colours.ts`,
  `e2e/appearance.spec.ts`, `e2e/keep-awake.spec.ts`, `e2e/pair-setup.ts`,
  `e2e/pairs.spec.ts` and `e2e/project-tabs.spec.ts`. Whether they count as
  copies is left to the sweep in #237.
- 2026-12-15 (#316): some tests still read `boundingBox()` themselves and
  allow for no box with `?.` or `&&` inside an `expect`, so a missing box
  fails as something like `expected null to be true` instead of
  `Not on screen`: the wrapping test in `e2e/issue-view.spec.ts`, the Model
  list test in `e2e/model-list.spec.ts`, and the pair block and emblem tests
  in `e2e/pairs.spec.ts`. `boxOf` would fail more clearly. Let go: they are
  not copies of it. `inside` in `e2e/pairs.spec.ts` returns `false` for no
  box on purpose.
- 2026-12-15 (#316): `e2e/layout.spec.ts` writes
  `Math.round((await boxOf(...)).width)` 8 times. It is what #314 asks, the
  numbers worked out where they are used, so only a nit.
- 2026-12-15 (#316): `interface Box` in `e2e/scrollbar.spec.ts`, which
  `scrollbar()` returns, repeats the shape of what `boxOf` returns. Two
  copies are fine.
- 2026-12-21 (#493): `e2e/pairs.spec.ts` reads two boxes itself and checks
  only that Stop's right edge is inside the pane, with no half pixel.
  `inside(stop, pane)` would say it. One-sided and older, so let go.
- 2026-12-21 (#493): in the import list of `e2e/agent-bar.spec.ts`, `within`
  sits between `textEdges` and `textOverflow`, out of alphabetical order.
- 2026-12-21 (#493): `Box` is exported from `e2e/pair-setup.ts`, and
  `e2e/scrollbar.spec.ts` still declares its own `interface Box` of the same
  shape (see #316 above). Two copies are fine.
- 2026-12-20 (#485): two copies each, which are fine, between
  `e2e/project-tabs.spec.ts` and `e2e/agent-bar.spec.ts`: setting the window
  to its minimum size, reading `innerWidth` (`windowWidth` in the first,
  inline in the second), and the overflow `scrollWidth - clientWidth`. A
  third copy of any of them is filed as `tech-debt`, by the rule of three
  ([[worker]]).
- 2026-12-21 (#505): two copies, which are fine, resize the window by an
  amount from its size: `shrinkWindow` in `e2e/scrollbar.spec.ts`, 200 px
  smaller each way, and the first test of `e2e/terminal.spec.ts`, inline,
  larger. The two that set the window to its minimum size (#485 above) work
  out another size and stay apart from them.
