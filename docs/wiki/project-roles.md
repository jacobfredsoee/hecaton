---
title: Project roles
summary: How the app reads each project's project roles from its repos' own folders, keeps them current, how a merged role reaches them, checks them against the role library, and gives a project its roles as one list, with the role files it loaded as role packs.
updated: 2027-01-01
---

## What it does

A project has project roles of its own: role files in its repos, at
`.hecaton/roles/<name>.md` (#533), each a variant of the built-in role at its
step. Their format, and what makes one invalid, are on [[role-files]], and
the drawing next to each on [[role-drawings]]. This page is how the app
reads them: it follows the repos of every project, reads each repo's folder
again after a change and on a poll, and gives a project the library's roles,
its own and the role packs it loaded as one list, `rolesOf(projectId,
packs)`. Only its own project has a project role. A role file anywhere else
reaches a project only when that project loads it as a role pack (#600,
[[role-packs]]). Which code reads that list, and how it finds a role in it,
is on [[roles]].

## Where the code is

- `src/main/roles/project-roles.ts`: `ProjectRoleLibrary`, which follows
  the repos of every project and the role files each saved as loaded
  (`watch`), with each project's id, repos and saved paths (`RoleProject`),
  reads a repo's folder (`read`), and gives a project its roles with
  `rolesOf(projectId, packs)`, its own from `ownRoles`;
  `projectRolesFrom`, which checks a project's files against the library,
  pure; `PROJECT_ROLES_FOLDER`, `.hecaton/roles`. How it reads and follows
  a loaded file is on [[reading-role-packs]].
- `src/main/index.ts`: the app's one `ProjectRoleLibrary`, started at
  launch, its `rolesOf` handed on as a function with the project's saved
  role packs as its default, and `followRoles`, which calls `watch` with
  the projects and their saved packs at launch and on every change of the
  project store.
- Tests: `src/main/roles/project-roles.test.ts` and
  `e2e/project-roles.spec.ts`.

## How it works

`ProjectRoleLibrary.watch` is handed the projects at launch and on every
change of the project store, so a project added, removed or rescanned has
its repos followed.

- It reads `.hecaton/roles/` in each repo of each project, in the repo's own
  folder, never a team's checkout ([[projects-and-repos]]): each `.md` file,
  with the drawing next to it (#534, [[role-drawings]]). Each repo's
  folder has its own `watchFolder`: read 100 ms after a change and every 5
  seconds, as your roles folder ([[watching-a-folder]], [[roles]]). A repo
  no project has any more is let go.
- A read that finds other files or drawings, or a change to a project's
  repos, calls the same `onChange` as the role library, so the agent bar
  follows within a few seconds.
- The folder holds whatever branch is checked out there. After the app
  merges a change to a role from a worktree slot, the clean-up fast-forwards
  the folder to the merged default branch when it is on that branch with no
  changes to tracked files, so the change reaches every project that has the
  role on the next read, with no `git pull` ([[repo-folder-after-merge]]).
  A pull request merged outside the app still needs a pull there.
- `rolesOf(projectId, packs)` gives the library's roles, then the
  project's own, then the role packs it loaded, with the invalid files of
  the library and the project's repos and the packs that cannot run
  (`brokenPacks`, [[role-packs]]). It checks the project's files against
  the library as it is at the call (`projectRolesFrom`), so a role of yours
  added with a project role's name makes that project role invalid. A pack
  is checked the same way, from its file as last read
  ([[reading-role-packs]]).
- Only `.hecaton/roles/` is read in a repo. A role file elsewhere in it,
  such as `roles/game-tester.md`, is no role of that project, though
  another project may load it as a pack.
- A valid file becomes a role with the source `project`, its `file`, such
  as `.hecaton/roles/game-dev.md`, its `repo`, the repo's folder name, and
  its `icon`, the drawing kept or why it shows its letter, carrying the
  brief and facts of the built-in role at its step ([[role-files]]).
- The app's skills, for the check of a `hecaton:` skill, are read once, at
  the first read: they ship with the app.

## Decisions

- 2026-12-22 (#533): decision 41 widened ([[decisions]]). Besides the one
  library, each project has project roles of its own, from its repos, so an
  agent makes one through an issue and a pull request, and it is reviewed
  and versioned like the wiki. Only that project has them. #577 let any
  other project add one as a role pack; #600 replaced that with a role file
  from anywhere that a project loads, so a project role is again its own
  project's alone ([[role-packs]]). Decision 43
  holds for your own roles; a project role has a step and runs it when the
  taskmaster picks it (#222, [[lead-pick]]).
- 2026-12-22 (#533): one `watchFolder` per repo, each reading only its own
  folder, so a project with many repos is not read again whole on every
  poll. Ruled out: one poll for all the folders, since `watchFolder` always
  polls and making that optional was ruled out in #375.
- 2026-12-31 (#578): roles are still read from the repo's own folder, and a
  merged role reaches it because the app fast-forwards that folder after its
  own merge. Decided by Jacob while planning #577: "It only updates after a
  merge and is then fast-forwarded." How, and what was ruled out, is on
  [[repo-folder-after-merge]].

## Gotchas

- A project role is not in `RoleLibrary`, so code that reads the library
  does not see it: Gotchas on [[roles]].

## Known debt

- 2026-12-23 (#541): `rolesOf(projectId, packs)` builds the project's
  roles again (`projectRolesFrom`, and `packRolesFrom` for its packs) on
  each call. The event follower's `step` in
  `src/main/index.ts` calls it once per agent, and `PairService` calls
  `roles(projectId)` many times in one run. Cheap with a handful of roles.
  Reading them once belongs with those callers: `roleStep` (#540,
  [[roles]]) takes a list and reads no roles.
- 2026-12-22 (#537): in `ProjectRoleLibrary.read`, two reads of one repo
  that overlap, a poll and a change, can end out of order and keep the
  older files until the next poll, at most 5 s.
- 2026-12-22 (#537): `ProjectRoleLibrary`'s `shippedNow` is null until its
  first read ends, so a `rolesOf` in that moment skips the check of a
  `hecaton:` skill.
- 2026-12-22 (#537): a `.hecaton/roles/` folder made after its repo is
  followed has no watcher, since `watch()` throws for a missing folder: only
  the 5 s poll finds it, which is still within a few seconds.
- 2026-12-22 (#537): `ProjectRoleLibrary.watch` compares whole repos, so a
  change to a repo's default branch announces a role change once. Harmless.
