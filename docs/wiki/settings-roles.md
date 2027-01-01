---
title: Settings > Roles
summary: The Roles part of a project's settings: a row per role, the built-in roles first, then the Custom roles section with Load role… and the files that are not roles, the order the agent bar shares, the switch of each role, every built-in role and project role on in a new project, the one-time save of older projects' switches, the taskmaster's choice of models and effort, and more skills.
updated: 2027-01-01
---

## What it does

The Roles part of a project's settings dialog ([[project-settings]]) has a
row per role the project has: every role in the [[roles]] library, the
project's own project roles (#533) and the role packs it loaded (#600,
[[role-packs]]). A row switches its role on or off in this project, and sets
its model, its effort and more skills for it. The built-in roles come first;
the custom roles have a section of their own, **Custom roles**, with the
files that are not roles, **Load role…** and **Open roles folder** (#610).
The agent bar shows the roles that are on in the same order ([[agent-bar]]).

## Where the code is

- `src/main/projects/roles.ts`: `projectRoles`, the rows, in the one order
  `byPlace`; `brokenPackRow`, the row of a role pack that cannot run;
  `roleIsOn`, `roleLock`, `roleOnByDefault`, `withSwitchesBefore326`,
  `ALWAYS_ON`; and `barRoles`, the agent bar's roles.
- `src/shared/projects.ts`: `RoleRow`; `isCustomRole`, the one rule of what
  a custom role is; `roleSetting`, the one read of what a project saved for
  a role (#377).
- `src/main/ipc/handlers.ts`: `roleRows` works out the rows, a broken pack's
  after the others, for `projects.getSettings`, which also sends the invalid
  files (`invalidRoles`, `invalidProjectRoles`), and for `projects.roleRows`,
  which gives the dialog rows it has not saved while you load and remove
  packs. `projects.pickRoleFiles` is **Load role…**'s file picker.
- `src/main/projects/store.ts`: `ProjectStore.saveRoleSwitchesOnce`.
  `src/main/projects/settings.ts`: `checkSettings`, which keeps the locked
  role on and checks more skills.
- `src/renderer/src/projects/SettingsDialog.tsx`: the part, with `roleRow`,
  one row, drawn for both lists; `InvalidRoles`, used twice;
  `LEAD_CHOOSES_HELP` and `LOAD_ROLE_HELP`. `styles.css`:
  `.settings-custom-roles`.
- Tests: `src/main/projects/roles.test.ts` (the order in its `custom roles
  (#610)` block), `store.test.ts`, `settings.test.ts`, and
  `e2e/roles-settings.spec.ts`, `more-skills.spec.ts`,
  `project-roles.spec.ts`, `role-packs.spec.ts` and `agent-bar.spec.ts`.

## How it works

**The order (#610).** `byPlace` puts the built-in roles first, then the
custom roles. Among each, the roles at a step come in the order their steps
run, from the taskmaster at lead (#211) to the librarian at after, then the
roles with no step, each by title. So the built-in rows read Taskmaster,
Planner, Worker, Reviewer, Librarian, and a project role at the plan step
comes after the Librarian. A role switched off keeps its place. `roleRows`
adds a role pack that cannot run after every other row.

**A custom role** is every role that is not built in: yours, a project role
or a role pack, a broken pack's row too, whose source is `project`.
`isCustomRole`, `source !== 'built-in'`, is the one rule: the main process
reads it for the order and `BarRole.custom`, the window to split the rows.

**The part, from the top:**

1. **The taskmaster's choice (#432)**, a checkbox, **The taskmaster picks
   the model and effort of roles left at Default**, off by default, with
   "Only while the Taskmaster is on. A role with its model or effort set
   here keeps it." under it (`LEAD_CHOOSES_HELP`). Always shown and saved;
   it does something only in a led team ([[lead-choice]]).
2. **The built-in roles' rows.**
3. **Custom roles**, always there: a group named by its `h3` heading, inside
   the Roles part's own group. Its custom rows, or "This project has no
   custom roles."; two lists of files that are not valid roles, each file
   with its reason, "These files in your roles folder are not roles:" and
   "These files in the project's repos are not roles:", whose reasons name
   the repo ([[role-files]]); then **Load role…** and **Open roles folder**
   side by side, with the note "Load role… adds a role file to this project
   only. Your roles folder holds roles for every project, which start from
   the agent bar only." (`LOAD_ROLE_HELP`) under both, which is also each
   button's description for a screen reader.
4. **The error lines** of `rolesOn`, `roleModels`, `roleEfforts`, and
   `roleSkills` when no row shows it, drawn by `errorLine`
   ([[project-settings]]).

**A row** has the role's title, its description, where it comes from,
"Built-in", "Yours", "From godot: .hecaton/roles/game-dev.md" or, for a
pack, its path with the home folder as `~` (`RoleRow.from`), a pack's
**Remove**, a switch, Model for and Effort for the role, its own skills and
More skills. A project role that shows its letter says why under its
description (`RoleRow.iconFallback`, #534, [[role-drawings]]). Left at
Default, a role runs on the model and effort its role file names, or on
your Claude Code default, unless the taskmaster chose for it. A pack that
cannot run keeps a row by its file's name, with where it comes from, the
reason and **Remove**, and nothing to switch (`RoleRow.problem`).

- **The switch** is a checkbox with the role `switch`, so a screen reader
  says "Reviewer, on". Switching a role off keeps whatever is saved for it.
- **The built-in role at `build` is locked on** (decision 28), with "Always
  on. Every issue needs a worker." next to it. It is the only locked role,
  and `checkSettings` refuses a request that switches it off.
- **The reviewer can be switched off** (#198). An issue started then has the
  worker alone. A running team keeps the reviewer it started with, and a
  queued issue gets the team of the moment it starts.
- **On by default: every built-in role (#326) and every project role
  (#533)**, and a pack once loaded; your own roles are off until you switch
  them on. So Start begins with the taskmaster (decision 27) and Clarify is
  offered. A role with nothing saved has its default (`roleOnByDefault`), so
  a role that joins the library later shows up with its default and no
  saved settings change. A switch saved for a role whose file is gone is
  kept and shows nowhere.
- **Projects added before #326 keep the team they had.** On the first load
  since #326, `saveRoleSwitchesOnce` writes, in each project, the switch of
  every built-in role it has nothing saved for, at the old default
  (`withSwitchesBefore326`): on at `build` and `review`, off at lead, before
  and after, and leaves the other roles alone. The file then holds
  `roleSwitchesSaved: true` ([[data-on-disk]]).
  A library with no built-in role saves nothing, and the next load tries
  again.
- **One rule.** `projectRoles` works out the rows and `roleIsOn` answers for
  one role, so the settings, an issue's team (`teamRoles`, #198) and the
  agent bar (`barRoles`, #201) never disagree. It reads the roles' facts,
  never their names.

**More skills (#196, decision 41).** A built-in role cannot be edited, but a
project can give any role more skills, added to its own in its brief for
this project only. The row says "Skills of the role: grill-me, tdd", or
"none". A name follows the rule of a role file's `skills`: a letter or
digit, then letters, digits, `:`, `_`, `.` and `-`, so `plugin:skill`
passes. `checkSettings` trims each name and drops an empty one, a second
copy and one the role's file names, without a message. It refuses a name
that breaks the rule,
`"ui components" is not a skill name.`, and a 21st,
`At most 20 more skills per role.`, next to that role's field. The app does not check that the skill exists, nor a `hecaton:` name
against the skills it ships. More skills for a role that is off or gone are
kept.

**Load role…** picks one or several role files, each a row of its own,
saved with **Save** like **Remove** ([[role-packs]]). **Open roles folder**
shows your roles folder ([[role-files]]). The dialog reads the rows when it
opens, and again after each **Load role…** and **Remove**.

## Decisions

- 2027-01-01 (#610): the built-in roles come first and the custom roles
  after them, in the rows and in the bar, as Jacob asked: "custom roles
  should be to the right of the standard roles", and "in the settings,
  custom roles should be a section of itself". `byPlace` sorts by custom or
  not first, which replaced `sourcePlace`, so the order among the custom
  roles is as before. A built-in role with no step now comes before every
  custom role. Ruled out: a custom role at its step among the built-in
  roles, where the project role Game designer sat between Planner and
  Worker.
- 2027-01-01 (#610): `isCustomRole` is in `src/shared/projects.ts`, as the
  main process and the window both need it. Ruled out: a copy in each.
- 2027-01-01 (#610): the section is a `div` with the role `group` and an
  `h3`, as the role rows are groups and the dialog's title is the `h2`.
  Ruled out: a nested `fieldset` with a `legend`; the issue asks for a
  heading.
- 2027-01-01 (#610): the role fields' error lines end the part, after the
  section, since they can be about any role. Before, they sat between the
  rows and the lists of files that are not roles.
- 2026-12-16 (#326): a new project starts with every built-in role on, the
  team the roles round designed, now that the taskmaster is complete (#213,
  #219, #220). Projects added before keep their team by a one-time save, or
  the taskmaster, the planner and the librarian would switch on in all of
  them, and the librarian would start a wiki in a repo that had none. Ruled
  out: a test variable for a new project's role switches under
  `HECATON_E2E`, as the app would then behave differently under test in
  exactly what changed.
- 2026-12-22 (#533): a project role is on by default, once it is in a repo
  of the project, as the issue asked, so only your own roles are off, and
  the lock stays on the built-in role at build alone. Its invalid files have
  a list of their own, since "in your roles folder" would be wrong for them.
  Ruled out: off by default, as your own roles are.

## Gotchas

- `roleModels`, `roleEfforts`, `rolesOn` and `roleSkills` are plain objects
  keyed by the role's name, and a role of your own can be named
  `constructor`. Read them only with `roleSetting`, never by indexing
  ([[models-and-effort]]).
- The Custom roles group is inside the Roles group, so a test that looks up
  the Roles group by name needs `exact: true`
  ([[end-to-end-settings-helpers]]).
- Most tests depend on a new project's role switches: #326 broke 137 unit
  tests and 50 of 122 end-to-end tests. Now they name their team:
  `src/main/pairs/service.test.ts` starts from `WORKER_AND_REVIEWER`, other
  unit tests save explicit `false` switches, and `addProject` switches the
  other three off unless given `{ fullSuite: true }` ([[end-to-end-setup]]).

## Known debt

- 2027-01-01 (#611): `roleRow` in
  `src/renderer/src/projects/SettingsDialog.tsx` is a closure that takes
  `form` but reads `update`, `errors`, `skillsErrorRole` and `removePack`
  from the component. A row component of its own would shorten the dialog.
- 2026-12-22 (#537): the dialog reads the roles when it opens, so a change
  to a role file while it is open shows on the next open, or after the next
  **Load role…** or **Remove**.
- 2026-12-17 (#377): the writes into the saved role settings
  (`src/main/projects/settings.ts`) still assign by the role's name into
  plain objects, safe for `constructor` since `ROLE_NAME` decides which
  names reach them. Let go.
- 2026-12-17 (#377): in `SettingsDialog.tsx` the value imports
  `isCustomRole` and `roleSetting` are listed after the `type` imports in
  the same braces. Taste.
- 2026-12-16 (#348): a project added in a session whose role library had no
  built-in role, which leaves `roleSwitchesSaved` false, gets the old
  defaults written on the next load, not the full suite. That needs unreadable built-in role files, so it was let go.
- 2026-12-16 (#348): `withSwitchesBefore326` and `onByDefaultBefore326` in
  `src/main/projects/roles.ts` name an issue number. Taste.
- 2026-12-19 (#490): the taskmaster's checkbox says "The taskmaster picks
  ...", from the issue, and its note, `LEAD_CHOOSES_HELP`, "Only while the
  Taskmaster is on." App text.
