---
title: The window
summary: The window's layout from top to bottom, the drawing and the page of each part, the agent bar's height and what it leaves the middle in the shortest window, why a bar must set `min-width: 0` in the window's grid, the status bar with the app's version, `ConfirmInline`, the one "are you sure?" the window asks, and `useOneAtATime`, the one guard against a double click.
updated: 2027-01-01
---

## What it does

Hecaton has one window. From top to bottom it holds:

1. **The strip** with the project tabs, `+` to add a project, the usage bars
   and **Settings**.
2. **The agent bar**, which starts agents and holds the toggles for the
   whole app ([[agent-bar]]).
3. **Three panes**: the agents on the left, the selected agent's terminal or
   the selected issue in the middle, and the project box with the issue list
   on the right.
4. **The status bar**, with the app's name and version.

```
[ memini ][ finansberegner ] [+]           Session [==   ] Week [=    ] Settings
-------------------------------------------------------------------------------
 +----------+ +----------+ +----------+                         +----------+
 |  (chat)  | | (hammer) | | (glass)  |                         |  (cup)   |
 |Generalist| |  Worker  | | Reviewer |                         |Keep awake|
 +----------+ +----------+ +----------+                         +----------+
 [opus     v] [Default model]  [Default model]                 (sun-[pc]-moon)
 [high     v] [Default effort] [Default effort]
-----------+------------------------------------+------------------------------
 AGENTS    | #556 Mirror figure - worker        | +--------------------------+
           | +--------------------------------+ | | > …/code/memini [Rescan] |
 Chat 1    | |                                | | +--------------------------+
           | |                                | | ISSUES
 #556      | |   live Claude Code terminal    | |
 * worker  | |                                | | RUNNING
   NEEDS U | |                                | |  #556 Mirror figure
   reviewer| |                                | |
   waiting | +--------------------------------+ | READY
           | "Include archived rows?"           |  #564 Detailed map
           | PR #571  CI ok  round 1            |      [Start]
           | started > PR opened > review > ... |  #543 Check-in
           | [Stop]  [Merge] auto [ ]           |      [Start]
           |                                    | BLOCKED
           |                                    |  #547 (by #540)
-----------+------------------------------------+------------------------------
 Hecaton 1.2.12
```

The strip with the project tabs, `+`, the usage bars and **Settings** is on
[[project-tabs]]. The panes are on their own pages: the agents on
[[agents-pane]], with their [[badges]]; the terminal and the strip under it
on [[terminal-pane]], the panes' widths and the strip's height on [[pane-sizes]]; the selected issue on [[issue-view]]; the issue list on
[[issue-list]], under the project box of [[projects-and-repos]], drawn with
its base folder's full path cut at its start. The usage bars are on
[[usage-bar]], and what needs you on [[notifications]]. The
emblems are on [[icons-and-emblems]], keep awake on [[keep-awake]], the
colours and light mode on [[colours-and-themes]], and the label pills'
colours on [[label-colours]].

## Where the code is

- `src/renderer/src/App.tsx`: `App`, which lays out the strip, the agent bar,
  the three panes and the status bar, and holds what is selected in each
  project.
- `src/renderer/src/styles.css`: `.app`, a grid of four rows: 36 px for the
  strip, the agent bar's own height, the panes, and 24 px for the status bar.
  The strip is `.tab-bar` ([[project-tabs]]), the agent bar `.agent-bar`.
- `src/renderer/src/StatusBar.tsx`: `StatusBar`. `src/renderer/src/appInfo.ts`:
  `useAppInfo`, which asks the main process for the name and version once
  (`app.getInfo` in `src/main/ipc/handlers.ts`).
- `src/renderer/src/ConfirmInline.tsx`: `ConfirmInline`, the one inline
  "are you sure?" (#382). It sits at the top of `src/renderer/src/` next to
  `App.tsx` and `StatusBar.tsx`; the shared pieces that belong to one part
  live in that part's folder, such as `EffortSelect` and `ModelInput` in
  `models/`. Its test is `ConfirmInline.test.tsx` beside it.
- `src/renderer/src/useOneAtATime.ts`: `useOneAtATime`, the guard against a
  double click (#394), beside `useMainView`. It returns `{ busy, run(task) }`.
  `useKeepAwake`, `useAgentStarter` and `useIssueStart` in `IssueParts.tsx`
  (for Clarify) use it.
- `src/main/window.ts`: `createMainWindow`, which asks for 1400 x 900
  ([[security]] for its settings), and `keepRoomForPage`, which sets its
  smallest size (below).
- Tests: `e2e/app.spec.ts` (the panes under the strip, the version). The
  strip's tests are on [[project-tabs]].

## How it works

**The question before something cannot be taken back (#382).** Every inline
"are you sure?" in the window is a `ConfirmInline`, so how a confirm looks
and behaves is one decision in one place. `children` is the question,
`action` the button that does it, `label` the dialog's name (`role="dialog"`,
which the end-to-end specs find it by), and Cancel is always the other
button. `className` is `confirm-inline`, for a confirm under a row, or
`confirm`, for the one that floats under the project tabs; the type allows
only those two. The four users are stopping a team and stopping or removing
an agent (`AgentsPane.tsx`: `PairGroup` and `AgentRow`, [[agents-pane]]),
starting an issue that is blocked anyway (`StartConfirm` in `IssueParts.tsx`,
[[blocked-by]]) and removing a project (`ProjectTabs.tsx`). A new confirm
uses it, with no copy of its own. `ModelChanger` is not one: it has fields of
its own ([[models-and-effort]]).

**One request at a time (#394).** An action that asks the main process, and
that must not be asked twice by a double click, runs through `useOneAtATime`.
`run(task)` does nothing and returns `false` when a task runs already.
Otherwise it sets a ref at once and `busy` with it, starts the task, and
returns `true`; when the task settles, by a result, a rejection or a throw
before its first `await`, it resets both. The ref is what guards, because the
second click comes before React draws `busy`; `busy` is for drawing. The task
may set its own state, as `useAgentStarter` sets `startingKey` and
`startingTalk` and clears them in a `finally`. A new action that must run once
at a time uses it, with no ref of its own. The three users are keep awake
([[keep-awake]]), starting an agent from the agent bar ([[agent-bar]]) and
Clarify on an issue ([[issue-list]], [[issue-view]]). Start on an issue,
`start` in `useIssueStart`, is not guarded, so a double click on it still
asks twice; whether it should be is left to Jacob.

**The smallest window (#582).** Its page is never smaller than 900 x 600
(`MIN_PAGE_WIDTH` and `MIN_PAGE_HEIGHT`), on every system. Electron's minimum
size counts the window's frame, which is 28 px of title bar on the Mac and
more on Windows, where the menu is under it. So `keepRoomForPage` measures the
frame, the window's size less its content's, and adds it to the minimum. It
does so once, at the page's `dom-ready`: right after the window is made, the
menu's height is not counted yet.

**The status bar (#142).** Along the bottom, the app's name and version,
"Hecaton 1.2.12", so you can tell which build you are running. A build of
anything but a commit on `main`, such as a branch or a run from source with
changes, shows `-dev` after it: "Hecaton 1.2.12-dev". How the version is
worked out is on [[stack-and-tooling]].

## Decisions

- 2026-12-17 (#382): the window's four inline confirms are one `ConfirmInline`
  and the project tabs' one keeps its class `confirm` through a `className`
  prop, so the look stays as it was and the CSS is not touched. Ruled out:
  merging `confirm` and `confirm-inline` into one class, which would change
  how the project tabs' confirm looks; and giving `ModelChanger` the
  component, as it is not a copy.
- 2026-12-18 (#394): the three copies of the guard against a double click
  (a ref set at once plus a busy state) are one hook, `useOneAtATime`, so the
  reason is written once. It resets in a `finally`, so a rejected request now
  frees the guard, where the keep-awake and Clarify copies reset only on
  success. Ruled out: guarding `start` in `useIssueStart` too, which changes
  what a double click does and is Jacob's to decide; a unit test of the hook,
  since the window has no setup for rendering hooks (the e2e specs that press
  the three actions are the check); and treating the other
  `useRef(false)` flags in the window (`decided`, `refocus`, the drag flags) as
  copies, as they do other jobs and are never reset when a request settles.
- 2027-01-01 (#582): the smallest size, 900 x 600, counts for the page, not
  for the window with its frame, on every system. On Windows the agents pane
  did not fit in what a window 600 px high left the page. Ruled out: a page
  572 px high, which is what the Mac had, since in Windows' font it left the
  running agents about 16 px; and measuring the frame at `ready-to-show`,
  which is right too but came after a test's first resize.

## Gotchas

- **A bar whose content should scroll sideways needs `min-width: 0`.**
  `.app` is a grid with rows only, so its one column is `auto`, and a grid
  item keeps `min-width: auto`. A bar whose content is wider than the window
  then widens the whole column, and the window's right end goes off screen,
  instead of the bar holding to the window's width and its content
  scrolling. `.agent-bar` (#201) and `.tab-bar` (#485, [[project-tabs]])
  each set `min-width: 0` for this. Without it, 8 projects made the strip
  1922 px wide in a 1400 px window.
- The panes start right under the agent bar, whose height follows its
  icons: a change to `--bar-icon-size` moves every pane ([[icons-and-emblems]]).
- **The shortest window leaves the middle little height.** Measured on
  the Mac for #522: the agent bar is 169 px tall, so the terminal and the
  strip under it share 583 px in a window of 1400 by 900. With the page at its
  smallest height, 600 px, they share about 311 px at 1400 wide and 294 px at
  900 wide, where the terminal's header wraps. Those two are #522's 283 and
  266 px, measured with a page of 572 px, plus the 28 px #582 added. They are
  not measured again, nor on Windows, where the font is taller. Check a size an
  issue says fits "at the window's smallest height" against these
  ([[pane-sizes]]).
- The window's size differs from Mac to Mac, so a test must not depend on it
  ([[measuring-the-window]]).

## Known debt

- 2026-12-17 (#382): `ConfirmInline` does not yet move focus to its buttons or
  close on Escape. The issue asked only for the shared component, and it now
  has one place to go.
- 2026-12-17 (#382): `ConfirmInline.test.tsx` renders static markup, so it does
  not press the buttons. The end-to-end specs that press the four confirms
  cover the clicks.
- 2026-12-18 (#394): in `useAgentStarter` (`start`), the busy check now comes
  after `modelProblem`. While an agent is starting, a start with a bad model
  sets the model error before `run` refuses it, where before it did nothing.
  The error is true, so it is harmless.
- 2026-12-18 (#394): `useOneAtATime` has no unit test of its own. It could get
  one if the window ever gets a hook-rendering setup.
