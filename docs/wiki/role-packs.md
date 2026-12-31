---
title: Role packs
summary: How a project adds a project role of another project of the app as a role pack, from Settings > Roles, how an added pack becomes one of its roles with its icon and its repo's skills, a pack that cannot run, and why a pack is a project role and nothing new.
updated: 2026-12-31
---

## What it does

A role pack is a project role of another project of the app that a project
added (#577). A role several projects need, such as the game designer, game
dev and game tester for every game Jacob makes, is then made once, in the
repo whose knowledge it is (jacobfredsoee/gamedev-notes, the project
`godot`), and every game's project adds the ones it wants. Every project
role is a pack: nothing in its repo marks it as one. Its role file, its
drawing next to it and its skills in the same repo's `.claude/skills/` are
what it holds ([[role-files]], [[role-drawings]], [[skills]]).

Settings > Roles lists, under the project's role rows, the project roles of
the other projects with **Add**. An added pack is a row of the project, on,
with **Remove**, saved with **Save** in the project's settings as
`rolePacks` ([[project-settings]]). From then on it is one of the project's
roles: it is in the agent bar with its own icon, the taskmaster's brief lists
it at its step and can pick it ([[lead-pick]]), it runs on the brief of the
built-in role at its step, and its sessions get its repo's skills. It is read
from the repo the app already follows for its own project
([[project-roles]]), so a change to its file reaches every project that
added it within a few seconds.

## Where the code is

- `src/shared/projects.ts`: `RolePack`, a pack by its project's id and its
  role's name; `ProjectSettings.rolePacks`; `OfferedPack`, a role the
  project can add; and on `RoleRow`, `pack`, which gives the row its
  **Remove**, and `problem`, why a pack cannot run.
- `src/main/roles/project-roles.ts`: `packRolesFrom`, which makes a
  project's packs roles or broken packs, pure, with `PackSource`,
  `BrokenPack`, `PackRole` and `ProjectRoles`; `ProjectRoleLibrary.rolesOf`
  and `ProjectRoleLibrary.offers`; and `roleSkillsRepo`, which finds a
  pack's repo among the repos of the project it came from.
- `src/main/roles/loader.ts`: `LoadedRole.addedFrom`, the project a pack
  was added from: its id, its name and its repos as the app has them.
- `src/main/projects/roles.ts`: `LibraryRole.addedFrom`; `projectRoles`,
  which gives a pack's row its `pack`; `brokenPackRow`, the row of a pack
  that cannot run; `offeredPack`; and `projectRoleFrom`, the one "From the
  project ..." text of a row and an offer.
- `src/main/projects/settings.ts`: `uniquePacks`, which `checkSettings`
  calls to keep each pack once, in the order added.
- `src/main/projects/store.ts`: `rolePacks` in `settingsSchema`, empty for
  a project saved before #577.
- `src/main/ipc/handlers.ts`: `rolePackArg`, `roleRows`, the request
  `projects.roleRows`, and `rolePacks` in `settingsArg`.
- `src/main/index.ts`: `rolesOf(projectId, packs)`, whose packs default to
  the project's saved ones, and `roleLibrary`, which adds the broken packs
  and the offers for the settings.
- `src/renderer/src/projects/SettingsDialog.tsx`: the list "Roles from
  other projects:", **Add** and **Remove**, `changePacks`, `removePack` and
  `rowKey`.
- Tests: "packRolesFrom (#577)", "role packs (#577)" and the pack case of
  `roleSkillsRepo` in `src/main/roles/project-roles.test.ts`; "a role pack
  (#577)" in `src/main/projects/roles.test.ts`; "checkSettings: role packs
  (#577)" in `settings.test.ts`; the `rolePacks` case in `store.test.ts`;
  the pack cases of `src/main/ipc/handlers.test.ts`; and
  `e2e/role-packs.spec.ts` ([[end-to-end-tests]]).

## How it works

**A project's roles.** `ProjectRoleLibrary.rolesOf(projectId, packs)`
gives the library's roles, then the project's own project roles, then its
packs, with the invalid files of the library and the project's repos, and
`brokenPacks`. `src/main/index.ts` passes the project's saved `rolePacks`
unless it is given others, so every reader of a project's roles, the agent
bar, the taskmaster's brief, a `pick`, a step's role and the skills plugin,
has the packs with no case of its own ([[roles]]).

- For each pack, `rolesOf` reads the own project roles of the project it
  comes from, from that project's repos as they are checked out, and
  `packRolesFrom` takes the role of that name. Only own project roles:
  a project never lends the packs it added, so packs are not transitive.
- A pack is that role as its own project has it, with `addedFrom`: the
  project's id, its name and its repos. So it has the brief, facts and
  skills of the built-in role at its step, then its own skills, and its own
  `icon` ([[role-files]], [[role-drawings]]).
- A project's id is the slug of its base folder's name, and a project added
  again gets it back ([[projects-and-repos]]). So a pack comes back with
  its project.

**A pack that cannot run** keeps its row by its role's name, with the
reason, **Remove** and nothing to switch or choose (`brokenPackRow`). It is
not in the agent bar, the taskmaster's brief leaves it out, and a `pick` of
it is refused with "This project has no role named gamedev." It comes back
once the reason is gone. `packRolesFrom` gives the reasons:

- "The project godot is no longer in the app.": its project was removed.
  The reason can only name the project by its id.
- "game-tester is no longer in godot.": its file is gone or invalid, or the
  role is no longer a project role there.
- "This project has a project role of its own named "game-tester".": the
  name is taken by one of the project's own project roles.
- "Another role pack of this project is named "game-tester".": the name is
  taken by a pack added before it.

A name is checked only against the project's own project roles and earlier
packs: the project it comes from checked it against the same library.

**The Add list.** `ProjectRoleLibrary.offers(projectId, packs)` gives the
own project roles of every other project, each as it would be added, but
none from a repo of the project itself, also when another project shares
that repo, and none it added already. The dialog lists them under the role
rows and the lists of invalid files, as "Roles from other projects:", each
with its title, its description, where it comes from, such as "From the
project godot: .hecaton/roles/game-tester.md in gamedev-notes", and **Add**.
A pack's row says where it comes from the same way.

**Add and Remove wait for Save**, as the switches do. Each changes the
dialog's `rolePacks`, then asks the main process for the rows and the
offers with those packs, `projects.roleRows`, which saves nothing. A counter
draws only the latest answer. **Save** sends `rolePacks` with the other
settings, and `checkSettings` keeps each pack once.

**Saved by name.** A pack's switch, model, effort and more skills are saved
by its role's name in `rolesOn`, `roleModels`, `roleEfforts` and
`roleSkills`, like any role's ([[project-settings]]). An added pack is on,
as a project role is. A switch saved before a **Remove** is kept, as for a
project role whose file is gone.

**Its skills.** `roleSkillsRepo` finds a pack's repo by its folder's name
among `addedFrom.repos`, the repos of the project it was added from as the
app has them, never a path from a file, and never the session's project's
repo of the same folder name. The repo skills plugin then links that repo's
`.claude/skills/` into the pack's session ([[skills]]). A skill two packs
share, such as `game-feel`, is kept once there and comes with each that
names it.

## Decisions

- 2026-12-31 (#577, decided with Jacob): a role pack is a project role,
  `.hecaton/roles/<name>.md` with `<name>.svg` next to it and its skills in
  the same repo's `.claude/skills/`, so every project role is a pack and
  the repo that holds it has it as its own project role. Ruled out: a
  folder per pack, such as `.hecaton/packs/<name>/`, which would hold the
  same two files in another place, since shared skills stay in
  `.claude/skills/`.
- 2026-12-31 (#577, decided with Jacob): the app finds packs in the repos
  of the projects added to it, which it follows already. Ruled out: one
  list of folders for the app, and a repo named in each project's settings.
- 2026-12-31 (#577, decided with Jacob): a pack runs on the brief of the
  built-in role at its step, as a project role does (decision 41), and what
  it knows is in its skills. A brief of its own would keep an old protocol
  when the app changes.
- 2026-12-31 (#577, decided with Jacob): a pack is read from its repo's own
  folder as it is checked out, on whatever branch is there, as a project
  role is. A merged change reaches it once that folder has it: after its own
  merge the app fast-forwards the folder when it safely can (#578,
  [[repo-folder-after-merge]]). Ruled out: a `git pull` by hand, and reading
  packs from GitHub's default branch.
- 2026-12-31 (#577): a pack is saved by its project's id and its role's
  name, and its switch, model, effort and more skills by its name, like any
  role's. Ruled out: clearing the switch on Add or Remove, which, with a
  name taken in the project, would flip the other role's switch.
- 2026-12-31 (#577): Add and Remove wait for Save, and `projects.roleRows`
  gives the rows meanwhile, so the window still works out nothing. Ruled
  out: saving at once, which would have needed the dialog's unsaved form to
  merge with what Add saved; and the dialog drawing pack rows from the
  offers, out of step order and in the window's hands.
- 2026-12-31 (#577): a pack whose name is taken is a row with the reason
  and Remove, like a pack whose file is gone, where the issue asked for it
  "listed as invalid ... as two project roles of one name are". The list
  "These files in the project's repos are not roles:" names files in the
  project's own repos, and a pack's file is not one of them; Remove is the
  fix from this project.
- 2026-12-31 (#577): packs are not transitive: a project offers and lends
  only its own project roles, never the packs it added, so a pack always
  names the project whose repo holds it.
- 2026-12-31 (#577): `addedFrom.repos` carries the source project's repos on
  the role, so `roleSkillsRepo` stays pure with one lookup rule. Ruled out:
  passing a project lookup through its three callers, in `agent-start.ts`
  and twice in `agents.ts`.

## Gotchas

- `TeamAgentStarts.startSession` in `src/main/pairs/agent-start.ts` types
  its role as `Pick<LoadedRole, 'step' | 'placeholders' | 'repo'>`, but is
  handed the whole `LoadedRole`, so `addedFrom` reaches `roleSkillsRepo`.
  `addedFrom` is optional, so the type checker would not catch a caller that
  passed only those three fields: a picked pack would then get no skills, or
  those of the project's own repo of that folder name.
- `rowKey` in `SettingsDialog.tsx` keys a pack's row by its project and
  name, `pack-<project>-<name>`, since a broken pack's name can be one the
  project has already.

## Known debt

- 2026-12-31 (#580): the app text calls a pack two things: the list says
  "Roles from other projects:", and two of `packRolesFrom`'s reasons say
  "Another role pack of this project ...". Taste.
- 2026-12-31 (#580): when two projects of the app share a repo, `offers`
  lists that repo's roles once for each project, and adding both gives the
  second the "Another role pack" reason. Rare, and the outcome is clear.
- 2026-12-31 (#580): `rolesOf` builds the own roles of each project a pack
  comes from on every call, and `offers` every other project's when the
  dialog opens or a pack changes, next to the #541 debt on
  [[project-roles]]. Cheap with a handful of roles.
- 2026-12-31 (#580): the pick spec in `e2e/role-packs.spec.ts` stops at the
  accepted pick and does not watch the picked pack's team session start
  with its repo's skills. It reaches `roleSkillsRepo` from
  `TeamAgentStarts.startSession`; the first spec checks a bar start, which
  reaches the same function from `AgentService`.
