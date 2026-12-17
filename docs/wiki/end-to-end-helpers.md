---
title: End-to-end helpers
summary: The helpers the end-to-end specs share in `e2e/`, what each file holds, `addProject` and the worker and reviewer it leaves on, the one stub of the folder dialog that picks a folder, `firstTeam` for the first team's data and reports, and the copies in specs that should call them.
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
  `addProject(app, page, folder, { fullSuite })` (below), the helpers that
  open, change and save the project's settings, `openSettings`,
  `saveSettings`, `autoMergeByDefault`, `switchRolesOn` and `switchRolesOff`
  ([[end-to-end-settings-helpers]]), `newChat`, finders such as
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
  taskmaster, the planner and the librarian off with `switchRolesOff`
  ([[end-to-end-settings-helpers]]). A spec then switches on only the roles
  it tests. With `{ fullSuite: true }` it returns after the click, and the
  project keeps what a new project starts with, every built-in role on
  ([[project-settings]]): `roles-settings` and the first test of
  `taskmaster` check that default, and `agents`, `agents-scroll`, `blocked`,
  `issues`, `issue-view`, `projects` and `settings` keep every role on for
  the folders they make themselves (#352).
- **A spec adds a project through `addProject`, whatever its folder.**
  `addProject` fits any folder a spec adds through Add project, not only one
  made by `setup`, so no spec stubs the folder dialog to pick a folder
  itself (#352). The one other stub is `cancelFolderPicker` in
  `e2e/projects.spec.ts`, for a cancelled picker, which `addProject` does
  not do.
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
  `openSettings` and three copies of `autoMergeByDefault` one, #352,
  which made nineteen savers of the settings one `saveSettings` and seven
  stubs of the folder dialog calls of `addProject`, and #356, which made
  about twenty readers of the first team and reporters as its agents one
  `firstTeam`.

## Decisions

- 2026-12-16 (#326): when a new project got every built-in role on, the
  specs written for a worker and a reviewer kept that team through
  `addProject`, which switches the other three off, with `fullSuite` for a
  spec that wants the default ([[project-settings]], Gotchas). Its steps
  were first written inline in `addProject`, and became
  `switchRolesOff` next to `switchRolesOn` once #323 came in from `main`.
  Ruled out: changing each spec by itself; and a test variable that sets a
  new project's role switches, as on [[project-settings]].
- 2026-12-17 (#352): a spec that picks a folder through Add project calls
  `addProject` with `fullSuite`, which takes the steps its copy took (stub
  the dialog, click, return) and leaves every role on. Ruled out: the four
  local `addProject` and the three other stubs of the folder dialog, which
  had to change together with the dialog and Add project; `addProject`
  without `fullSuite`, which would switch the taskmaster, the planner and
  the librarian off in specs that did not ask; and a cancel option on
  `addProject` for `projects.spec.ts`, a mode for one caller.

## Gotchas

- Clicking Add project returns before the project exists. A spec that acts
  on the new project first waits for its tab to be the selected one, as
  `addProject` does: a tab's `title` is its project's base folder as the app
  keeps it, the real path, so `/private/var/...` for a temporary folder on
  macOS, and `addProject` compares it with `realpathSync(folder)`. Without
  the wait, a second project's Settings click can land on the first project.
  With `fullSuite` `addProject` does not wait, so the spec waits for the tab
  itself, as `e2e/roles-settings.spec.ts` does.

## Known debt

- The copies of the fake agents' helpers in specs are on [[fake-agents]].
- The paths of the data folder still built in specs (#413) are on
  [[first-team]].
- The debt of the settings helpers is on [[end-to-end-settings-helpers]].
- 2026-12-17 (#416): two stubs of `dialog.showOpenDialog` are left in
  `e2e/`: `addProject` in `e2e/pair-setup.ts` picks a folder, and
  `cancelFolderPicker` in `e2e/projects.spec.ts` cancels. Two copies are
  fine; a third makes them one.
- 2026-12-16 (#348): `addProject` now opens the settings once in every spec
  that adds a project without `fullSuite`: one more dialog round trip per
  spec.
- 2026-12-16 (#350): `e2e/flow.spec.ts` declares its own `SHA1` and `SHA2`,
  with the values `e2e/fix-setup.ts` exports, and
  `src/main/pairs/team.test.ts` declares `SHA1` in eight `describe` blocks
  and `SHA2` in five of them. They are
  arbitrary fake heads that need not change together, as `flow.spec.ts`
  builds its own `gh` rules, not copied logic, so they were let go.
