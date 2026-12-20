---
title: End-to-end helpers
summary: The helpers the end-to-end specs share in `e2e/`, what each file holds, `setup` and the one `cleanup()` it returns, `addProject` and the worker and reviewer it leaves on, the one stub of the folder dialog that picks a folder, `firstTeam` for the first team's data, the paths of its log, pairs file and folder, and reports, `pullRequest`, `shownRules`, `mergeableRules` and `merges` for pull request #12 on the fake `gh`, `ghIssue` and `ghLabels` for an issue it lists, `agentsPane`, `issuesPane`, `issueView` and `columnNames` for the window's panes and the agent bar's columns, where the terminal helpers are, `colours.ts` with its one colour probe and the View > Appearance helpers, and the copies in specs that should call them.
updated: 2026-12-20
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
  pair tests, which returns `{ base, work, origin, scenario, cleanup }`. The
  repo names GitHub as its origin but fetches from a local bare repository,
  so the app runs real git with no network. `cleanup()` removes `base` and
  then `scenario` (#371). The file also
  holds most of the helpers that only the specs share:
  `addProject(app, page, folder, { fullSuite })` (below), the helpers that
  open, change and save the project's settings, `openSettings`,
  `saveSettings`, `autoMergeByDefault`, `switchRolesOn` and `switchRolesOff`
  ([[end-to-end-settings-helpers]]), `newChat`, the finders of the window's
  panes and of the agent bar, `agentsPane`, `issuesPane`, `issueView`,
  `agentBar`, `barColumn` and `columnNames` (#373), other finders such as
  `item`, `teamBlock`, `teamStrip` and `gate`, the measuring
  helpers ([[measuring-the-window]]) (#314), and the terminal helpers
  `shownTerminal`, `terminalText`, `typeLine`, `writeToTerminal` and
  `openFakeTerminal` ([[end-to-end-terminal-helpers]]) (#363).
- `e2e/fix-setup.ts`: a pair whose pull request #12 is on GitHub as the fake
  `gh` shows it (#88). `pullRequest(branch, head)` is that pull request's
  object: open and mergeable on `head`, with every field of `PR_FIELDS` in
  `src/main/forge/gh.ts`. `mergeableRules(branch, head,
  checks)` is the fake `gh`'s rules for a merge of it: `shownRules` of it,
  `pr checks 12` with these checks, a green latest run on main and a
  `pr merge 12` that goes through. `shownRules(shown)` takes a pull request
  object and gives the two rules by which the fake `gh` shows it, as the app
  asks (`src/main/forge/gh.ts`): `pr list -R fredsoe-io/app --head <its
  branch>` answering a list of it, and `pr view <its number> -R
  fredsoe-io/app` answering it (#418). `merges(scenario)` reads every
  `gh pr merge` the fake received, in order (#358). `ghIssue(number, title,
  fields)` is an issue as `gh issue list --json` prints it, of type `GhIssue`,
  which lists the fields `issuesSchema` in `src/main/forge/gh.ts` reads, and
  `ghLabels(names)` is labels as it prints them (#370). `github` makes the fake
  `gh`'s rules for issue #3 and pull request #12 from the head, the checks,
  a conflict and the default branch's latest run, which the test sets, with
  `SHA1` and `SHA2` for heads, and `wikiConflict` makes a commit
  that conflicts with `main` in one wiki page alone (#218). For a team, or a
  chat, the fake `claude` plays, it holds `Step`, `script`, which writes the
  script,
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
- **A spec that plays a team or a chat** writes the fake `claude`'s script
  with `script`. A spec that plays a team reads back what happened with
  `requests` and `typedByRole` ([[fake-agents]]). A chat runs no request,
  and `typedByRole` would give its `...-chat-<n>` the role `<n>`, so
  `e2e/chat-name.spec.ts` reads the chat's name from the window and the
  app's data.
- **A spec that acts as an agent of a team, or reads the app's data**, such
  as the project's id, the team's record or the path of its log, does it with
  `firstTeam` and declares no `REPORT` of its own ([[first-team]]).
- **A spec that takes a team to an open, green, mergeable pull request**
  gives the fake `gh` `mergeableRules(record().branch, HEAD, checks)` with
  `setRules`, and after them the rules it had, read with
  `scenario.rules('gh')` ([[test-helpers]]). The first rule that matches
  wins ([[testing]]), so a rule a spec puts before `mergeableRules`
  answers first, as `activity`'s two rules for its second repo do, and
  the rules it had answer only what `mergeableRules` does not. `gates`
  reads the rules once, before it sets its pending and then its passed
  checks. A spec that only shows the pull request, or needs rules of its
  own around it, spreads `shownRules(pullRequest(branch, head))` and writes
  only its other rules (#418): `flow`, whose list is like `github`'s,
  `cleanup`, whose `run list` rule changes mid-test and which shows a
  second pull request, #13, with a second `shownRules` of a spread of
  `pullRequest`, and `more-skills`, `recover`, `review` and `sign-off`. No
  spec writes a `pr list --head` or a `pr view` rule by hand. The `pr list`
  rules that remain answer `[]`, as a catch-all, and show no pull request.
  A spec reads the merges the app made with `merges(scenario)`.
- **A spec that lists an issue in the fake `gh`** builds it with
  `ghIssue(number, title, fields)`, and its labels with `ghLabels(names)`.
  The defaults are issue `number` of `fredsoe-io/app`: body `''`, no labels,
  its `url` and `updatedAt` `2026-12-11T1${number}:00:00Z`. `fields` is a
  `Partial<GhIssue>` spread last, so a spec sets only what it picks, such as
  `body`, `labels` or, for an issue of another repo, that repo's `url`. No
  spec writes the object out. `GhIssue`'s `author` is optional (#430): left
  out, as in most specs, the issue has no author, so auto queue never takes
  it. `auto-queue.spec.ts` passes `author: { login }`, with a fake `gh`
  rule for each login's permission ([[forge]]). `rules()` in `issue-view.spec.ts` stays its
  own, typed with `GhIssue`.
- **A spec that needs a colour calls `computedColour`, and one that uses
  View > Appearance calls the helpers of `colours.ts` (#374).** It writes no
  probe of its own, and no `CHOICES` list, `choose` or `menuState`. An
  emblem colour such as `--emblem-cream` is
  `computedColour(page, '--emblem-cream')`: the whole variable name is the
  argument, so no wrapper per prefix.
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
  stubs of the folder dialog calls of `addProject`, #356, which made
  about twenty readers of the first team and reporters as its agents one
  `firstTeam`, and #358, which made thirteen pull request objects one
  `pullRequest`, six lists of the rules for a merge one `mergeableRules`,
  eleven reads of `gh.json` one `scenario.rules('gh')` and nine readers of
  the merges one `merges`, and #363, which made fourteen local functions and
  about twenty inline copies that find, type into, write to and open a
  terminal five helpers ([[end-to-end-terminal-helpers]]), and #370, which made seven
  `issue()` builders and four inline lists of issues one `ghIssue`, and
  three mappings of label names one `ghLabels`, and #373, which made
  fourteen local finders of the three panes and about thirty inline ones
  four exports of `e2e/pair-setup.ts`, and #374, which made three
  copies of the colour probe one `computedColour`, and three copies of the
  Appearance choices and two of `menuState` one each in `colours.ts`, and
  #418, which made eight `pr list --head` rules and five `pr view 12` rules
  one `shownRules`.

## Decisions

- 2026-12-19 (#418): the fake `gh` shows a pull request through one
  `shownRules(shown)` in `e2e/fix-setup.ts`, next to `pullRequest`, so a
  change in how the app finds or reads a pull request is one change. It
  takes no flag: `review`, `sign-off` and `more-skills` needed only the list
  rule and now get both, and `cleanup` gets an unused `pr list --head other`
  rule for #13. Both are harmless, and a variant would need a flag. The
  `--head` rule always ends with the branch, as four of the eight copies
  did, so it matches only the pair's own branch. In `github` the `pr view`
  rule moved before the catch-all `pr list`; the two never match one call.
  Ruled out: a flag for a list-only rule; and touching the catch-all
  `pr list` rules answering `[]`, which show no pull request.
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
- 2026-12-17 (#352): a spec that picks a folder through Add project calls
  `addProject` with `fullSuite`, which takes the steps its copy took (stub
  the dialog, click, return) and leaves every role on. Ruled out: the four
  local `addProject` and the three other stubs of the folder dialog, which
  had to change together with the dialog and Add project; `addProject`
  without `fullSuite`, which would switch the taskmaster, the planner and
  the librarian off in specs that did not ask; and a cancel option on
  `addProject` for `projects.spec.ts`, a mode for one caller.
- 2026-12-17 (#358): pull request #12 on the fake `gh` is one
  `pullRequest(branch, head)`, and the rules for a merge of it one
  `mergeableRules(branch, head, checks)`, so a field the app adds to
  `PR_FIELDS`, or a new call on the merge path, is one change. Neither
  takes a flag: `github` spreads `pullRequest` and sets `mergeable` for its
  conflicting case, and a second pull request is a spread with its own
  `number` and `url`. `mergeableRules` works out the exit code of
  `pr checks` from the buckets, as `github` does ([[testing]]), which kept
  `gates`' exit code 8 for its pending check. Ruled out: a flag for the
  exit code, or `gates` patching the rule afterwards; keeping `automerge`'s
  `githubRules` as a wrapper, so every spec reads the same way; and
  `github`'s own list calling `mergeableRules`, since it differs in its
  issues, its catch-all `pr list` and its check's name.
- 2026-12-17 (#370): an issue the fake `gh` lists is one
  `ghIssue(number, title, fields)`, so a field `issuesSchema` gains is one
  change, not eleven. It lives in `e2e/fix-setup.ts` with `pullRequest`, as
  the builders of what the fake `gh` prints do, not in `test/helpers/`: it
  is e2e-only. `pair-setup.ts` imports it from there, and `fix-setup.ts`
  does not import `pair-setup.ts` back. It takes no `repo` argument: a spec
  that lists an issue of another repo passes that repo's `url`, as callers
  of `rowPair` pass what they pick. A spec that used another `updatedAt`
  takes the default, since the app only passes it on and never sorts by it
  or shows it. Ruled out: a `repo` argument for the few specs that need
  another repo; and a copy in `test/helpers/issues.ts`, which holds the unit
  tests' `rowPair`.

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

- Clicking Add project returns before the project exists. A spec that acts
  on the new project first waits for its tab to be the selected one, as
  `addProject` does: a tab's `title` is its project's base folder as the app
  keeps it, the real path, so `/private/var/...` for a temporary folder on
  macOS, and `addProject` compares it with `realpathSync(folder)`. Without
  the wait, a second project's Settings click can land on the first project.
  With `fullSuite` `addProject` does not wait, so the spec waits for the tab
  itself, as `e2e/roles-settings.spec.ts` does.
- A rule for `gh pr checks` gives the exit code gh would give for its
  checks ([[testing]]). `mergeableRules` and `github` work it out from the
  buckets; a rule written by hand sets it itself.

## Known debt

- 2026-12-17 (#373): three inline
  `getByRole('region', { name: 'Agent bar' })` remain, at
  `e2e/projects.spec.ts`, and twice in `e2e/keep-awake.spec.ts`, although
  `agentBar(page)` is exported. They were outside the issue's list.
- 2026-12-17 (#439): the `StyleWindow` in `e2e/keep-awake.spec.ts` still
  declares `color: string`, which only the removed `paintColour` read. Only
  `borderTopColor` is used now. One unused type field, no runtime effect.
- 2026-12-17 (#371): `setup()` in `e2e/flow.spec.ts` is its own function and
  still has its 5 callers remove `base` and `scenario` on two lines each. A
  `cleanup()` would work there too, but it is one file.
- 2026-12-17 (#370): the default `updatedAt` of `ghIssue`,
  `2026-12-11T1${number}:00:00Z`, is not a valid time for an issue number of
  10 or more: `e2e/issues.spec.ts` lists #12 and #13 and gets
  `2026-12-11T112:00:00Z`. Harmless while nothing parses `updatedAt`; if
  anything sorts by it, change the default, for example to
  `2026-12-11T10:${number}:00Z` or a fixed time.
- 2026-12-17 (#370): `e2e/clarify.spec.ts` and `e2e/flow.spec.ts` import
  from `./fix-setup` in two lines, where `ghIssue` could join the existing
  import. #418 grew the import of `flow.spec.ts` and left the second line.
- The copies of the fake agents' helpers in specs are on [[fake-agents]].
- The paths of the data folder still built in specs, such as
  `agents/<project-id>.json`, are on [[first-team]].
- The debt of the settings helpers is on [[end-to-end-settings-helpers]].
- 2026-12-19 (#418): `fredsoe-io/app` is written out in `shownRules`,
  `mergeableRules` and `github`, all in `e2e/fix-setup.ts` and all meaning
  the fake repo. It was let go.
- 2026-12-17 (#417): the green check
  `{ name: 'Checks', bucket: 'pass', state: 'SUCCESS' }` is written six
  times as an argument of `mergeableRules` (`activity`, `automerge` twice,
  `gate-switches`, `merge`, `worker-only`), and the pending one twice. It
  is data passed to one helper, not logic, so it was let go.
- 2026-12-17 (#417): in the second test of `gate-switches` and in
  `worker-only`, the second `setRules` spreads `scenario.rules('gh')`,
  which by then holds the first `mergeableRules` list, so old rules pile up
  behind the new ones. The first match wins, so they never answer.
- 2026-12-17 (#417): seven specs still declare their own
  `const HEAD = 'abc1234567890abcdef1234567890abcdef12345'`.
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
