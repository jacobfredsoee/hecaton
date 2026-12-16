---
title: End-to-end helpers
summary: The helpers the end-to-end specs share in `e2e/`, what each file holds, `switchRolesOn` for the roles a spec needs on, `script` and `typedByRole` for a team the fake `claude` plays, `recordNotifications` for the system notifications and the Dock badge, and the copies in specs that should call them.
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
  `recordNotifications(app)` replaces the system notifications and the Dock
  badge inside the app with a recorder, so none reaches your screen, and
  returns a function that reads what it has recorded so far, a `Recorded`:
  each notification's `title` and `body`, and each badge count, in order. It
  keeps the notifications shown in the app as `globalThis.shown`, so a test
  can click one (#322).
- `e2e/pair-setup.ts`: `setup`, a project with one repo and four issues for
  pair tests. The repo names GitHub as its origin but fetches from a local
  bare repository, so the app runs real git with no network. The file also
  holds most of the helpers that only the specs share: `addProject`,
  `switchRolesOn(page, ...roles)`, which switches each role named on in the
  selected project's settings and saves (#323), `newChat`, finders such as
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
- **Four specs call `recordNotifications`**, each right after `launchApp`,
  before anything can notify, and use it in one of three ways, each at the
  call. Other specs make something need you without it, and show real
  notifications (Gotchas, Known debt).
  - Reading what is recorded: `e2e/needs.spec.ts` and
    `e2e/questions.spec.ts` check the notifications and the badge counts.
    `e2e/flow.spec.ts` maps them to their bodies at the call, as its
    assertion compares bodies.
  - Ignoring what is recorded: `e2e/activity.spec.ts` calls it only to
    keep the notifications and the Dock badge off your screen.
  - Clicking a notification the app showed:
    `globalThis.shown[0]?.emit('click')` inside `app.evaluate`, as in
    `e2e/needs.spec.ts` and `e2e/questions.spec.ts`. The app then opens that
    agent's terminal.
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
- 2026-12-16 (#322): the system notifications and the Dock badge are
  recorded in one place, `recordNotifications` in `e2e/launch.ts`, next to
  `launchApp`, which every spec already imports. It is the recorder
  `e2e/needs.spec.ts` had, the widest of the copies: titles, bodies, badge
  counts and the shown notifications for a click. It has one shape: a spec
  that needs only the bodies maps them at the call, and one that needs
  nothing ignores the result, as with `typedByRole`. Ruled out: the copies in
  `needs`, `questions` and `flow`, and the no-op `show` of `activity`, which
  had to change together with how the app shows a notification; a "bodies
  only" or "record nothing" option; and a `clickNotification` helper while
  the click is written in two specs.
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

## Gotchas

- `switchRolesOn` finds a role by its title with `exact: true`, which is a
  whole, case-sensitive match: `'Librarian'`, not `'librarian'`, the role's
  name. A role of yours is named by the title in its role file, as
  `e2e/agent-bar.spec.ts` names `'triage desk'`.
- `recordNotifications` replaces exactly what the app calls to notify you,
  `electronNotifier` in `src/main/platform/notifier.ts`: the
  `Notification.isSupported()` guard, which it makes return true, the
  notification's `show()`, and `app.setBadgeCount`. When the notifier calls
  something else, the recorder has to change with it, or the notifications
  are no longer recorded and reach your screen.
- A spec that does not call `recordNotifications` shows real system
  notifications, and sets the real Dock badge, whenever something needs you,
  although its window is never shown ([[end-to-end-tests]]). The app uses
  `electronNotifier` when a test launched it too (`src/main/index.ts`), and
  nothing in `launchApp` replaces it. Most specs in which something needs
  you do not call the recorder yet (Known debt). `e2e/activity.spec.ts` used
  to replace only `show`, so it set the real Dock badge (#322).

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
  written in twenty places of `e2e/`, seven of them as a helper named
  `openSettings`, and `autoMergeByDefault` three times, in
  `e2e/flow.spec.ts`, `e2e/automerge.spec.ts` and inline in
  `e2e/activity.spec.ts`. Filed as #344, labelled `tech-debt`.
- 2026-12-16 (#343): `switchRolesOn` puts its loop and the `await` on one
  line. Taste.
- 2026-12-16 (#342): the click on a shown notification,
  `globalThis.shown[0]?.emit('click')` with its cast, is written in
  `e2e/needs.spec.ts` and `e2e/questions.spec.ts`. Two copies, fine. A third
  becomes a `tech-debt` issue for a small `clickNotification(app)` next to
  `recordNotifications`.
- 2026-12-16 (#342): specs in which something needs you and that do not
  call `recordNotifications` show real system notifications and set the real
  Dock badge: `e2e/strip.spec.ts`, `e2e/round-limit.spec.ts`,
  `e2e/taskmaster.spec.ts`, `e2e/answer.spec.ts` and `e2e/clarify.spec.ts`
  report `needs-you` or leave a taskmaster that needs you,
  `e2e/approved.spec.ts` has a pair ready to merge, and `e2e/stuck.spec.ts`
  a stuck pair. The list may not be whole: a pair ready to merge with
  auto-merge off needs you in other specs too. Not filed yet.
- 2026-12-16 (#342): `e2e/activity.spec.ts` builds notifications that it
  never reads, and the recorder's `shown` and the notifier's own `shown` set
  both keep them until the app closes. Harmless in a test.
