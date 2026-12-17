---
title: End-to-end helpers
summary: The helpers the end-to-end specs share in `e2e/`, what each file holds, `addProject` and the worker and reviewer it leaves on, `openSettings` and `autoMergeByDefault` for the project's settings, `switchRolesOn` and `switchRolesOff` for the roles a spec needs, `firstTeam` for the first team's data and reports, and the copies in specs that should call them.
updated: 2026-12-17
---

## What it does

The [[end-to-end-tests]] share small helpers in `e2e/`, next to the specs. A
spec imports a helper from there instead of writing its own copy, so a change
to the app or to the fakes is made in one place. The fakes and the git
helpers, which the unit tests use too, are in `test/helpers/`
([[test-helpers]]).

## Where the code is

- `e2e/launch.ts`: `launchApp`, which every test starts the app through
  ([[end-to-end-tests]]), and `PROJECT_ROOT`. Next to them,
  `recordNotifications`, which keeps the system notifications and the Dock
  badge off your screen: see [[recording-notifications]].
- `e2e/pair-setup.ts`: `setup`, a project with one repo and four issues for
  pair tests. The repo names GitHub as its origin but fetches from a local
  bare repository, so the app runs real git with no network. The file also
  holds most of the helpers that only the specs share:
  `addProject(app, page, folder, { fullSuite })` (below),
  `openSettings(page)`, which opens the selected project's settings and
  returns the Project settings dialog, `autoMergeByDefault(page)`, which
  checks "Auto-merge by default" there and saves (#344),
  `switchRolesOn(page, ...roles)` and `switchRolesOff(page, ...roles)`,
  which switch each role named on or off in the selected project's settings
  and save (#323, #326), `newChat`, finders such as
  `agentBar`, `item`, `teamBlock`, `teamStrip` and `gate`, and the measuring
  helpers ([[measuring-the-window]]) (#314).
- `e2e/fix-setup.ts`: a pair whose pull request #12 is on GitHub as the fake
  `gh` shows it (#88). `github` makes the fake `gh`'s rules from the head,
  the checks, a conflict and the default branch's latest run, which the test
  sets, with `SHA1` and `SHA2` for heads, and `wikiConflict` makes a commit
  that conflicts with `main` in one wiki page alone (#218). For a team, or a
  chat, the fake `claude` plays, it holds `Step`, `script`, which writes the
  script,
  `requests`, which reads what each request printed, and `typedByRole`,
  which reads what the app typed into each role: they are on
  [[fake-agents]]. And `REPORT`, the built report command, and `firstTeam`,
  which reads the selected project's id and its first team's record and
  reports as one of its agents: they are on [[first-team]] (#356).
- `e2e/colours.ts`: the window's colours as tests read them (`variable`,
  `computedColour`), and View > Appearance as tests choose it
  (`chooseInMenu`).

## How it works

- **A spec's project has the worker and the reviewer on (#326).** Most
  specs were written for that team, a new project's before #326. So
  `addProject` stubs the folder dialog, clicks Add project, waits until the
  selected project tab is the new project (Gotchas), and switches the
  taskmaster, the planner and the librarian off with `switchRolesOff`. A spec
  then switches on only the roles it tests. With `{ fullSuite: true }` it
  returns after the click, and the project keeps what a new project starts
  with, every built-in role on ([[project-settings]]): so do
  `e2e/roles-settings.spec.ts` and the first test of
  `e2e/taskmaster.spec.ts`, which check that default.
- **A spec opens the project's settings with `openSettings` (#344).** It
  clicks the Settings button and returns the Project settings dialog, and
  does nothing more: each spec does its own steps in the dialog, such as
  Save and the wait for the dialog to close. No spec clicks Settings and
  looks up the dialog itself, so a change to the button or to the dialog's
  name is made in `openSettings` alone. The helpers below open the settings
  through it, and so do the specs' own, such as `settings` in
  `e2e/round-limit.spec.ts` and `switchRole` in `e2e/agent-bar.spec.ts`.
- **A spec whose pair merges by itself** calls `autoMergeByDefault` after
  `addProject` and before Start ([[merging]]), as `flow`, `automerge` and
  `activity` do. It opens the settings, checks "Auto-merge by default",
  saves and waits for the dialog to close. A visit that also changes
  another setting checks the box in its own steps after `openSettings`:
  `e2e/gate-switches.spec.ts`, which switches the Approved gate off in the
  same visit, and `e2e/settings.spec.ts`.
- **A spec that needs a role on** calls `switchRolesOn` after `addProject`
  and before Start, with each role's title as the dialog shows it, all in
  one visit: `switchRolesOn(page, 'Taskmaster', 'Librarian')`. It opens
  the settings, checks each role's switch in the dialog's Roles group
  ([[project-settings]]), saves and waits for the dialog to close. Two
  specs keep their own, as each does more: `settings` in
  `e2e/round-limit.spec.ts` also sets the round limit, and `switchRole` in
  `e2e/agent-bar.spec.ts` also switches a role off. A test that asserts on
  the switch before it saves writes the steps inline; one that does not yet
  is under Known debt.
- **A spec that plays a team or a chat** writes the fake `claude`'s script
  with `script`. A spec that plays a team reads back what happened with
  `requests` and `typedByRole` ([[fake-agents]]). A chat runs no request,
  and `typedByRole` would give its `...-chat-<n>` the role `<n>`, so
  `e2e/chat-name.spec.ts` reads the chat's name from the window and the
  app's data.
- **A spec that acts as an agent of a team, or reads the app's data**, such
  as the project's id or the team's record, does it with `firstTeam` and
  declares no `REPORT` of its own ([[first-team]]).
- **The rule of three** holds for these helpers as for the others
  ([[test-helpers]]): two copies in two specs are fine, and a third is filed
  as an issue labelled `tech-debt`, such as #320, which made six copies of
  the typed lines by role one `typedByRole`, #322, which made three
  recorders of the notifications one `recordNotifications`, #323, which
  made six helpers that switch a role on one `switchRolesOn`, #331,
  which made four readers of the requests the fake agents ran one
  `requests`, #339, which made six writers of the fake `claude`'s script
  one `script`, #344, which made twenty-one openers of the settings one
  `openSettings` and three copies of `autoMergeByDefault` one, and #356,
  which made about twenty readers of the first team and reporters as its
  agents one `firstTeam`.

## Decisions

- 2026-12-16 (#323): a role is switched on in one place, `switchRolesOn` in
  `e2e/pair-setup.ts`, in place of its `switchLibrarianOn`, and takes the
  roles a spec needs, so one visit to the dialog switches them all. It looks
  for each switch in the Roles group, by its exact title: the dialog's
  Merge gates part has switches too, and a role's switch is labelled by its
  title alone. Ruled out: the six helpers, `switchLibrarianOn` in
  `pair-setup.ts` and its copy in `sign-off`, `switchPlannerOn` in
  `clarify`, `settings(page, planner)` in `taskmaster`, `switchTaskmasterOn`
  in `questions` and `switchRolesOn(page)` in `ask-librarian`, which had to
  change together with the dialog, three of them searching the whole dialog;
  a flag for an optional role, `...(planner ? ['Planner'] : [])`, as every
  call knows its roles; and folding in `round-limit`'s `settings` and
  `agent-bar`'s `switchRole`, which would need a helper with modes.
- 2026-12-16 (#326): when a new project got every built-in role on, the
  specs written for a worker and a reviewer kept that team through
  `addProject`, which switches the other three off, with `fullSuite` for a
  spec that wants the default ([[project-settings]], Gotchas). Its steps
  were first written inline in `addProject`, and became
  `switchRolesOff` next to `switchRolesOn` once #323 came in from `main`.
  Ruled out: changing each spec by itself; and a test variable that sets a
  new project's role switches, as on [[project-settings]].
- 2026-12-16 (#344): the project's settings are opened in one place,
  `openSettings` in `e2e/pair-setup.ts`, which only opens the dialog and
  takes no flag, so each place keeps what it does in the dialog.
  `autoMergeByDefault` is built on it, for a visit that does nothing else.
  `switchRolesOn` and `switchRolesOff` stay two helpers, each calling
  `openSettings`. Ruled out: the seven local `openSettings` and the
  fourteen other openers, which had to change together with the Settings
  button and the dialog's name; one role helper with a check-or-uncheck
  mode, as in #323, since two copies are fine by the rule of three; and
  `autoMergeByDefault` in `gate-switches` and `settings`, which change other
  settings in the same visit.

## Gotchas

- Clicking Add project returns before the project exists. A spec that acts
  on the new project first waits for its tab to be the selected one, as
  `addProject` does: a tab's `title` is its project's base folder as the app
  keeps it, the real path, so `/private/var/...` for a temporary folder on
  macOS, and `addProject` compares it with `realpathSync(folder)`. Without
  the wait, a second project's Settings click can land on the first project.
  With `fullSuite` `addProject` does not wait, so the spec waits for the tab
  itself, as `e2e/roles-settings.spec.ts` does.
- `switchRolesOn` and `switchRolesOff` find a role by its title with
  `exact: true`, which is a whole, case-sensitive match: `'Librarian'`, not
  `'librarian'`, the role's name. A role of yours is named by the title in
  its role file, as `e2e/agent-bar.spec.ts` names `'triage desk'`.
- `autoMergeByDefault` can check "Auto-merge by default" only while the
  dialog offers it. With the Approved gate on and no role whose approval
  counts, such as the worker alone, the box is disabled
  ([[project-settings]]) and `check()` waits until the test times out.
  `addProject` leaves the reviewer on, so a spec that calls it next is fine.

## Known debt

- The copies of the fake agents' helpers in specs are on [[fake-agents]],
  and the paths of the data folder still built in specs (#413) on
  [[first-team]].
- 2026-12-16 (#343): the second test of `e2e/planner.spec.ts` ("puts the
  Planner in the bar when it is on...") calls `openSettings`, then checks
  Planner, saves and waits, written inside the test: the same steps as
  `switchRolesOn(page, 'Planner')`. One line to change when someone is in
  that file: #344 kept each place's own steps in the dialog.
  The inline steps in `e2e/librarian.spec.ts`,
  `e2e/roles-settings.spec.ts` and `e2e/agent-bar.spec.ts` differ, as they
  assert on the switch first or do not wait for the dialog to close, and
  are fine as they are.
- 2026-12-16 (#343): `switchRolesOn` puts its loop and the `await` on one
  line. Taste.
- 2026-12-16 (#348): `switchRolesOn` and `switchRolesOff` in
  `e2e/pair-setup.ts` are two copies of the same steps, differing only in
  check or uncheck. A third copy makes them one helper. They share
  `openSettings` (#344), and the `saveSettings` of #352 would shorten both.
- 2026-12-16 (#351): nineteen places in `e2e/` click Save in the Project
  settings dialog and wait for it to close, three of them the last steps of
  `switchRolesOn`, `switchRolesOff` and `autoMergeByDefault`. And four specs,
  `agents`, `agents-scroll`, `issue-view` and `settings`, keep a local
  `addProject` with the same steps as
  `addProject(app, page, folder, { fullSuite: true })`. Filed as #352,
  labelled `tech-debt`.
- 2026-12-16 (#351): `e2e/model-list.spec.ts` opens the settings a second
  time with `await openSettings(page)`, drops the dialog it returns and
  goes on with `dialog` from the first visit. It works, since a Locator is
  a query that runs when it is used, but reads as if the dialog were not
  looked up again. Taste.
- 2026-12-16 (#348): `addProject` now opens the settings once in every spec
  that adds a project without `fullSuite`: one more dialog round trip per
  spec.
- 2026-12-16 (#350): `e2e/flow.spec.ts` declares its own `SHA1` and `SHA2`,
  with the values `e2e/fix-setup.ts` exports, and
  `src/main/pairs/team.test.ts` declares `SHA1` in eight `describe` blocks
  and `SHA2` in five of them. They are
  arbitrary fake heads that need not change together, as `flow.spec.ts`
  builds its own `gh` rules, not copied logic, so they were let go.
