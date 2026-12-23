---
title: Roles
summary: The role library and each project's project roles: where roles are loaded from, when they reload, how code finds a role, which roles each project has and has on, and a role started from the agent bar with no issue.
updated: 2026-12-23
---

## What it does

Every agent has a role: the job it does, defined by a role file
([[role-files]]). The app loads the built-in roles and your own into one
role library (decision 41, see [[decisions]]), and each project's project
roles from its repos (#533). It keeps both current while it runs, and the
rest of the main process reads a role's facts by the role's name. The code
decides by those facts and never by a role's name, so that other roles can
take a step of an issue's path (#198), as a project role does when the
taskmaster picks it (#222, [[lead-pick]]): what each fact decides is on
[[teams]].

A project has the roles of the library and its own project roles, never
another project's. It switches each role it has on or off, and every role it
has on is in its agent bar, where one click starts an agent of it with no
issue (decision 42). What a role's brief holds is on [[briefs]], and the
skills a role names on [[skills]].

## Where the code is

- `src/main/roles/loader.ts`: `loadRoles` reads both folders
  ([[role-files]]); `RoleLibrary` keeps the result current.
- `src/main/roles/project-roles.ts`: `ProjectRoleLibrary`, which follows the
  repos of every project and gives a project its roles with
  `rolesOf(projectId)`; `projectRolesFrom`, which checks a project's files
  against the library, pure; `PROJECT_ROLES_FOLDER`, `.hecaton/roles`.
- `src/main/index.ts`: the app's one `RoleLibrary` and one
  `ProjectRoleLibrary`, started at launch. Their lists are handed on as
  functions, so each caller reads a list as it is at the call (Who reads
  which, under How it works).
  `step(projectId, role)` reads a role's step from the project's roles, for
  the event follower.
- `src/main/projects/roles.ts`: `roleIsOn`, `roleOnByDefault`, `barRoles`
  and `barStartRefusal`.
- `src/main/sessions/agents.ts`: `newRoleAgent` on `AgentService`, a start
  from the agent bar. `RoleAgentsOptions.roles` and `teamView` take the
  project's id.
- Tests: `src/main/roles/loader.test.ts`, `project-roles.test.ts`,
  `src/main/projects/roles.test.ts`, `src/main/sessions/agents.test.ts`,
  `e2e/agent-bar.spec.ts` and `e2e/project-roles.spec.ts`.

## How it works

**Loading.** At launch, `RoleLibrary.start()` loads both folders, then
watches your roles folder.

- A change there loads both folders again 100 ms later, so a save is read
  once, through `watchFolder` ([[watching-a-folder]]). They are also loaded
  every 5 seconds, whatever changed, and a watcher that fails leaves that
  to do the work. The
  built-in folder is not watched, so that is the only reload that reads it.
- `onChange` is called only when a load gives different roles from the last.
  A role file added, changed or removed then reaches every project's agent
  bar within a few seconds.
- `RoleLibrary.roles` is a fresh deep copy of the whole library on every
  read, and `RoleLibrary.role(name)` a fresh copy of the one role of that
  name, or `undefined`.
- Only `src/main/index.ts` holds the two libraries. Code outside it and
  `src/main/roles/` is handed a list, not a library, and finds a role by
  its name in that list, with
  `roles.find((candidate) => candidate.name === name)`, then reads its facts.
  A role that is not in the list, because its file was removed or is
  invalid, is not found, and each caller says what that means: for example,
  its approval does not count ([[approval]]).

**A project's own roles** (#533). `ProjectRoleLibrary.watch` is handed the
projects at launch and on every change of the project store, so a project
added, removed or rescanned has its repos followed.

- It reads `.hecaton/roles/` in each repo of each project, in the repo's own
  folder, never a team's checkout ([[projects-and-repos]]): each `.md` file,
  with the drawing next to it (#534, [[role-drawings]]). Each repo's
  folder has its own `watchFolder`: read 100 ms after a change and every 5
  seconds, as your roles folder ([[watching-a-folder]]). A repo no project
  has any more is let go.
- A read that finds other files or drawings, or a change to a project's
  repos, calls the same `onChange` as the library, so the agent bar follows
  within a few seconds.
- `rolesOf(projectId)` gives the library's roles, then the project's own,
  with the invalid files of both. It checks the project's files against the
  library as it is at the call (`projectRolesFrom`), so a role of yours
  added with a project role's name makes that project role invalid.
- A valid file becomes a role with the source `project`, its `file`, such
  as `.hecaton/roles/game-dev.md`, its `repo`, the repo's folder name, and
  its `icon`, the drawing kept or why it shows its letter, carrying the
  brief and facts of the built-in role at its step ([[role-files]]).
- The app's skills, for the check of a `hecaton:` skill, are read once, at
  the first read: they ship with the app.

**Who reads which.** Code that finds a team's or a project's role by its
name reads the project's roles, `rolesOf(projectId)`, so a project role is
found like any other:

- `PairService`, through its option `roles(projectId)`, and with it
  `TeamAgentStarts`, which it builds with the same options (#222);
- the event follower, through `step(projectId, role)` (#222);
- the agent bar's roles (`barRoles`), the settings and `AgentService`
  (#533).

The library alone, `roleLibrary.roles`, is read where only the built-in
roles and yours can matter: `clarifies`, whether the issue list offers
Clarify, through `clarifyRole`, which skips a project role anyway; the
`ProjectStore`, for the switches of projects added before #326; and
`ProjectRoleLibrary`, which checks a project's files against it.

**The switches** (#195, decision 41). A project's settings have a row per
role it has, with a switch, and `roleIsOn` answers for each: the worker,
the built-in role at `build`, is always on (decision 28); every other
built-in role is on in a new project (#326), a project role is on once it
is in a repo of the project (#533), and your own roles are off until you
switch them on, in each project by itself. The settings, an issue's team
and the agent bar read that one rule. The rows, the projects added before
#326 and the invalid files listed under the rows are on
[[project-settings]].

**Started from the agent bar** (#201, decision 42). `barRoles` gives the
bar's roles after Generalist: every role on, built-in, yours or the
project's, in the order of the settings' Roles part, each with its emblem
(#200). The project store sends them with the project, so the bar follows a
switch or a role file within a few seconds. One click starts an agent of the
role with no issue (`newRoleAgent`): a session in the project's base folder
that waits for you, like a chat, with no checkout of its own, no report
command and no hand-offs. A worker started this way does what you ask; a
reviewer can tell you how it would review something. Your own roles start
from here only (decision 43): a role of yours cannot have a step
([[role-files]]). A project role has a step, but the rules that pick a
step's role by themselves skip it (`inPath`, [[teams]]): it runs a step of
an issue only when the taskmaster picks it, in place of the built-in role
there ([[lead-pick]]), and in a team with no taskmaster it starts from here
only.

- A role that is off in the project, or not in the library, is refused with
  the reason (`barStartRefusal`), such as "The Reviewer is switched off in
  this project."
- A role with a step, a project role too, gets a brief the app builds, a
  role with none its own ([[briefs]]). Either may change files as its
  `edits-files` says, unless it is `read-only-from-bar`, as the librarian
  is: then it only answers questions. A project role has both facts from the
  built-in role at its step.
- Its model and effort are the ones chosen under its icon, else the
  project's for the role, else the role file's, else your Claude Code
  default ([[models-and-effort]]).
- It is named `hecaton-<project>-<role>-<n>` ([[session-names]]), recorded
  in `agents/<project>.json` ([[chats-and-talks]]), and listed by the name
  it gives itself, and until then as the role's title, with a number from
  the second one on: "Worker", "Worker 2". The title and number stay on the
  line under its name ([[chat-names]]).
  The agents pane lists it above the teams ([[agents-pane]]).

## Decisions

- 2026-12-11 (#14): the library loads on an interval as well as on a file
  change, because file watching can miss a change, for example when an editor
  saves by renaming a file, and its watch test was flaky under load. Ruled
  out: watching alone.
- 2026-12-22 (#533): decision 41 widened. Besides the one library, each
  project has project roles of its own, from its repos, so an agent makes
  one through an issue and a pull request, and it is reviewed and versioned
  like the wiki. Only that project sees them. Decision 43 holds for your
  own roles; a project role has a step and runs it when the taskmaster
  picks it (#222, [[lead-pick]]).
- 2026-12-23 (#222): `PairService`, `TeamAgentStarts` and the event
  follower read the project's roles, `roles(projectId)` and
  `step(projectId, role)`, where they read the library. A picked project
  role is then found by its name like any other, so its brief, reports,
  verdicts, hand-offs, approval, sign-off and Restart go by its step with
  no case of its own. This is the threading of a project id through
  `src/main/pairs/service.ts` that #533 put off until a project role could
  join a team. Ruled out: keeping the library there, which does not find a
  picked role by its name.
- 2026-12-22 (#533): one `watchFolder` per repo, each reading only its own
  folder, so a project with many repos is not read again whole on every
  poll. Ruled out: one poll for all the folders, since `watchFolder` always
  polls and making that optional was ruled out in #375.

## Gotchas

- Two reads of the library in one run of the reconciler can differ: a reload
  can land between them, after an `await`. When two answers must agree, read
  the roles once and use that list for both. [[approval]] has a case under
  Known debt.
- An agent of a role of yours started before #201, from the New agent menu,
  stays listed with Stop, Remove and Restart, as a chat does.
- A project role is not in `RoleLibrary`. Code that reads the library does
  not see it: read a project's roles with `rolesOf(projectId)`, as every
  reader of a team's roles does (Who reads which, above).

## Known debt

- 2026-12-15 (#278): a loaded role is looked up by name with the same one-line
  `roles.find((candidate) => candidate.name === name)` about a dozen times in
  `src/main/pairs/service.ts`, and again in `src/main/pairs/assignment.ts`
  and `src/main/sessions/agents.ts`. A wrapper would not leave less to read.
  Noted for the sweep (#237). The three that read a role's step by its name,
  `step` in `src/main/index.ts`, the local `stepOf` in
  `PairService.agentsSource` and `PairService.stepOf`, are filed as #540,
  one `roleStep` for all three.
- 2026-12-23 (#541): `rolesOf(projectId)` builds the project's roles again
  (`projectRolesFrom`) on each call. The event follower's `step` in
  `src/main/index.ts` calls it once per agent, and `PairService` calls
  `roles(projectId)` many times in one run. Cheap with a handful of roles;
  #540's `roleStep` would be a natural place to read them once.
- 2026-12-23 (#541): `RoleLibrary.role` in `src/main/roles/loader.ts` has
  no caller left outside `loader.test.ts`, since `step` in
  `src/main/index.ts` reads the project's roles (#222).
- 2026-12-22 (#537): in `ProjectRoleLibrary.read`
  (`src/main/roles/project-roles.ts`), two reads of one repo that overlap, a
  poll and a change, can end out of order and keep the older files until
  the next poll, at most 5 s.
- 2026-12-22 (#537): `ProjectRoleLibrary`'s `shippedNow` is null until its
  first read ends, so a `rolesOf` in that moment skips the check of a
  `hecaton:` skill.
- 2026-12-22 (#537): a `.hecaton/roles/` folder made after its repo is
  followed has no watcher, since `watch()` throws for a missing folder: only
  the 5 s poll finds it, which is still within a few seconds.
- 2026-12-22 (#537): `ProjectRoleLibrary.watch` compares whole repos, so a
  change to a repo's default branch announces a role change once. Harmless.
