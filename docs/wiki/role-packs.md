---
title: Role packs
summary: How a project loads a role file from anywhere on this Mac as a role pack with Load role… in Settings > Roles, and only that project has it; how a loaded file becomes one of its roles with its icon and the skills of the folder above it, its row, a pack that cannot run, and why.
updated: 2027-01-01
---

## What it does

A role pack is a role file anywhere on this Mac that a project loaded with
**Load role…** in Settings > Roles (#600). Only that project has it: no
other project lists, offers or starts it, and a project that wants it loads
it too. A role several projects need, such as the game designer, game dev
and game tester for every game Jacob makes, is then kept once, in the repo
whose knowledge it is (jacobfredsoee/gamedev-notes), in a folder of its own
such as `roles/`, and every game's project loads the ones it wants.

The file has a project role's format ([[role-files]]) and the same three
parts: the role file, `<name>.svg` next to it as its icon
([[role-drawings]]), and its skills in the nearest `.claude/skills/` above
it ([[skills]]). A loaded file is a row of the project, on, with where it
comes from and **Remove**, saved with **Save** as its path in the project's
`rolePacks` ([[project-settings]]). From then on it is one of the project's
roles: it is in the agent bar with its own icon, the taskmaster's brief
lists it at its step and can pick it ([[lead-pick]]), it runs on the brief
of the built-in role at its step, and its sessions get its folder's skills.
It is read from its file as it is on disk, so a change to the file or its
drawing reaches every project that loaded it within a few seconds: how a
file is read and followed is on [[reading-role-packs]].

A file in a repo's `.hecaton/roles/` is that repo's project's own project
role ([[project-roles]]). A file anywhere else in a repo is no project's
role until a project loads it.

## Where the code is

- `src/shared/projects.ts`: `RolePack`, a pack by its path in full;
  `ProjectSettings.rolePacks`; and on `RoleRow`, `pack`, which gives the
  row its **Remove**, and `problem`, why a pack cannot run.
- `src/main/roles/project-roles.ts`: `packRolesFrom`, which makes a
  project's packs roles or broken packs, pure, with `BrokenPack` and
  `ProjectRoles`; `ProjectRoleLibrary.rolesOf`; and `roleSkillsRepo`. What
  reads and follows a file is on [[reading-role-packs]].
- `src/main/roles/loader.ts`: `LoadedRole.pack`, `{ shown, skillsFolder }`,
  and `file`, a pack's path in full.
- `src/main/projects/roles.ts`: `LibraryRole.pack`; `projectRoles`, which
  gives a pack's row its `pack`; `brokenPackRow`, the row of a pack that
  cannot run; and `projectRoleFrom`, the "From ..." of a row.
- `src/main/projects/settings.ts`: `uniquePacks`, which `checkSettings`
  calls to keep each path once, in the order loaded.
- `src/main/projects/store.ts`: `rolePacks` in `settingsSchema`, with
  `isRolePack`, which drops an entry with no `path`.
- `src/main/ipc/handlers.ts`: `rolePackArg`, `roleRows`, the requests
  `projects.roleRows` and `projects.pickRoleFiles`, and `rolePacks` in
  `settingsArg`.
- `src/main/index.ts`: `pickRoleFiles`, the system file picker;
  `rolesOf(projectId, packs)`, whose packs default to the project's saved
  ones; and `roleLibrary`, which adds the broken packs for the settings.
- `src/renderer/src/projects/SettingsDialog.tsx`: **Load role…** and
  **Remove**, `loadRoles`, `changePacks`, `removePack`, `rowKey` and
  `LOAD_ROLE_HELP`, the note under the two buttons.
- Tests: "packRolesFrom (#600)", "role packs (#600)" and the pack case of
  `roleSkillsRepo` in `src/main/roles/project-roles.test.ts`; "a role pack
  (#600)" in `src/main/projects/roles.test.ts`; "checkSettings: role packs
  (#600)" in `settings.test.ts`; the two `rolePacks` cases in
  `store.test.ts`; "role packs (#600)" in `src/main/ipc/handlers.test.ts`;
  and `e2e/role-packs.spec.ts` ([[end-to-end-specs]]).

## How it works

**Load role…** asks `projects.pickRoleFiles`, and `pickRoleFiles` shows the
system file picker on the focused window, for one or several `.md` files.
`loadRoles` adds each path the project has not loaded yet to the dialog's
`rolePacks`, so one file picked twice stays one row. **Load role…** and
**Remove** wait for **Save**, as the switches do: each changes the dialog's
`rolePacks`, then asks the main process for the rows with those packs,
`projects.roleRows`, which saves nothing. A counter draws only the latest
answer. **Save** sends `rolePacks` with the other settings. `rolePackArg`
takes only an absolute path ending in `.md`, as the picker gives it, and
`checkSettings` keeps each path once. The path is saved in full, as picked.

**A project's roles.** `ProjectRoleLibrary.rolesOf(projectId, packs)` gives
the library's roles, then the project's own project roles, then its packs
(`packRolesFrom`), with the invalid files of the library and the project's
repos, and `brokenPacks`. `src/main/index.ts` passes the project's saved
`rolePacks` unless it is given others, so every reader of a project's
roles, the agent bar, the taskmaster's brief, a `pick`, a step's role and
the skills plugin, has the packs with no case of its own ([[roles]]). A
pack is `variantRole` of the built-in role at its step, as a project role
is, with the source `project`, its `file` the path in full, no `repo`, its
`icon`, and `pack: { shown, skillsFolder }`.

**A pack that cannot run** keeps its row by its file's name without `.md`,
since the file may hold no name, with "From" and its path, the reason,
**Remove** and nothing to switch or choose (`brokenPackRow`). It is not in
the agent bar, the taskmaster's brief leaves it out, and a `pick` of it is
refused with "This project has no role named gamedev." It comes back once
the reason is gone. `packRolesFrom` checks each pack in its order:

- "The file is gone, or cannot be read."
- The parse error of a file that is no project role, as on [[role-files]],
  such as for a file with no frontmatter.
- "No built-in role at the review step is loaded for it to be a variant
  of."
- A rule a project role breaks (`projectRuleBroken`), such as a brief, a
  built-in or reserved name, or a name of yours, and an unknown `hecaton:`
  skill (`shippedSkillProblem`).
- "This project has a project role of its own named "game-tester".": the
  name is taken by one of the project's own project roles.
- "Another role this project loaded is named "game-tester".": the name is
  taken by a pack loaded before it.

**Its row** says "From" and its path with the home folder as `~`, such as
"From ~/workspace/fredsoe/gamedev-notes/roles/game-tester.md". It is a
custom role, under **Custom roles**, placed among them by step, then title;
a pack that cannot run comes after every other row ([[settings-roles]]).
`rowKey` keys it by its path.

**Saved by name.** A pack's switch, model, effort and more skills are saved
by its role's name in `rolesOn`, `roleModels`, `roleEfforts` and
`roleSkills`, like any role's ([[settings-roles]]). A loaded pack is on,
as a project role is. A switch saved before a **Remove** is kept, as for a
project role whose file is gone.

**Its skills.** `roleSkillsRepo` gives a pack its `skillsFolder`, found when
its file was read ([[reading-role-packs]]), unless that is the project's
base folder, whose skills Claude Code finds itself. The repo skills plugin
then links that folder's `.claude/skills/` into the pack's session
([[skills]]). A skill two packs share, such as `game-feel`, is kept once
there and comes with each that names it.

## Decisions

- 2027-01-01 (#600, decided with Jacob): a project loads a role file from
  anywhere on this Mac, and only that project has it: "My idea was to sort
  of load a role from anywhere? So that I don't even see them in other
  projects". Ruled out: #577's list "Roles from other projects:" with
  **Add**, which offered a game-dev role in every project, and its rule
  that a shared role is a project role of the repo that holds it, which
  gave that repo's project every shared role, switched on.
- 2027-01-01 (#600, decided with Jacob): **Load role…** picks one role file
  per role, several at once, each a row of its own, and picking the file
  brings its icon and skills. Ruled out: loading a folder and every role
  added to it later, which would put every new game-dev role into every
  game that loaded the folder.
- 2027-01-01 (#600, decided with Jacob): a role file outside any git repo
  loads and runs ("I don't care about git for this, load it anyway"). Its
  skills come from the nearest `.claude/skills/` above it, stopping before
  the home folder; assumed from that answer, not asked. Ruled out: refusing
  a file outside a git repo.
- 2027-01-01 (#600, decided with Jacob): the button is "Load role…", and
  **Open roles folder** stays next to it, with the note "Load role… adds a
  role file to this project only. Your roles folder holds roles for every
  project, which start from the agent bar only." under both. Ruled out:
  leaving it with no note, where it looked like the way to add a shared
  role; and moving it out of Roles.
- 2027-01-01 (#600): the path is saved in full, as picked. A path is a path
  on this Mac, so one relative to the home folder would gain nothing.
- 2027-01-01 (#600): the store drops #577's `{ project, role }` entries when
  it loads `projects.json`. None existed on this Mac, and refusing one would
  set the whole file aside.
- 2027-01-01 (#600): "role pack" stays the word in the wiki and the code;
  the app text says "loaded", to match the button.
- 2026-12-31 (#577, decided with Jacob): a pack runs on the brief of the
  built-in role at its step, as a project role does (decision 41), and what
  it knows is in its skills. A brief of its own would keep an old protocol
  when the app changes.
- 2026-12-31 (#577): a pack's switch, model, effort and more skills are
  saved by its name, like any role's. Ruled out: clearing the switch on
  loading or Remove, which, with a name taken in the project, would flip
  the other role's switch.
- 2026-12-31 (#577): loading and Remove wait for Save, and
  `projects.roleRows` gives the rows meanwhile, so the window still works
  out nothing. Ruled out: saving at once, which would need the dialog's
  unsaved form to merge with what was saved.
- 2026-12-31 (#577): a pack that cannot run, its name taken included, is a
  row with the reason and Remove. The list "These files in the project's
  repos are not roles:" names files in the project's own repos, and a
  pack's file is not one of them; Remove is the fix from this project.

## Gotchas

- `TeamAgentStarts.startSession` in `src/main/pairs/agent-start.ts` types
  its role as `Pick<LoadedRole, 'step' | 'placeholders' | 'repo' | 'pack'>`
  and is handed the whole `LoadedRole`. `pack` is optional, so the type
  checker would not catch a caller that left it out: a picked pack would
  then get no skills.
- A file in the project's own `.hecaton/roles/`, loaded as well, is a row
  with the reason that the project has a project role of that name.

## Known debt

- 2027-01-01 (#607): two copies, no third: the checks of `packRolesFrom`
  and `projectRolesFrom` in `project-roles.ts`, and the lines that show a
  picker on the focused window in `pickRoleFiles` and `pickFolder` in
  `src/main/index.ts`.
- 2027-01-01 (#607): `brokenPackRow` names a row by its file's name, so two
  broken files of one name in two folders give two **Remove** buttons with
  the same accessible name; their "From" text tells them apart.
- 2026-12-31 (#580): the pick spec in `e2e/role-packs.spec.ts` stops at the
  accepted pick and does not watch the picked pack's team session start
  with its skills. It reaches `roleSkillsRepo` from
  `TeamAgentStarts.startSession`; the first spec checks a bar start, which
  reaches the same function from `AgentService`.
