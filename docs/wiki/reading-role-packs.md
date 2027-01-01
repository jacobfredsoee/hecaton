---
title: Reading role packs
summary: How the app reads a role file a project loaded, finds its `~` path and the folder whose skills it gets, follows the file so a change reaches every project that loaded it, how a saved file starts being followed, and what a project's roles use before its first read ends.
updated: 2027-01-01
---

## What it does

A role pack is a role file a project loaded from anywhere on this Mac
([[role-packs]]). This page is how the app reads it: once for the settings
dialog while you load it, and from **Save** on by following its folder,
again after a change and on a poll, as a project's own project roles are
([[project-roles]]). So a change to the file or its drawing reaches every
project that loaded it within a few seconds.

## Where the code is

- `src/main/roles/project-roles.ts`:
  - `readPackText(path, home)`, which reads one file into a `PackText`:
    `parsed`, `drawing`, `shown` and `skillsFolder`.
  - `skillsFolderAbove(file, home, exists)` and `homeShown(path, home)`.
  - On `ProjectRoleLibrary`: `watch`, which calls `followPacks`; `readPack`;
    `load`; the map `packs`, each followed file by its path as a
    `WatchedPack`, and the map `picked`, the files read for the dialog;
    and the option `homeDir`, which tests set.
- `src/main/index.ts`: `followRoles`, which hands `ProjectRoleLibrary.watch`
  each project with the paths it saved; and `roleLibrary`, which calls
  `ProjectRoleLibrary.load` before it works out the rows.
- Tests: "skillsFolderAbove (#600)", "homeShown (#600)" and "role packs
  (#600)" in `src/main/roles/project-roles.test.ts`, and
  `e2e/role-packs.spec.ts`.

## How it works

**Reading a file.** `readPackText(path, home)` reads the file and parses it
as a project role (`parseProjectRoleFile`), with the drawing next to it
([[role-drawings]]), and works out two things once:

- `shown`, the path with the home folder as `~` (`homeShown`), for the
  row's "From".
- `skillsFolder`, the nearest folder above the file that has a
  `.claude/skills/` (`skillsFolderAbove`). The walk goes up from the file's
  folder, in a git repo or not, and stops before the home folder, whose
  `~/.claude/skills` reaches every session already. A file outside the home
  folder walks up to the root. With none, it is null, and the pack has the
  skills of the built-in role at its step and yours alone ([[skills]]).

A file that is gone or cannot be read is `parsed: null`. A file in a repo
is read as that repo's folder has it, on whatever branch is checked out
there. In the repo of a project of the app, a merged change reaches it
once the app fast-forwards that folder after its own merge, when it safely
can (#578, [[repo-folder-after-merge]]); otherwise pull there by hand.

**Following a file.** At launch, after the project store loads, and on
every change of the store, `followRoles` hands `ProjectRoleLibrary.watch`
each project with the paths in its `rolePacks`. So **Save** reaches it
through `ProjectStore.save`, whose `onChange` calls `followRoles`.
`followPacks` then:

- watches the folder of each path not followed yet with `watchFolder`,
  read 100 ms after a change and every 5 seconds ([[watching-a-folder]]),
  and reads the file at once;
- lets go of a path no project saved any more.

`readPack` announces a change, the same `onChange` as the role library's,
only when the read differs from the last, so the poll makes no loop. A
folder that does not exist when it is followed has no watcher, since
`watch()` throws for it, and a watcher whose folder is removed fails; in
both cases the poll does the work, so a file whose folder comes back is
read again within 5 seconds.

**Before the first read ends.** `roleLibrary` in `src/main/index.ts` calls
`ProjectRoleLibrary.load(paths)` for the packs it is given before it works
out the rows. `load` reads every path that is not followed and read yet,
such as one picked and not saved, into `picked`. `rolesOf` takes a
followed file's own read and falls back to `picked`. So the rows show an
unsaved pick, and right after **Save**, until the first `readPack` ends,
the read `load` made for the dialog; no stale read is saved over a newer
one. A saved file read by neither, such as in the first moment after a
start, is left out of the bar and the rows.

## Decisions

- 2027-01-01 (#600): a pack's skills folder and its `~` path are found when
  its file is read and carried on the role as `pack: { shown, skillsFolder
  }`, so `roleSkillsRepo` stays pure. Ruled out: finding the folder at each
  session start, a file system read in each of its three callers, in
  `agent-start.ts` and twice in `agents.ts`; and passing the home folder to
  `projectRoles`, which about a dozen tests call.
- 2027-01-01 (#600): a file picked and not saved is read on demand by
  `load`, so `HandlerContext.roleLibrary`, and with it
  `projects.getSettings`, `projects.roleRows` and `projects.updateSettings`,
  became async. A followed file's own read is preferred over the one `load`
  made.
- 2027-01-01 (#600): a file not read yet is left out with no row, as a
  project role is before its repo is read. Ruled out: a "not read yet" row,
  which would flash at every start.

## Gotchas

- An end-to-end run uses the real home folder, so the spec's temporary
  files show their full path, not `~`: the `~` form is unit tested only
  ("homeShown (#600)").

## Known debt

- 2027-01-01 (#607): `ProjectRoleLibrary.picked` keeps every file ever
  picked in the settings for the life of the app, never trimmed; a handful
  of small entries.
- 2027-01-01 (#607): a saved file not read yet, such as in the first moment
  after a start, is left out of the rows and the bar until its read ends,
  with no row.
- 2027-01-01 (#607): each loaded file has its own watcher and 5 s poll,
  also two files in one folder; cheap.
- 2027-01-01 (#607): `homeShown` and `skillsFolderAbove` compare the home
  folder as a string, so on Windows a path whose case differs from
  `homedir()` shows in full, and its walk passes the home folder.
