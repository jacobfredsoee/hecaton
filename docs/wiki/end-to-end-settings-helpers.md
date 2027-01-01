---
title: End-to-end settings helpers
summary: The helpers the end-to-end specs open, change and save a project's settings with, `openSettings`, `saveSettings`, `autoMergeByDefault`, `switchRolesOn` and `switchRolesOff`, and the places that keep their own steps in the dialog.
updated: 2027-01-01
---

## What it does

Many end-to-end specs change the selected project's settings before Start:
a role on or off, auto-merge, a gate. They do it through a few helpers in
`e2e/pair-setup.ts`, so a change to the Settings button, to the Project
settings dialog or to its Save button is made in one place. They are part of
the [[end-to-end-helpers]]. What the dialog holds is on [[project-settings]].

## Where the code is

- `e2e/pair-setup.ts`:
  - `openSettings(page)`: opens the selected project's settings and returns
    the Project settings dialog (#344).
  - `saveSettings(dialog)`: clicks Save in that dialog and waits for it to
    close (#352).
  - `autoMergeByDefault(page)`: checks "Auto-merge by default" and saves
    (#344).
  - `switchRolesOn(page, ...roles)` and `switchRolesOff(page, ...roles)`:
    switch each role named on or off and save (#323, #326).

## How it works

- **A spec opens the project's settings with `openSettings` (#344), and
  saves them with `saveSettings` (#352).** `openSettings` clicks the
  Settings button and returns the Project settings dialog, and does nothing
  more: each spec does its own steps in the dialog. `saveSettings(dialog)`
  takes that dialog, clicks Save and waits for the dialog to close. No spec
  clicks Settings and looks up the dialog itself, or clicks Save and waits
  for the close itself, so a change to either button, to the dialog's name
  or to what saving does to the dialog is made in one place. The helpers
  below go through both, and so do the specs' own, such as `settings` in
  `e2e/round-limit.spec.ts` and `switchRole` in `e2e/agent-bar.spec.ts`.
- **A place that clicks Save to see something else** keeps its own click:
  the alert that says why the settings were not saved, in
  `e2e/librarian.spec.ts` and `e2e/settings.spec.ts`, and the agent bar's
  columns in `e2e/agent-bar.spec.ts`, which does not wait for the dialog to
  close.
- **A spec whose pair merges by itself** calls `autoMergeByDefault` after
  `addProject` and before Start ([[merging]]), as `flow` and `activity`
  do. It opens the settings, checks "Auto-merge by default" and
  calls `saveSettings`. A visit that also changes another setting checks the
  box in its own steps after `openSettings`: `e2e/gate-switches.spec.ts`,
  which switches the Approved gate off in the same visit, and
  `e2e/settings.spec.ts`.
- **A spec that needs a role on** calls `switchRolesOn` after `addProject`
  and before Start, with each role's title as the dialog shows it, all in
  one visit: `switchRolesOn(page, 'Taskmaster', 'Librarian')`. It opens
  the settings, checks each role's switch in the dialog's Roles group
  ([[settings-roles]]) and calls `saveSettings`. Two specs keep their
  own, as each does more: `settings` in `e2e/round-limit.spec.ts` also sets
  the round limit, and `switchRole` in `e2e/agent-bar.spec.ts` also
  switches a role off. A test that asserts on the switch before it saves
  writes the steps inline; one that does not yet is under Known debt.
  `addProject` switches roles off with `switchRolesOff`
  ([[end-to-end-setup]]).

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
- 2026-12-17 (#352): the settings are saved in one place, `saveSettings` in
  `e2e/pair-setup.ts`, which takes the dialog `openSettings` returns and no
  flag: a place that sees something else after Save keeps its own click, so
  the helper needs no mode. Ruled out: the nineteen copies of the click on
  Save and the wait for the close, which had to change together with the
  Save button and with what saving does to the dialog; and switching the
  second test of `planner.spec.ts` to `switchRolesOn` in the same change,
  which the issue did not ask for (Known debt).

## Gotchas

- The Roles group is found with
  `getByRole('group', { name: 'Roles', exact: true })`. Playwright matches a
  name as a part of it unless `exact` is set, and the **Custom roles** group
  inside it (#610) has "Roles" in its name too, so without `exact` the
  lookup finds two groups and fails in strict mode. Every spec and helper
  that looks it up has `exact: true` since #610.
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

- 2026-12-16 (#343): the test of `e2e/planner.spec.ts` ("puts the
  Planner in the bar when it is on...") calls `openSettings`, checks Planner
  and calls `saveSettings`, written inside the test: the same steps as
  `switchRolesOn(page, 'Planner')`. One line to change when someone is in
  that file: #344 and #352 (#416) each asked only for their own helper
  there. The inline steps in `e2e/librarian.spec.ts`,
  `e2e/roles-settings.spec.ts` and `e2e/agent-bar.spec.ts` differ, as they
  assert on the switch first or do not wait for the dialog to close, and
  are fine as they are.
- 2026-12-16 (#343): `switchRolesOn` puts its loop and the `await` on one
  line. Taste.
- 2026-12-16 (#348): `switchRolesOn` and `switchRolesOff` in
  `e2e/pair-setup.ts` are two copies of the same steps, differing only in
  check or uncheck. A third copy makes them one helper. They share
  `openSettings` (#344) and `saveSettings` (#352).
- 2026-12-16 (#351): `e2e/model-list.spec.ts` opens the settings a second
  time with `await openSettings(page)`, drops the dialog it returns and
  goes on with `dialog` from the first visit. It works, since a Locator is
  a query that runs when it is used, but reads as if the dialog were not
  looked up again. Taste.
