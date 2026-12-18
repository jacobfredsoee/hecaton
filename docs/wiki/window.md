---
title: The window
summary: The window's layout from top to bottom, the drawing, the project tabs as folder tabs with the usage bar and Settings at the strip's right end, the status bar with the app's version, `ConfirmInline`, the one "are you sure?" the window asks, and `useOneAtATime`, the one guard against a double click.
updated: 2026-12-18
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
           | +--------------------------------+ | | > ~/code/memini [Rescan] |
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
 Hecaton 1.1.12
```

The panes are on their own pages: the agents on [[agents-pane]], with their
[[badges]]; the terminal and the strip under it on [[terminal-pane]], with
the panes' widths; the selected issue on [[issue-view]]; the issue list on
[[issue-list]], under the project box of [[projects-and-repos]]. The usage
bars are on [[usage-bar]], and what needs you on [[notifications]]. The
emblems are on [[icons-and-emblems]], keep awake on [[keep-awake]], the
colours and light mode on [[colours-and-themes]], and the label pills'
colours on [[label-colours]].

## Where the code is

- `src/renderer/src/App.tsx`: `App`, which lays out the strip, the agent bar,
  the three panes and the status bar, and holds what is selected in each
  project.
- `src/renderer/src/styles.css`: `.app`, a grid of four rows: 36 px for the
  strip, the agent bar's own height, the panes, and 24 px for the status bar.
  The strip is `.tab-bar`, the tabs `.project-tabs` and `.project-tab`.
- `src/renderer/src/projects/ProjectTabs.tsx`: `ProjectTabs`, with the tabs,
  `+`, the usage bars and **Settings**, and `ActivityIcon`, the ring on a tab
  where something runs. Dragging a tab is `tabDrag.ts` ([[projects-and-repos]]).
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
- `src/main/window.ts`: `createMainWindow`, which asks for 1400 x 900, with a
  minimum of 900 x 600 ([[security]] for its settings).
- Tests: `e2e/app.spec.ts` (the panes under the strip, the version),
  `e2e/project-tabs.spec.ts` (the folder tabs in light and dark, a tab under
  the pointer), and `src/renderer/src/projects/tabDrag.test.ts`.

## How it works

**The project tabs (#82, #182).** They are folder tabs, as Chrome's are.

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
- A tab holds its project's name, the ring when something runs in it (#82),
  the count of what needs you, and × at its right end, which gets a small
  round background under the pointer. It is as wide as these need, so a name
  is never cut off. Its tooltip is the project's base folder.
- With more tabs than room, the row scrolls sideways, with no scrollbar
  drawn.
- A tab can be dragged, or moved from the keyboard, into another place,
  which is kept ([[projects-and-repos]], #183). × asks before it forgets the
  project.
- `+` comes right after the last tab. The usage bars and **Settings** stay at
  the strip's right end. **Settings** is there only while a project is
  selected.

When a tab shows its ring is on [[agents-pane]], and the count of what
needs you on [[notifications]].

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

**The status bar (#142).** Along the bottom, the app's name and version,
"Hecaton 1.1.12", so you can tell which build you are running. A build of
anything but a commit on `main`, such as a branch or a run from source with
changes, shows `-dev` after it: "Hecaton 1.1.12-dev". How the version is
worked out is on [[stack-and-tooling]].

## Decisions

- 2026-12-13 (#182): the project tabs are folder tabs, as Chrome's are, and
  the selected one is marked by its shape, joined to the agent bar. Ruled
  out: the 2 px accent line along the bottom of the selected tab, which #83
  had given it; terminal tabs keep theirs.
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

## Gotchas

- The panes start right under the agent bar, whose height follows its
  icons: a change to `--bar-icon-size` moves every pane ([[icons-and-emblems]]).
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
