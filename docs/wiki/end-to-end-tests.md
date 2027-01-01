---
title: End-to-end tests
summary: How the Playwright tests launch the real app with the fakes, three files at a time and with a window that is never shown, and remove what a launch made, the variables for tests, and the screenshot script that is not a test.
updated: 2027-01-01
---

## What it does

The end-to-end tests launch the real, built app with Playwright, with the
fake `claude`, `gh` and `caffeinate` first on the `PATH` ([[testing]]), and
on Windows the fake `claude` and `gh` named as test programs
([[checks-on-windows]]). They run three test files at a time, and the app's
window is never shown, so a test run never takes your keyboard. The fake
`claude` can play a team's agents from a script ([[fake-agents]]), so
`e2e/flow.spec.ts` runs the whole flow, from adding a project to a
cleaned-up merge.

## Where the code is

- `playwright.config.ts`: three workers, the tests of one file in order, and
  the global setup in `test/global-setup.ts` ([[test-folders]]).
  `npm run e2e` builds the app first, then runs them.
- `playwright.screenshot.config.ts` and `e2e/window.screenshot.ts`: the
  README's picture of the window, made with `npm run screenshot`. It is not
  a test, and no check runs it ([[screenshots]]).
- `e2e/launch.ts`: `launchApp`, which every test starts the app through, and
  which removes what it made once the app closes.
- `e2e/pair-setup.ts`, `e2e/fix-setup.ts` and `e2e/colours.ts`: the helpers
  the specs share ([[end-to-end-helpers]]), such as `setup`
  ([[end-to-end-setup]]), and `script`
  and `requests` for a team the fake `claude` plays ([[fake-agents]]). A
  spec imports a helper from there instead of writing its own copy.
- `test/fakes/fake-program.cjs`: the fake programs, with the scenario folder
  described at its top, which lists the file of each program. The script that
  plays the agents is described at the top of `test/fakes/fake-agents.cjs`
  ([[fake-agents]]).
- `test/fakes/shell/fake-login-shell.sh`: the login shell a launched app
  reads its environment from.
- `src/main/window.ts`: `launchedByTest`, and `testLoadDelayMs`.
  `src/main/index.ts`: `stuckAfterMs`, the stuck wait, which a silent
  taskmaster's and a question's share, and keep awake's availability for
  tests.

## How it works

**A launch.** `launchApp` starts the built app with a new, empty data folder
of its own and a fake scenario of its own. It removes both once the app has
closed, on the app's `close` event, and also when the launch itself throws.
That holds for a failed test too: Playwright closes an app a test left open,
and the event fires. A data folder or scenario a test passes in is the
test's to remove. So a test that restarts the app on the same data makes its
own data folder with `tempFolder('hecaton-e2e-')`, passes it as
`userDataDir` to each launch, and removes it in its last `finally`, as
`e2e/layout.spec.ts` does. How the other temporary folders of a run are
removed is on [[test-folders]].

`launchApp` sets `SHELL` to the fake login shell: your real shell config
would put folders such as `/opt/homebrew/bin` ahead of the fakes and let a
test reach the real `gh` or `claude`. The fakes always come first on the
`PATH`, and on Windows are named as test programs in `scenario.env`, even
for a test that asked for none. It passes on the run's environment without
the git repository variables (`withoutGitRepo`), so the app's own git calls
act on the folders they are given, also in a run started by git
([[testing]], #508). It sets `colorScheme: null`,
since Playwright would make every page light on its own: the app decides, as
it does outside tests.

On every system but macOS `launchApp` also passes
`--disable-frame-rate-limit` (`CHROMIUM_SWITCHES`), since a hidden window
draws about one frame a second on Windows and on Linux under `xvfb-run`
([[checks-on-windows]], [[checks-on-linux]]). On Windows the timeouts are
longer too. It returns once the page has loaded, when the window has its
smallest size ([[window]]).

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
function. With the same variable the app shows no system notification and sets
no Dock badge ([[recording-notifications]]).

**Variables for tests**, read only with `HECATON_E2E=1`:

- `HECATON_E2E_STUCK_MS`: how long a team waits before it counts as stuck,
  a taskmaster may sit idle without deciding before it needs you (#212),
  a taskmaster may sit idle after a question's line, or a question
  librarian after its start, before the question comes to you (#213, #220),
  an agent may sit idle owing a report before it is told to continue
  (#518, [[interrupted-agents]]), and a hand-off may wait on a busy session
  before it needs you, in place of `BUSY_HANDOFF_MS` (#517,
  [[busy-hand-offs]]).
  It becomes `PairService`'s `stuckAfterMs`, in place of `STUCK_AFTER_MS`
  and `SILENT_AFTER_MS`, and the window's `questionWaitMs`, so the strip
  says what the reconciler does ([[question-wait]]). It does not shorten the
  taskmaster's five minutes at the after step (#219): see Known debt.
- `HECATON_E2E_LOAD_DELAY_MS`: holds the window's page back, so a terminal
  can print before the window listens (#97).
- `HECATON_E2E_PROGRAMS`: the program to start for `claude` and `gh`, such
  as Node with a fake's script, which `createFakeScenario` sets on Windows
  only. It is read in every command's own environment, so it works in the
  unit and integration tests too ([[checks-on-windows]]).
- `HECATON_E2E_KEEP_AWAKE`, `1` or `0`: whether keep awake is available, so
  the CI workflow on Linux, where the toggle is hidden, can test it against
  the fake `caffeinate` ([[keep-awake]]).
- `HECATON_E2E_CLAUDE_DIR`: the folder the app reads transcripts and job
  states from in place of your `~/.claude`, the fake `claude`'s
  `<scenario>/claude-home`, which `createFakeScenario` sets (#573,
  [[restart-on-model]]; and a failed session's reason, #574,
  [[claude-code-failed-sessions]]). `src/main/index.ts` reads it only when
  `launchedByTest()` and gives it to `ClaudeBackgroundRunner` as
  `claudeDir`.

**The fake `claude` plays the agents** of a team from a script the spec
writes with `script`, with the real report and request commands from each
session's brief, and any session that names itself, a chat or an agent
from the bar among them, with the chat-name command from its own. A spec
that plays a team reads back what each request printed with `requests`,
and what the app typed into which role with `typedByRole`. How
the fake reads the script, and the record it keeps of each request, are on
[[fake-agents]].

**Which spec covers what**, a table of the specs that cover the flow and the
cases a unit test cannot show, and why a check through the real app is made
in one spec, are on [[end-to-end-specs]].

**Pictures of the window**, the README's and screenshots for a pull
request, are made the same way, through `launchApp` with the window never
shown: see [[screenshots]].

## Decisions

- 2026-12-12 (#66): a test never shows the window, and `bringForward` in
  `src/main/window.ts` is the one place the window comes forward, which does
  nothing in a test. A key pressed during a run had reached a terminal under
  test, as a stray space in its output.
- 2026-12-13 (#161): three test files at a time, and the tests of one file on
  one worker. Ruled out: spreading one file's tests over workers
  (`fullyParallel`), which broke the files that share one app, and more than
  three workers, since several teams run the suite on one Mac at once.
- 2026-12-16 (#333): `launchApp` removes the data folder and the scenario it
  made on the app's `close` event, so no spec has to remember it, and a test
  that restarts the app owns its data folder. Ruled out: a Playwright
  fixture, which would have meant changing the `test` import of 61 specs;
  removing the folder at the end of the test from inside `launch.ts`, which
  Playwright has no hook for; and `launchApp` keeping its folder for a later
  launch, which `close` cannot know about.
- 2027-01-01 (#616): `CHROMIUM_SWITCHES` lifts the frame rate limit on
  every system but macOS, where #582 had it on Windows only, since Linux
  under `xvfb-run` draws a hidden window as slowly. Ruled out: "Windows or
  Linux", and the switch on macOS too. The Mac's hidden window already draws
  about 60 frames a second, and an unlimited rate there would only add load
  when several teams run the suite on it at once.

## Gotchas

- Run `e2e/flow.spec.ts` alone with
  `npm run build && npx playwright test e2e/flow.spec.ts`. It is the safety
  net for the whole flow.
- A test must not call `show()` or `focus()` on the window. Either would take
  the keyboard from you.
- `npm run e2e` tests the build in `out/`. A spec run alone with
  `npx playwright test` tests whatever was built last, so build first.
- A test must not depend on the window's size, which is not the same on
  every Mac: see [[measuring-the-window]].
- Most specs depend on a new project's role switches: `addProject` leaves
  the worker and the reviewer on and switches the other built-in roles off
  ([[end-to-end-setup]]). A change to a role's default, or to what
  `addProject` switches, reaches every spec that adds a project
  ([[settings-roles]]).
- The fake `claude`'s `attach` prints plain lines on the normal screen. It
  never switches to the alternate screen, as the real `claude attach` does
  ([[claude-code-terminal]]). So a session's terminal in a test has a
  scrollback and a scrollbar that a real session's terminal does not, and no
  spec shows a terminal on the alternate screen. The chats in
  `scrollbar.spec.ts` pass for that reason. Only the README's picture
  switches to it, in the text it gives `attachPrints` ([[screenshots]]).

## Known debt

- 2026-12-16 (#328): the taskmaster's five minutes at the after step are not
  shortened by `HECATON_E2E_STUCK_MS`: `decideTeam` calls `afterStepCall`
  with no `waitMs`. No end-to-end test waits for them.
- 2026-12-16 (#329): in `e2e/scrollbar.spec.ts`, the comment of
  `printingChats`, which both chat tests use, says every chat prints more
  lines than fit "as Claude Code draws its conversation". A real session
  draws on the alternate screen instead ([[claude-code-terminal]]). The
  tests are still right about output on the normal screen. Only the reason
  in the comment is out of date.
- 2026-12-23 (#548): `pluginDirs` in `e2e/project-roles.spec.ts`, every
  `--plugin-dir` of a start, sits next to a `pluginDir` in
  `e2e/skills.spec.ts` and one in `e2e/planner.spec.ts`, each the first.
  They read different things, so they are not copies, but a shared reader
  of a start's arguments in `e2e/` would serve all three.
- 2026-12-31 (#580): `e2e/role-packs.spec.ts` has a second copy of
  `pluginDirs`, the one in `e2e/project-roles.spec.ts`. Two copies are
  fine; a third is the time for a shared helper ([[test-helpers]]).
- 2027-01-01 (#617): the comment on `CHROMIUM_SWITCHES` in `e2e/launch.ts`
  names Windows and Linux under `xvfb-run`, but the switch is passed on any
  system but macOS, a Linux desktop with a real display among them.
  Harmless.
