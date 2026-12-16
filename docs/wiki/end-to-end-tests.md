---
title: End-to-end tests
summary: How the Playwright tests launch the real app with the fakes, three files at a time and with a window that is never shown, and remove what a launch made, the variables for tests, how the fake `claude` plays the agents, which spec covers what, and where the helpers the specs share are.
updated: 2026-12-16
---

## What it does

The end-to-end tests launch the real, built app with Playwright, with the
fake `claude`, `gh` and `caffeinate` first on the `PATH` ([[testing]]). They
run three test files at a time, and the app's window is never shown, so a
test run never takes your keyboard. The fake `claude` can play a team's
agents from a script, so `e2e/flow.spec.ts` runs the whole flow, from adding
a project to a cleaned-up merge.

## Where the code is

- `playwright.config.ts`: three workers, the tests of one file in order, and
  the global setup in `test/global-setup.ts` ([[test-folders]]).
  `npm run e2e` builds the app first, then runs them.
- `e2e/launch.ts`: `launchApp`, which every test starts the app through, and
  which removes what it made once the app closes.
- `e2e/pair-setup.ts`: `setup`, a project with one repo and four issues for
  pair tests. The repo names GitHub as its origin but fetches from a local
  bare repository, so the app runs real git with no network. The file also
  holds most of the helpers that only the specs share: `addProject` and
  `newChat`, finders such as `agentBar`, `item`, `teamBlock` and `gate`, and
  the measuring helpers ([[measuring-the-window]]). A spec imports a helper
  from here instead of writing its own copy (#314).
- `e2e/fix-setup.ts`: a pair whose pull request's head, checks, conflict and
  default branch run the test sets (#88), and `script`, which writes the fake
  `claude`'s script from `Step`s. A step can play the taskmaster and make
  requests, an answer with its text on standard input among them (#213). A
  spec uses `script` instead of writing a copy of its own.
- `e2e/colours.ts`: the window's colours as tests read them, and View >
  Appearance as tests choose it.
- `test/fakes/fake-program.cjs`: what the fake programs do, with the
  scenario folder and the script that plays the agents described at its top.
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
`PATH`, even for a test that asked for none. It sets `colorScheme: null`,
since Playwright would make every page light on its own: the app decides, as
it does outside tests.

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

- `HECATON_E2E_STUCK_MS`: how long a team waits before it counts as stuck,
  a taskmaster may sit idle without deciding before it needs you (#212),
  and a taskmaster may sit idle after a question's line, or a question
  librarian after its start, before the question comes to you (#213, #220).
  It becomes `PairService`'s `stuckAfterMs`, in place of `STUCK_AFTER_MS`
  and `SILENT_AFTER_MS`, and the window's `questionWaitMs`, so the strip
  says what the reconciler does ([[question-wait]]). It does not shorten the
  taskmaster's five minutes at the after step (#219): see Known debt.
- `HECATON_E2E_LOAD_DELAY_MS`: holds the window's page back, so a terminal
  can print before the window listens (#97).
- `HECATON_E2E_KEEP_AWAKE`, `1` or `0`: whether keep awake is available, so
  the CI workflow on Linux, where the toggle is hidden, can test it against
  the fake `caffeinate` ([[keep-awake]]).

**The fake `claude` plays the agents.** A script in the scenario folder,
`claude-script.json`, is a list of steps, each for a role. A step runs when a
session whose name ends in that role starts, or when a line containing its
text is typed into one. A session's role is the last word of its name, after
the dashes, once a `-q<n>` at the end is taken off (#220): `...-worker` plays
`worker`, and a question librarian's `...-librarian-q1` plays `librarian`.
A chat's `...-chat-<n>` plays `chat`. Its reports run with the real report command from
the session's own brief, its requests with the real request command next to
it (#208), and the session then finishes its turn. The fake finds the report
command as the first line of the brief that matches `node … --token …`, and
the request command as that line with `report.cjs` swapped for
`request.cjs`. What each request printed, and its exit code, is appended to
`claude-requests.jsonl` in the scenario folder, for the test to read. A
chat has the role `chat`, and a step can have it name itself with the real
chat-name command from its brief (#144). Steps that match the same typed
text run in order, the first not yet run first, so a role can act
differently on the same line the second time; the steps that ran are kept
in `claude-script-done.json`.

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
| `taskmaster.spec.ts` | A led team (#211): the taskmaster alone while the strip says "deciding", a skip of the before step through the worker, the reviewer and Merge to a cleaned-up team, and a start of it whose planner asks you before the worker starts, each with the pane's order and the timeline. A worker that fails wakes the taskmaster, which sends the issue back to planning, and the worker reads it again when the planner is done; a taskmaster that makes no request needs you until it decides (#212). Once the pull request is approved and signed off, the taskmaster gets its line once and Merge waits for it: a skip of the after step merges with no librarian, and a start brings the librarian in, which files before the merge (#219) |
| `questions.spec.ts` | A led team's questions (#213): the taskmaster answers the worker's first question with the real request command and passes the second on. Only the second needs you, with one notification, the needs-you mark, the tab count and the Dock badge, and its click opens the worker's terminal. It checks the badges, the strip, the Questions list and exactly what the app typed. A second test leaves a question unanswered past the shortened wait, and it comes to you with "The taskmaster did not answer." |
| `ask-librarian.spec.ts` | A led team's question looked up (#220): the worker asks the taskmaster, which asks a librarian with the real request command; the app saves the question's file, starts `librarian-q1`, which answers the taskmaster, types the answer's line to it and stops the librarian, and the taskmaster passes the answer on. It checks the files, the strip's "with a librarian" and what the librarian found, the librarian stopped with Restart, the timeline, that nothing needs you, and exactly what the app typed |
| `clarify.spec.ts` | Clarify starts a planner alone on an issue, which asks you and updates it (#206), and Start and Clarify sit one gap apart at the right of a row with a short title ([[issue-list]], #310) |

How the window should look, which these specs check, is in
[`docs/design.md`](../design.md#16-the-window), section 16, until #274 and
#275 move it. How a spec measures it is on [[measuring-the-window]].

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
- The fake `claude`'s `attach` prints plain lines on the normal screen. It
  never switches to the alternate screen, as the real `claude attach` does
  ([[claude-code-terminal]]). So a session's terminal in a test has a
  scrollback and a scrollbar that a real session's terminal does not, and no
  spec shows a terminal on the alternate screen. The chat in
  `scrollbar.spec.ts` passes for that reason.

## Known debt

- 2026-12-16 (#328): the taskmaster's five minutes at the after step are not
  shortened by `HECATON_E2E_STUCK_MS`: `decideTeam` calls `afterStepCall`
  with no `waitMs`. No end-to-end test waits for them.
- 2026-12-15 (#321): `appLines` in `e2e/taskmaster.spec.ts` is another copy
  of the typed lines by role of `e2e/round-limit.spec.ts`. Filed as #320,
  labelled `tech-debt`.
- 2026-12-16 (#332): `typedByApp`, the lines the app typed less your own,
  is written in both `e2e/questions.spec.ts` and `e2e/ask-librarian.spec.ts`.
  Two copies, fine for now. The spec's reader of `claude-requests.jsonl` is
  one of the four that #331 makes one.
- 2026-12-16 (#324): `e2e/questions.spec.ts` adds a third recorder of the
  notifications and the Dock badge, with `e2e/needs.spec.ts` and
  `e2e/flow.spec.ts` (#322), and one more helper that switches a role on in
  the project settings, with `e2e/pair-setup.ts`, `e2e/sign-off.spec.ts`,
  `e2e/clarify.spec.ts` and `e2e/taskmaster.spec.ts` (#323). Both are filed,
  labelled `tech-debt`.
- 2026-12-16 (#329): in `e2e/scrollbar.spec.ts`, the comment above the chat
  test says every chat prints more lines than fit "as Claude Code draws its
  conversation". A real session draws on the alternate screen instead
  ([[claude-code-terminal]]). The test is still right about output on the
  normal screen. Only the reason in the comment is out of date.
