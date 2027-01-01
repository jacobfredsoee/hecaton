---
title: End-to-end setup
summary: How an end-to-end spec makes a project with `setup` and removes it with the one `cleanup()` it returns, adds a folder to the app with `addProject`, which leaves the worker and the reviewer on, or every role with `fullSuite`, and answers the system file picker through `answerFilePicker`, the one stub of it.
updated: 2027-01-01
---

## What it does

Most end-to-end specs start the same way: a project with a repo and a few
issues on the fake `gh`, added to the app through Add project, with the team
the spec tests. `setup` makes the project and `addProject` adds it, so a
change to Add project or to a new project's roles is one change. Every spec
that clicks a button which opens the system file picker first makes it
answer through `answerFilePicker`, so a change to how a spec answers it is
one change too. The other helpers of `e2e/` are on [[end-to-end-helpers]].

## Where the code is

- `e2e/pair-setup.ts`:
  - `setup(titles)`: a project for pair tests with one repo and four
    issues, #3 to #6, whose titles `titles` can change by number. It returns
    `{ base, work, origin, scenario, cleanup }`. The repo names
    `https://github.com/fredsoe-io/app.git` as its origin but fetches from
    a local bare repository, through `useGitHubOrigin` ([[test-repos]]), so
    the app runs real git with no network. `cleanup()` removes `base` and then
    `scenario` (#371).
  - `answerFilePicker(app, filePaths)`: makes the system file picker of the
    app under test answer with `filePaths`, or as cancelled for `null`.
  - `addProject(app, page, folder, { fullSuite })`: adds a folder through
    Add project, and switches every built-in role but the worker and the
    reviewer off, unless `fullSuite` (below).

## How it works

- **A spec that uses `setup` removes what it made with one `cleanup()`
  (#371).** It calls it in a `finally` right after the `try` that holds the
  test, and destructures `cleanup` from `setup()`. It leaves `base` out of
  the destructuring unless it reads `base.path`, as `activity` does to make a
  second repo inside it. Anything else `setup` makes goes into `cleanup`, so
  no spec can forget one of the folders and trip the teardown check of
  [[test-folders]]. A cleanup of the spec's own, such as `data.cleanup()` in
  `label-filter`, stays a line of its own in the same `finally`. A spec that
  makes its own `tempFolder` and scenario without `setup` removes each by
  hand.
- **A spec's project has the worker and the reviewer on (#326).** Most
  specs were written for that team, a new project's before #326. So
  `addProject` makes the system file picker answer with the folder through
  `answerFilePicker`, clicks Add project, waits until the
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
  made by `setup`, so no spec answers the picker for Add project itself
  (#352).
- **A spec answers the system file picker through `answerFilePicker`
  (#608).** It replaces Electron's `dialog.showOpenDialog` in the app under
  test, through `app.evaluate`, with a function that answers at once:
  `canceled: false` with the paths it was given, or `canceled: true` with no
  paths for `null`. It is the one place in `e2e/` that replaces it:
  `addProject` calls it with `[folder]`, the cancelled picker of
  `e2e/projects.spec.ts` with `null`, and `loadRoles` in
  `e2e/role-packs.spec.ts` with the role files to load for Load role…
  ([[role-packs]]). The answer has only `canceled` and `filePaths`, the two
  fields that `pickFolder` and `pickRoleFiles` in `src/main/index.ts` read.
  It ignores the options and the window it is called with, and answers the
  same way until the next call replaces it, so a spec calls it before each
  click that opens the picker.

## Decisions

- 2026-12-17 (#371): `setup()` returns one `cleanup()` that removes the
  base folder and then the scenario, so the 60 calls in 35 specs write one
  line in their `finally`, not two, and a new thing `setup` makes is one
  change. `base` stays in the return, since a few specs read `base.path`.
  Ruled out: dropping `base` from the return, which those specs need; and
  changing `flow.spec.ts`'s own `setup()`, a different function with its own
  return, and the specs that make their own `tempFolder` and scenario
  without `setup`, which make different things for different tests.
- 2026-12-16 (#326): when a new project got every built-in role on, the
  specs written for a worker and a reviewer kept that team through
  `addProject`, which switches the other three off, with `fullSuite` for a
  spec that wants the default ([[project-settings]], Gotchas). Its steps
  were first written inline in `addProject`, and became
  `switchRolesOff` next to `switchRolesOn` once #323 came in from `main`.
  Ruled out: changing each spec by itself; and a test variable that sets a
  new project's role switches, as on [[project-settings]].
- 2027-01-01 (#608): one helper, `answerFilePicker(app, filePaths | null)`
  in `e2e/pair-setup.ts` next to `addProject`, its main caller, answers the
  system file picker for every spec: #600 added a third copy of the same
  six lines, in `loadRoles`, and the three had to change together with
  Electron's `showOpenDialog`. `null` means cancelled, so the cancel case
  needs no flag of its own. `cancelFolderPicker` of `e2e/projects.spec.ts`
  went, its one caller calling the helper with `null`. Ruled out: a cancel
  option on `addProject`, a mode for one caller (#352); keeping
  `cancelFolderPicker` as a one-line wrapper; and a file of its own for the
  helper.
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
- A project's id is its base folder's name, made a slug (`uniqueId` in
  `src/main/projects/store.ts`), and every session name has it
  ([[session-names]]). So a spec that adds `setup()`'s `work` gets the
  project `work` and sessions such as `hecaton-work-3-worker`, while one
  that adds `base.path`, as `e2e/talk.spec.ts` does, gets
  `hecaton-pair-<random>` and sessions such as
  `hecaton-hecaton-pair-<random>-3-talk`. A spec that checks a session's
  name must use the id of the folder it added (#305).

## Known debt

- 2026-12-16 (#348): `addProject` now opens the settings once in every spec
  that adds a project without `fullSuite`: one more dialog round trip per
  spec.
- 2026-12-17 (#371): `setup()` in `e2e/flow.spec.ts` is its own function and
  still has its 5 callers remove `base` and `scenario` on two lines each. A
  `cleanup()` would work there too, but it is one file.
