---
title: End-to-end helpers
summary: The helpers the end-to-end specs share in `e2e/`, what each file holds, `addProject` and the worker and reviewer it leaves on, `switchRolesOn` and `switchRolesOff` for the roles a spec needs, `script` and `typedByRole` for a team the fake `claude` plays, and the copies in specs that should call them.
updated: 2026-12-16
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
  `switchRolesOn(page, ...roles)` and `switchRolesOff(page, ...roles)`,
  which switch each role named on or off in the selected project's settings
  and save (#323, #326), `newChat`, finders such as
  `agentBar`, `item`, `teamBlock`, `teamStrip` and `gate`, and the measuring
  helpers ([[measuring-the-window]]) (#314).
- `e2e/fix-setup.ts`: a pair whose pull request #12 is on GitHub as the fake
  `gh` shows it (#88). `github` makes the fake `gh`'s rules from the head,
  the checks, a conflict and the default branch's latest run, which the test
  sets, with `SHA1` and `SHA2` for heads, and `wikiConflict` makes a commit
  that conflicts with `main` in one wiki page alone (#218). For a team the
  fake `claude` plays:
  - `script(scenario, steps)`: writes the fake `claude`'s script,
    `claude-script.json`, from `Step`s. A step can play the taskmaster and
    make requests, an answer with its text on standard input among them
    (#213).
  - `typedByRole(scenario)`: every line typed into the team's sessions, in
    order, as `[role, line]`, the role being the last part of the session's
    name (#320).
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
- **A spec that needs a role on** calls `switchRolesOn` after `addProject`
  and before Start, with each role's title as the dialog shows it, all in
  one visit: `switchRolesOn(page, 'Taskmaster', 'Librarian')`. It opens
  Settings, checks each role's switch in the dialog's Roles group
  ([[project-settings]]), saves and waits for the dialog to close. Two
  specs keep their own, as each does more: `settings` in
  `e2e/round-limit.spec.ts` also sets the round limit, and `switchRole` in
  `e2e/agent-bar.spec.ts` also switches a role off. A test that asserts on
  the switch before it saves writes the steps inline; one that does not yet
  is under Known debt.
- **A spec that plays a team** writes the fake `claude`'s script with
  `script`, and checks the hand-offs ([[glossary]]) the app typed with
  `typedByRole`, such as
  `['worker', 'The reviewer posted a verdict on PR #12. Read it and continue.']`.
  How the fake reads the script is on [[end-to-end-tests]].
- **What you typed is left out at the call.** `typedByRole` takes no flag. A
  spec that checks only what the app typed filters the lines at the call:
  `appLines` in `e2e/round-limit.spec.ts` and in `e2e/taskmaster.spec.ts` are
  each `typedByRole(scenario).filter(([role]) => role !== 'planner')`, since the
  planner's lines are what you typed.
- **The rule of three** holds for these helpers as for the others
  ([[test-helpers]]): two copies in two specs are fine, and a third is filed
  as an issue labelled `tech-debt`, such as #320, which made six copies of
  the typed lines by role one `typedByRole`, #322, which made three
  recorders of the notifications one `recordNotifications`, and #323, which
  made six helpers that switch a role on one `switchRolesOn`.

## Decisions

- 2026-12-16 (#320): the lines typed into a team's sessions are paired with
  their role in one place, `typedByRole` in `e2e/fix-setup.ts`, next to
  `script`, which the specs that play a team already import. It keeps the
  `?? ''` that two of the copies had, so it returns `[string, string][]`.
  Ruled out: the six copies in `fixes`, `flow`, `round-limit` and
  `taskmaster`, which had to change together when a session's name or what
  `typed()` records changed; a flag to leave out the planner, which the
  call does with a filter; and folding in the lines paired with the full
  session name, or `sessions()` by role, which are not the same mapping.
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
- `typedByRole` takes the last part of the session's name as it is. It does
  not take off a `-q<n>` as the fake `claude` does, so a line typed into a
  question librarian, `...-librarian-q1`, would come back with the role
  `q1` ([[asking-a-librarian]]). The app types nothing into one today.
- `fix-setup.ts`'s `Step` takes the five roles of a team, not `chat`, and
  has no `chatName`, so a chat's step, which the fake `claude` reads, cannot
  be written with `script` yet: `e2e/chat-name.spec.ts` writes it inline
  (#339).

## Known debt

- 2026-12-16 (#338): five specs write `claude-script.json` themselves, each
  with its own `Step`, although `fix-setup.ts` exports `script`:
  `e2e/flow.spec.ts`, `e2e/taskmaster.spec.ts`, `e2e/requests.spec.ts`,
  `e2e/clarify.spec.ts`, and `e2e/chat-name.spec.ts` inline, for one chat
  step. `e2e/answer.spec.ts` is a sixth, which #331 settles. Filed as #339,
  labelled `tech-debt`.
- 2026-12-16 (#338): `typed()` is paired with the session's full name, not
  its role, in four places: `typedByApp` (below), and inline polls in
  `e2e/sign-off.spec.ts` and `e2e/review.spec.ts`. A plain pick of two
  fields, not the role mapping, so it was let go.
- 2026-12-16 (#338): `appLines` in `e2e/round-limit.spec.ts` and
  `e2e/taskmaster.spec.ts` are the same one line. Two copies, fine, and the
  issue asked for the filter at the call.
- 2026-12-16 (#338): `e2e/fixes.spec.ts` keeps
  `const lines = () => typedByRole(scenario)` in two tests, only a wrapper.
  It could pass `() => typedByRole(scenario)` to the poll, as
  `e2e/flow.spec.ts` does. Taste.
- 2026-12-16 (#332): `typedByApp`, the lines the app typed less your own,
  is written in both `e2e/questions.spec.ts` and `e2e/ask-librarian.spec.ts`.
  Two copies, fine for now. The spec's reader of `claude-requests.jsonl` is
  one of the four that #331 makes one.
- 2026-12-16 (#343): the second test of `e2e/planner.spec.ts` ("puts the
  Planner in the bar when it is on...") opens the settings, checks Planner,
  saves and waits, written inside the test: the same steps as
  `switchRolesOn(page, 'Planner')`. One line to change when someone is in
  that file. The inline steps in `e2e/librarian.spec.ts`,
  `e2e/roles-settings.spec.ts` and `e2e/agent-bar.spec.ts` differ, as they
  assert on the switch first or do not wait for the dialog to close, and
  are fine as they are.
- 2026-12-16 (#343): the two lines that open the project settings are
  written in twenty-one places of `e2e/`, seven of them as a helper named
  `openSettings`, and `autoMergeByDefault` three times, in
  `e2e/flow.spec.ts`, `e2e/automerge.spec.ts` and inline in
  `e2e/activity.spec.ts`. Filed as #344, labelled `tech-debt`; #348 added
  `switchRolesOff`'s copy there.
- 2026-12-16 (#343): `switchRolesOn` puts its loop and the `await` on one
  line. Taste.
- 2026-12-16 (#348): `switchRolesOn` and `switchRolesOff` in
  `e2e/pair-setup.ts` are two copies of the same steps, differing only in
  check or uncheck. A third copy makes them one helper. The opener they share
  is in #344.
- 2026-12-16 (#348): `addProject` now opens the settings once in every spec
  that adds a project without `fullSuite`: one more dialog round trip per
  spec.
