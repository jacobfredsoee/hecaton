---
title: End-to-end helpers
summary: The helpers the end-to-end specs share in `e2e/`, what each file holds, `launchApp`'s `args` and `startAgain`, which start the app with a folder and a second time, `newChat` and `stopAgent`, which start a chat and stop an agent from the agents pane, `agentsPane`, `issuesPane`, `issueView` and `columnNames` for the window's panes and the agent bar's columns, where the helpers for a project's setup, the fake `gh`, the fake agents, the first team and the terminal are, `colours.ts` with its one colour probe and the View > Appearance helpers, and the copies in specs that should call them.
updated: 2027-01-01
---

## What it does

The [[end-to-end-tests]] share small helpers in `e2e/`, next to the specs. A
spec imports a helper from there instead of writing its own copy, so a change
to the app or to the fakes is made in one place. The fakes and the git
helpers, which the unit tests use too, are in `test/helpers/`
([[test-helpers]]).

## Where the code is

- `e2e/launch.ts`: `launchApp`, which every test starts the app through
  ([[end-to-end-tests]]), with `args` after the app's own (#303), and
  `PROJECT_ROOT`. `startAgain`, which starts the app a second time on the
  same data folder, and `appEnvironment`, which builds the environment of
  both from a scenario. Next to them, `recordNotifications`, for a
  spec that reads or clicks the system notifications or reads the Dock
  badge: see [[recording-notifications]].
- `e2e/pair-setup.ts`: `setup`, a project for pair tests with the one
  `cleanup()` it returns, and `addProject`, which adds a folder through Add
  project with the worker and the reviewer on: both are on
  [[end-to-end-setup]]. The file also holds most of the helpers that only
  the specs share: the helpers that open, change and save the project's
  settings, `openSettings`, `saveSettings`, `autoMergeByDefault`,
  `switchRolesOn` and `switchRolesOff` ([[end-to-end-settings-helpers]]),
  `newChat` and `stopAgent`, which start a chat from the agent bar and stop
  an agent from the agents pane (#501), the finders of the window's panes
  and of the agent bar, `agentsPane`, `issuesPane`, `issueView`,
  `agentBar`, `barColumn` and `columnNames` (#373), other finders such as
  `item`, `teamBlock`, `teamStrip` and `gate`, the measuring helpers
  ([[measuring-the-window]]) (#314), and the terminal helpers
  `shownTerminal`, `terminalText`, `typeLine`, `writeToTerminal` and
  `openFakeTerminal` ([[end-to-end-terminal-helpers]]) (#363).
- `e2e/fix-setup.ts`: a pair whose pull request #12 is on GitHub as the fake
  `gh` shows it (#88). The builders of what the fake `gh` prints,
  `pullRequest`, `shownRules`, `mergeableRules`, `merges`, `ghIssue`,
  `ghLabels` and `github`, with `SHA1`, `SHA2` and `wikiConflict`, are on
  [[fake-gh-helpers]]. For a team, or a chat, the fake `claude` plays, it
  holds `Step`, `script`, which writes the script,
  `requests`, which reads what each request printed, and `typedByRole`,
  which reads what the app typed into each role: they are on
  [[fake-agents]]. And `REPORT`, the built report command, and `firstTeam`,
  which reads the selected project's id and its first team's record, gives
  the paths of its log, pairs file and folder, and reports as one of its
  agents: they are on [[first-team]] (#356, #413).
- `e2e/colours.ts`: the window's colours as tests read them: `variable`,
  which reads a colour variable from the root, and `computedColour(page,
  variable)`, which gives the colour a variable has on a probe `span`, as
  the window writes it, and is the one colour probe in `e2e/` (#374). And
  View > Appearance as tests use it: `APPEARANCE_CHOICES`, the type
  `AppearanceChoice` made from it, `chooseInMenu(app, choice)` and
  `menuState(app)`, which gives the checked choices and what `nativeTheme`
  was given.

## How it works

- **A spec finds a pane of the window, or reads the agent bar's columns,
  with the finders of `e2e/pair-setup.ts` (#373).** `agentsPane(page)` is the
  left pane, `issuesPane(page)` the pane of all the project's issues, with
  Ready and Blocked in it, and `issueView(page)` the selected issue in the
  middle. All three find a region by its name with `exact: true`, so `Issue`
  never also matches `Issues`. `agentBar(page)` is the bar under the project
  tabs, `barColumn(page, name)` one icon's column in it, and
  `columnNames(page)` the names of its columns from the left, read from their
  `aria-label`. A spec declares none of these itself, so a renamed pane or
  bar group is one change. The loop over `['Agents', 'Terminal', 'Issues']` in
  `e2e/app.spec.ts` stays: it checks that the three panes exist and is not a
  finder. A spec that has a local named `issueView` calls it something else,
  such as `view`, so it does not shadow the export.
- **A spec stops a chat, a talk or another agent in the agents pane with
  `stopAgent(page, label)` (#501),** as you do ([[chats-and-talks]]): it
  clicks **Stop** in the pane's top list, checks that the dialog
  `Stop <label>` says "Stop <label>? Its conversation is kept, and you can
  restart it from Done.", one sentence for every agent in the pane
  (`AgentRow` in `src/renderer/src/agents/AgentsPane.tsx`), and clicks its
  **Stop**. Select the agent first, since **Stop** shows only on the
  selected row: with none selected the click times out, and with another
  one the dialog's name does not match, so the test fails and stops
  nothing. A chat `newChat` starts is selected already. Each spec checks
  what follows the stop itself, such as "Done (1)". A team is stopped from
  its block, with another dialog, "Stop the team on #N", which
  `pairs.spec.ts` and `unblocked.spec.ts` click themselves.
- **A spec that starts the app with a folder, or a second time,** as
  `hecaton <folder>` does (#303), passes the folder in `launchApp`'s `args`
  and calls `startAgain(launched, args)`. That spawns the same Electron
  binary on `launched`'s data folder, with its output ignored. Its
  environment is built by the same `appEnvironment` from `launched`'s
  scenario, but without the `env` option given to `launchApp`, so a variable
  a spec passed there does not reach the second start. It resolves with the
  exit code once the second start has handed its arguments to the open app
  and quit, and stops one still running after 20 seconds, such as one that
  took the lock, and rejects. Playwright does not know of it, so a spec
  checks what it did in `launched.page`, as `e2e/open-folder.spec.ts` does
  ([[hecaton-command]]).
- **A spec that plays a team or a chat** writes the fake `claude`'s script
  with `script`. A spec that plays a team reads back what happened with
  `requests` and `typedByRole` ([[fake-agents]]). A chat runs no request,
  and `typedByRole` would give its `...-chat-<n>` the role `<n>`, so
  `e2e/chat-name.spec.ts` reads the chat's name from the window and the
  app's data.
- **A spec that acts as an agent of a team, or reads the app's data**, such
  as the project's id, the team's record or the path of its log, does it with
  `firstTeam` and declares no `REPORT` of its own ([[first-team]]).
- **A spec that shows a pull request or lists an issue on the fake `gh`**
  builds its rules with the helpers on [[fake-gh-helpers]], and writes no
  `pr list --head` or `pr view` rule, and no issue object, by hand.
- **A spec that needs a colour calls `computedColour`, and one that uses
  View > Appearance calls the helpers of `colours.ts` (#374).** It writes no
  probe of its own, and no `CHOICES` list, `choose` or `menuState`. An
  emblem colour such as `--emblem-cream` is
  `computedColour(page, '--emblem-cream')`: the whole variable name is the
  argument, so no wrapper per prefix.
- **The rule of three** holds for these helpers as for the others
  ([[test-helpers]]): two copies in two specs are fine, and a third is filed
  as an issue labelled `tech-debt`, which makes them one helper. The
  decision of each helper, on its page, says which copies it replaced.

## Decisions

- 2026-12-21 (#501): the six copies of the steps that stop an agent from
  the pane are one `stopAgent(page, label)` in `e2e/pair-setup.ts`, next to
  `newChat`, so a change to **Stop**, its dialog or its sentence is one
  change. It takes no option and always checks the sentence, so
  `activity`, `pairs` and `rename` now check it too. The local `stop()` in
  `e2e/agents.spec.ts` stays, with only its checks after the stop, as that
  test stops Chat 1 twice. Ruled out: finding the agent's row by its label,
  more code and no safety, since only the selected row has **Stop** and the
  dialog's name pins the label; and folding in the stop of a team, whose
  dialog and words are not the same.
- 2026-12-17 (#374): the colour probe is one `computedColour` in
  `e2e/colours.ts`, and `AppearanceChoice` is derived from the exported
  `APPEARANCE_CHOICES` tuple, so the list `menuState` walks and the type
  cannot drift apart. `variableColour` (`pair-setup.ts`) and `paintColour`
  (`keep-awake.spec.ts`) are gone, and `appearance-switch.spec.ts` takes its
  choices from `colours.ts` too. `paintColour` was not kept as a wrapper:
  `keep-awake.spec.ts` calls `computedColour(page, `--emblem-${paint}`)`.
  Ruled out: a thin wrapper per prefix, which is a second name for the same
  probe; and importing `AppearanceChoice` into `appearance.spec.ts`, which
  has no use for the type once `choose` is gone.
- 2026-12-17 (#373): the three pane finders and `columnNames` are exports of
  `e2e/pair-setup.ts`, next to `agentBar` and `barColumn`, and all three
  region finders use `exact: true`. No other region in `src/renderer` is
  named `Agents` or `Issues` (the groups in the issues pane are Ready,
  Blocked and so on), and `exact` keeps `Issue` from matching `Issues`. No
  assertion changed. Ruled out: a finder for the `['Agents', 'Terminal',
  'Issues']` loop in `app.spec.ts`, which checks that the panes exist; and
  leaving `exact` off, as most of the old locators did, which would let
  `Issue` match two regions.

## Gotchas

- `process.argv` in an end-to-end launch is the Electron binary,
  Playwright's `--inspect=0 --remote-debugging-port=0`, `PROJECT_ROOT`,
  `--user-data-dir=...`, then `launchApp`'s `args`. The app reads the first
  argument after `PROJECT_ROOT` that does not start with `-` as a folder to
  open (`openRequestFrom`, [[hecaton-command]]), so an entry of `args` that
  is not a switch opens a folder. A fixed slice of `argv` would read
  `PROJECT_ROOT` as that folder.

## Known debt

- 2026-12-21 (#503): the doc comment of `stopAgent` in `e2e/pair-setup.ts`
  does not say that the agent must be selected first, though **Stop** shows
  only on the selected row (How it works). Every caller selects it already.
  Taste.
- 2026-12-21 (#503): stopping a team from its block, **Stop** and then the
  dialog "Stop the team on #N", is written out in `e2e/pairs.spec.ts` and
  `e2e/unblocked.spec.ts`. Two copies, fine; a third makes it a `tech-debt`
  issue.
- 2026-12-21 (#516): the stub of `shell.openExternal` that records each URL
  it gets in `globalThis.opened` is written out in `e2e/issue-view.spec.ts`
  and `e2e/terminal.spec.ts`. Two copies, fine; a third should become a
  helper in `e2e/`.
- 2026-12-17 (#373): three inline
  `getByRole('region', { name: 'Agent bar' })` remain, at
  `e2e/projects.spec.ts`, and twice in `e2e/keep-awake.spec.ts`, although
  `agentBar(page)` is exported. They were outside the issue's list.
- 2026-12-17 (#439): the `StyleWindow` in `e2e/keep-awake.spec.ts` still
  declares `color: string`, which only the removed `paintColour` read. Only
  `borderTopColor` is used now. One unused type field, no runtime effect.
- The copies of the fake agents' helpers in specs are on [[fake-agents]],
  and the debt of the fake `gh` helpers is on [[fake-gh-helpers]].
- The paths of the data folder still built in specs, such as
  `agents/<project-id>.json`, are on [[first-team]].
- The debt of the settings helpers is on [[end-to-end-settings-helpers]].
- The debt of `setup` and `addProject` is on [[end-to-end-setup]].
