---
title: End-to-end tests
summary: How the Playwright tests launch the real app with the fakes, three files at a time and with a window that is never shown, how the fake `claude` plays the agents, which spec covers what, where the helpers the specs share are, why a test must not depend on the window's size, and how a test measures the window with `boxOf` and no DOM types.
updated: 2026-12-15
---

## What it does

The end-to-end tests launch the real, built app with Playwright, with the
fake `claude`, `gh` and `caffeinate` first on the `PATH` ([[testing]]). They
run three test files at a time, and the app's window is never shown, so a
test run never takes your keyboard. The fake `claude` can play a team's
agents from a script, so `e2e/flow.spec.ts` runs the whole flow, from adding
a project to a cleaned-up merge.

## Where the code is

- `playwright.config.ts`: three workers, and the tests of one file in order.
  `npm run e2e` builds the app first, then runs them.
- `e2e/launch.ts`: `launchApp`, which every test starts the app through.
- `e2e/pair-setup.ts`: `setup`, a project with one repo and four issues for
  pair tests. The repo names GitHub as its origin but fetches from a local
  bare repository, so the app runs real git with no network. The file also
  holds most of the helpers that only the specs share: `addProject` and
  `newChat`, finders such as `agentBar`, `item`, `teamBlock` and `gate`, and
  the measuring helpers `boxOf`, `textEdges`, `textOverflow` and
  `fieldShape`. A spec imports a helper from here instead of writing its own
  copy (#314).
- `e2e/fix-setup.ts`: a pair whose pull request's head, checks, conflict and
  default branch run the test sets (#88).
- `e2e/colours.ts`: the window's colours as tests read them, and View >
  Appearance as tests choose it.
- `test/fakes/fake-program.cjs`: what the fake programs do, with the
  scenario folder and the script that plays the agents described at its top.
- `test/fakes/shell/fake-login-shell.sh`: the login shell a launched app
  reads its environment from.
- `src/main/window.ts`: `launchedByTest`, and `testLoadDelayMs`.
  `src/main/index.ts`: the stuck wait and keep awake's availability for
  tests.

## How it works

**A launch.** `launchApp` starts the built app with a new, empty data folder
of its own, which a test can pass to the next launch to restart the same
app, and a fake scenario of its own. It sets `SHELL` to the fake login
shell: your real shell config would put folders such as `/opt/homebrew/bin`
ahead of the fakes and let a test reach the real `gh` or `claude`. The fakes
always come first on the `PATH`, even for a test that asked for none. It
sets `colorScheme: null`, since Playwright would make every page light on its
own: the app decides, as it does outside tests.

**Three files at a time (#161).** Every launch has its own data folder and
its own fakes' folder, and the app opens no port, so files can run side by
side. The tests of one file run in order on one worker, since some files,
such as `app.spec.ts` and `terminal.spec.ts`, share one app between their
tests. Not more than three, because several teams can run the suite on the
same Mac at once.

**The window is never shown (#66).** `launchApp` sets `HECATON_E2E=1`. The
app then never shows its window or brings it forward, not even for a
notification click, and nothing opens on screen. So a test run never takes
the keyboard from the app you are using, and no key you press can land in
the app under test. The page still draws and keeps its timers, and Playwright
drives it without focus. The packaged app ignores the variable. A test that
needs the window focused sets that state itself. Logic that depends on
focus, such as when the issue list is fetched, is unit tested as a pure
function.

**Variables for tests**, read only with `HECATON_E2E=1`:

- `HECATON_E2E_STUCK_MS`: how long a team waits before it counts as stuck.
- `HECATON_E2E_LOAD_DELAY_MS`: holds the window's page back, so a terminal
  can print before the window listens (#97).
- `HECATON_E2E_KEEP_AWAKE`, `1` or `0`: whether keep awake is available, so
  the CI workflow on Linux, where the toggle is hidden, can test it against
  the fake `caffeinate` ([[keep-awake]]).

**The fake `claude` plays the agents.** A script in the scenario folder,
`claude-script.json`, is a list of steps, each for a role. A step runs when a
session whose name ends in that role starts, or when a line containing its
text is typed into one. Its reports run with the real report command from
the session's own brief, its requests with the real request command next to
it (#208), and the session then finishes its turn. The fake finds the report
command as the first line of the brief that matches `node … --token …`, and
the request command as that line with `report.cjs` swapped for
`request.cjs`. What each request printed, and its exit code, is appended to
`claude-requests.jsonl` in the scenario folder, for the test to read. A
chat has the role `chat`, and a step can have it name itself with the real
chat-name command from its brief (#144).

**Which spec covers what.** `e2e/` has a spec for each part of the app. These
cover the flow and the cases a unit test cannot show:

| Spec | What it covers |
| --- | --- |
| `flow.spec.ts` | The whole flow: the button path through a round of changes, the auto path held back by a blocker in another repo, the after step with the librarian, with something to file and with nothing, and a question that needs you |
| `worker-only.spec.ts` | The reviewer switched off: one agent, merged through the button (#198) |
| `fixes.spec.ts` | Failed checks after an approval, and a conflict in a wiki page that goes to the librarian |
| `stuck.spec.ts` | A stuck team, and a failing default branch that holds an approved team |
| `early-output.spec.ts` | A terminal that prints before the window listens (#97) |
| `reload.spec.ts` | A reload while a chat's answer is on its way: each line shows once (#118), and the new terminal does not answer the old one's queries (#127) |
| `shift-enter.spec.ts` | Shift+Enter sends a new line, not a carriage return, and Enter still sends one (#147) |
| `chat-name.spec.ts` | A new chat names itself after your first request, and a name from **Rename** wins (#144) |
| `status.spec.ts` | The built status command on a team's status file, in review and after the approval (#210) |
| `keep-awake.spec.ts` | Keep awake on and off against the fake `caffeinate`, which, like the real one with `-w`, ends when the app does, and kept across a restart (#114) |
| `appearance.spec.ts`, `appearance-switch.spec.ts` | View > Appearance and the Light, System and Dark switch, with an open terminal and across a restart (#157, #163, #171) |
| `project-tabs.spec.ts` | The selected project tab joined to the agent bar, in light and dark, and a tab under the pointer (#182) |
| `agent-bar.spec.ts`, `effort.spec.ts` | The Effort field looks like the Model field, in the agent bar, in **Model and effort** and in the settings (#179) |
| `scrollbar.spec.ts` | A terminal shown again after it was hidden follows its output and scrolls with its scrollbar (#188) |
| `taskmaster.spec.ts` | A led team (#211): the taskmaster alone while the strip says "deciding", a skip of the before step through the worker, the reviewer and Merge to a cleaned-up team, and a start of it whose planner asks you before the worker starts, each with the pane's order and the timeline |
| `clarify.spec.ts` | Clarify starts a planner alone on an issue, which asks you and updates it (#206), and Start and Clarify sit one gap apart at the right of a row with a short title ([[issue-list]], #310) |

How the window should look, which these specs check, is in
[`docs/design.md`](../design.md#16-the-window), section 16, until #274 and
#275 move it.

## Decisions

- 2026-12-12 (#66): a test never shows the window, and `bringForward` in
  `src/main/window.ts` is the one place the window comes forward, which does
  nothing in a test. A key pressed during a run had reached a terminal under
  test, as a stray space in its output.
- 2026-12-13 (#161): three test files at a time, and the tests of one file on
  one worker. Ruled out: spreading one file's tests over workers
  (`fullyParallel`), which broke the files that share one app, and more than
  three workers, since several teams run the suite on one Mac at once.
- 2026-12-15 (#280): the test of Done keeping its place (#170), in
  `e2e/agents-scroll.spec.ts`, checks that each row that was in view is still
  in view at the same pixel, and ignores a row that comes into view above
  them. When a running chat finishes, its row leaves what runs, so Done starts
  higher by that row's height and can show one more row on top. The pane is
  right to do that ([`docs/design.md`](../design.md#16-the-window), section
  16), and whether it happens depends on the window's height. Ruled out:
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

## Gotchas

- Run `e2e/flow.spec.ts` alone with
  `npm run build && npx playwright test e2e/flow.spec.ts`. It is the safety
  net for the whole flow.
- A test must not call `show()` or `focus()` on the window. Either would take
  the keyboard from you.
- `npm run e2e` tests the build in `out/`. A spec run alone with
  `npx playwright test` tests whatever was built last, so build first.
- **The window may not be 1400 x 900.** The app asks for that size
  (`createMainWindow` in `src/main/window.ts`), and macOS shrinks a window
  created taller than the work area of the screen it opens on, even one a
  test never shows. So a test that counts how many rows or lines fit, or
  which ones are in view, can pass on one Mac and fail on another, or on the
  same Mac with another display as the main one (#280). Check where the
  elements you care about are instead, as the Done test in
  `e2e/agents-scroll.spec.ts` does (see Decisions). Or set the size with
  `setSize` before you measure, as the second test in that file does and
  `e2e/agent-bar.spec.ts` does (the window's minimum size). On the hidden
  window of a test, macOS keeps a size set this way, even one past the work
  area, but never one below the window's minimum of 900 x 600: the second
  test asks for 1200 x 560 and gets 1200 x 600. Checked with Electron 45.7.0
  on 2026-12-15 (#296).
- **The e2e files have no DOM types.** They are typechecked with
  `tsconfig.node.json`, whose `lib` is `ES2023` alone, so code that runs in
  the window through `evaluate`, such as `getComputedStyle`, does not
  typecheck as it is. A file that needs it declares a local `StyleWindow`
  with only what it reads and casts `globalThis` to it, as `e2e/colours.ts`
  does. To measure where elements sit, read their boxes with `boxOf` from
  `e2e/pair-setup.ts` (see Decisions), which calls Playwright's
  `boundingBox()` and needs no DOM types, and take a length such as a gap
  from the layout instead of a style: the row test in `e2e/clarify.spec.ts`
  reads the row's gap as the space between the issue's number and its title.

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
