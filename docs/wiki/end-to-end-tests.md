---
title: End-to-end tests
summary: How the Playwright tests launch the real app with the fakes, three files at a time and with a window that is never shown, and remove what a launch made, the variables for tests, which spec covers what, and the screenshot script that is not a test.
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

On Windows `launchApp` also passes `--disable-frame-rate-limit`
(`CHROMIUM_SWITCHES`), since a hidden window there draws about one frame a
second, and the timeouts are longer ([[checks-on-windows]]). It returns once
the page has loaded, when the window has its smallest size ([[window]]).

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
function. The hidden window does not keep the system notifications and the
Dock badge off your screen: only a spec that calls `recordNotifications`
does, and most specs in which something needs you do not yet
([[recording-notifications]]).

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

**Which spec covers what.** `e2e/` has a spec for each part of the app. These
cover the flow and the cases a unit test cannot show:

| Spec | What it covers |
| --- | --- |
| `flow.spec.ts` | The whole flow: the button path through a round of changes, the auto path held back by a blocker in another repo, the after step with the librarian, with something to file and with nothing, and a question that needs you |
| `worker-only.spec.ts` | The reviewer switched off: one agent, merged through the button (#198) |
| `fixes.spec.ts` | Failed checks after an approval, and a conflict in a wiki page that goes to the librarian |
| `stuck.spec.ts` | A stuck team, and a failing default branch that holds an approved team |
| `explain.spec.ts` | **Explain** on a running team: a double click starts one explainer with the fixed first prompt and the Read rule for the team's folder, on your default model, with the worker's output written; it is listed with the chats, "Explain #3" on its second line, and the next click opens it and starts no other (#305, [[explainers]]) |
| `early-output.spec.ts` | A terminal that prints before the window listens (#97) |
| `reload.spec.ts` | A reload while a chat's answer is on its way: each line shows once (#118), and the new terminal does not answer the old one's queries (#127) |
| `shift-enter.spec.ts` | Shift+Enter sends a new line, not a carriage return, and Enter still sends one (#147) |
| `chat-name.spec.ts` | A new chat names itself after your first request, and a name from **Rename** wins (#144) |
| `agent-name.spec.ts` | Every agent names itself (#532, [[chat-names]]). An agent from the bar starts with the naming part and its allow rule, names itself after your first request with its role on the line under its name, keeps the name across a stop and a restart from Done and a restart of the app, and **Remove** forgets it and deletes its name file. A team's worker names its own part of the work, shown under the team's heading with "Worker" on the line under it and in the terminal title, what needs you calls it "Worker (Mirror test plan)", and **Stop** deletes the team's name files |
| `status.spec.ts` | The built status command on a team's status file, in review and after the approval (#210) |
| `keep-in-checkout.spec.ts` | The edit guard (#300): **Keep agents in their checkout** on by default with its text, a team's worker started with the `PreToolUse` hook for its checkout, whose command, run by the spec through `/bin/sh` with a Write to your working copy, refuses it and puts "Blocked an edit outside the checkout" on the timeline under the worker; with the setting off, the worker starts with no hook ([[edit-guard]]) |
| `keep-awake.spec.ts` | Keep awake on and off against the fake `caffeinate`, which, like the real one with `-w`, ends when the app does, and kept across a restart (#114) |
| `appearance.spec.ts`, `appearance-switch.spec.ts` | View > Appearance and the Light, System and Dark switch, with an open terminal and across a restart (#157, #163, #171) |
| `project-tabs.spec.ts` | The selected project tab joined to the agent bar, in light and dark, and a tab under the pointer (#182). With projects added until the row overflows, at the window's minimum size: `+`, both usage bars and **Settings** inside the window, the wheel and a sideways swipe, the thin thumb, and the selected tab kept in view after a selection, a click and a move from the keyboard, and a drag on the scrolled row (#485) |
| `activity.spec.ts` | The mark on a tab that is not selected (#495, #502, #510): a running team's turning ring and its words while an agent works, standing still with reduce motion, the still dot while every agent waits, next to the count of what needs you, and gone on the merge; and an idle chat's still dot, gone once the chat is stopped ([[project-activity]]) |
| `agent-bar.spec.ts`, `effort.spec.ts` | The Effort field looks like the Model field, in the agent bar, in **Model and effort** and in the settings (#179) |
| `scrollbar.spec.ts` | A terminal shown again after it was hidden follows its output and scrolls with its scrollbar (#188), also when xterm resumes its renderer late, after a switch of projects and after the window shrank while it was hidden (#500, [[hidden-terminals]]) |
| `taskmaster.spec.ts` | A new project's team begins with the taskmaster alone on Start (#326). A led team (#211): the taskmaster alone while the strip says "deciding", a skip of the before step through the worker, the reviewer and Merge to a cleaned-up team, and a start of it whose planner asks you before the worker starts, each with the pane's order and the timeline. A worker that fails wakes the taskmaster, which sends the issue back to planning, and the worker reads it again when the planner is done; a taskmaster that makes no request needs you until it decides (#212). Once the pull request is approved and signed off, the taskmaster gets its line once and Merge waits for it: a skip of the after step merges with no librarian, and a start brings the librarian in, which files before the merge (#219). With the taskmaster's choice switched on in the settings dialog and the worker at Default, the taskmaster chooses `sonnet` and `high`, and the worker starts with `--model sonnet --effort high`, which its row and the timeline show (#432, [[lead-choice]]) |
| `questions.spec.ts` | A led team's questions (#213): the taskmaster answers the worker's first question with the real request command and passes the second on. Only the second needs you, on the taskmaster (#544), with one notification, the team's only needs-you mark, the tab count and the Dock badge, and its click opens the taskmaster's terminal. You answer there, the taskmaster passes your words on with the answer request, and the Questions list says "answered" with them. It checks the badges, the strip, the Questions list and exactly what the app typed. A second test leaves a question unanswered past the shortened wait, and it comes to you on the worker with "The taskmaster did not answer." |
| `ask-librarian.spec.ts` | A led team's question looked up (#220): the worker asks the taskmaster, which asks a librarian with the real request command; the app saves the question's file, starts `librarian-q1`, which answers the taskmaster, types the answer's line to it and stops the librarian, and the taskmaster passes the answer on. It checks the files, the strip's "with a librarian" and what the librarian found, the librarian stopped with Restart, the timeline, that nothing needs you, and exactly what the app typed |
| `project-roles.spec.ts` | Project roles (#533): a repo's role is listed in its project only, on, and starts from the bar on its step's brief while an issue's team stays built in. A led team's taskmaster picks one, `gamedev`, at build with the real request command; it builds the issue on the worker's brief with its own skill, shows by its title with its own emblem, is reviewed and merged, is stopped in the clean-up, and no worker ever starts (#222, [[lead-pick]]). In a base folder of two repos, a bar start of a project role passes the app's skills and then its repo skills plugin, only a manifest and a link to its own repo's skills, while the worker gets the app's alone (#538, [[skills]]). Its own icon, kept to simple shapes, in the bar and on its tile, and its letter with the reason when its drawing is wrongly sized (#534, [[role-drawings]]) |
| `role-packs.spec.ts` | Role packs (#577, [[role-packs]]): a project role of the project `godot` added to two projects from Settings > Roles, with Add, and Remove before Save; its icon in the bar, its repo's skills linked into its session, a change to it reaching both, kept across a restart, its row with the reason once `godot` is removed and back once it is added again, and Remove saved. A led team's taskmaster has the added pack in its brief, its pick is accepted, and a pick of a pack whose file is gone is refused |
| `auto-queue.spec.ts` | Auto queue (#430) against the fake `gh`: with the switch on, a Ready issue starts and a Blocked one waits for it with the "auto" mark, an `idea` issue and one from someone who cannot push are left alone, the team's log starts with `auto-queued`, an issue that appears later is queued after the next fetch, and turning it off leaves the queue as it is ([[auto-queue]]) |
| `clarify.spec.ts` | Clarify starts a planner alone on an issue, which asks you and updates it (#206), and Start and Clarify sit one gap apart at the right of a row with a short title ([[issue-list]], #310) |
| `open-folder.spec.ts` | `hecaton <folder>` (#303), as a launch with `args` and as a second start with `startAgain` while the app is open: a subfolder of a repo in a folder of repos selects that project, a base folder inside another project's selects the nearer project, and a base folder its own; a folder that is no project is added, at its git repository's top folder at start and as it is in the open app; a plain second start changes nothing; and a missing folder adds nothing and shows its message, also when it was sent before the window loaded ([[hecaton-command]]) |

How the window should look, which these specs check, is on [[window]],
[[project-tabs]], [[agent-bar]], [[icons-and-emblems]], [[keep-awake]], [[colours-and-themes]]
and [[label-colours]], and the panes on [[agents-pane]], [[badges]],
[[terminal-pane]], [[issue-view]], [[issue-list]] and [[usage-bar]]. How a
spec measures it is on [[measuring-the-window]].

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
  ([[project-settings]]).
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
