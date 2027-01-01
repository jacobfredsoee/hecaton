---
title: Roles
summary: The role library: where roles are loaded from, when they reload, how code finds a role and its step, which code reads a project's roles and which the library, which roles each project has and has on, its role packs too, and a role started from the agent bar with no issue.
updated: 2027-01-01
---

## What it does

Every agent has a role: the job it does, defined by a role file
([[role-files]]). The app loads the built-in roles and your own into one
role library (decision 41, see [[decisions]]), and each project's project
roles from its repos (#533, [[project-roles]]). It keeps both current while
it runs, and the rest of the main process reads a role's facts by the
role's name. The code decides by those facts and never by a role's name, so
that other roles can take a step of an issue's path (#198), as a project
role does when the taskmaster picks it (#222, [[lead-pick]]): what each
fact decides is on [[teams]].

A project has the roles of the library, its own project roles and the role
packs it loaded: role files from anywhere on this Mac, which only it has
(#600, [[role-packs]]). It switches each role it has on or off, and every role it
has on is in its agent bar, where one click starts an agent of it with no
issue (decision 42). What a role's brief holds is on [[briefs]], and the
skills a role names on [[skills]].

## Where the code is

- `src/main/roles/loader.ts`: `loadRoles` reads both folders
  ([[role-files]]); `RoleLibrary` keeps the result current; `roleStep`, the
  one place a role's step is found by its name (#540).
- `src/main/roles/project-roles.ts`: `ProjectRoleLibrary` and
  `rolesOf(projectId, packs)`, a project's roles ([[project-roles]]).
- `src/main/index.ts`: the app's one `RoleLibrary` and one
  `ProjectRoleLibrary`, started at launch. Their lists are handed on as
  functions, so each caller reads a list as it is at the call (Who reads
  which, under How it works).
  `step(projectId, role)` reads a role's step from the project's roles with
  `roleStep`, for the event follower.
- `src/main/pairs/service.ts`: `PairService.stepOf(projectId)`, which reads
  the project's roles once and finds a role's step in them with `roleStep`.
- `src/main/projects/roles.ts`: `roleIsOn`, `roleOnByDefault`, `barRoles`
  and `barStartRefusal`.
- `src/main/sessions/agents.ts`: `newRoleAgent` on `AgentService`, a start
  from the agent bar. `RoleAgentsOptions.roles` and `teamView` take the
  project's id.
- Tests: `src/main/roles/loader.test.ts`, with the `roleStep` block,
  `src/main/projects/roles.test.ts`, `src/main/sessions/agents.test.ts` and
  `e2e/agent-bar.spec.ts`.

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
- A role's step alone is read with `roleStep(roles, name)` (#540), never
  with a `find` of its own: the step of the role of that name, else `null`,
  both when no role has the name and when the role has no step, as a role
  of yours (decision 43). The follower's `step` and `PairService.stepOf`
  call it, and `PairService`'s `agentsSource`, `carryOutRequest`,
  `keepChoice` and `keepPick` use `stepOf`, so a picked project role is at
  the same step for all of them. An agent on a team's record gets its step
  through `agentStep`, which takes such a reader ([[question-librarian]]).

**A project's own roles** (#533) are read from its repos by
`ProjectRoleLibrary`, and `rolesOf(projectId, packs)` gives the library's
roles, then the project's, then the role packs it loaded: [[project-roles]]
and [[role-packs]]. `src/main/index.ts` gives it the project's saved packs
unless the caller passes others, as the settings do while you load and
remove them.

**Who reads which.** Code that finds a team's or a project's role by its
name reads the project's roles, `rolesOf(projectId)` with its saved packs,
so a project role and a role pack are found like any other:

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
#326 and the invalid files listed with them are on [[settings-roles]].

**Started from the agent bar** (#201, decision 42). `barRoles` gives the
bar's roles after Generalist: every role on, built-in, yours or the
project's, in the order of the settings' Roles part, the built-in roles
first and the custom roles behind a line (#610, [[agent-bar]]), each with
its emblem (#200). The project store sends them with the project, so the bar follows a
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
- 2026-12-23 (#222): `PairService`, `TeamAgentStarts` and the event
  follower read the project's roles, `roles(projectId)` and
  `step(projectId, role)`, where they read the library. A picked project
  role is then found by its name like any other, so its brief, reports,
  verdicts, hand-offs, approval, sign-off and Restart go by its step with
  no case of its own. This is the threading of a project id through
  `src/main/pairs/service.ts` that #533 put off until a project role could
  join a team. Ruled out: keeping the library there, which does not find a
  picked role by its name.
- 2026-12-23 (#540): a role's step is found by its name in one function,
  `roleStep(roles, name)` in `src/main/roles/loader.ts`, where three
  places wrote it out: the follower's `step`, `PairService.agentsSource`
  and `PairService.stepOf`. A project role picked for a step must be found
  the same way by all of them, or the pane, the follower and the service
  disagree on where its agent works. It takes the list of a project's
  roles, not the project's id, so it stays pure and tested without
  Electron, and each caller reads the roles its own way. Ruled out: a
  project's id, which would tie it to the libraries; and folding in the
  wider one-line `find` of a role by its name (#278, Known debt), which the
  issue left alone.

## Gotchas

- Two reads of the library in one run of the reconciler can differ: a reload
  can land between them, after an `await`. When two answers must agree, read
  the roles once and use that list for both. [[approval]] has a case under
  Known debt.
- An agent of a role of yours started before #201, from the New agent menu,
  stays listed with Stop, Remove and Restart, as a chat does.
- A project role is not in `RoleLibrary`, nor is a role pack. Code that
  reads the library does not see them: read a project's roles with
  `rolesOf(projectId)`, as every reader of a team's roles does (Who reads
  which, above).
- Every reader of a team's roles passes the whole `LoadedRole` on, so a
  field added to it, such as a pack's `pack`, reaches the code that
  needs it, though a parameter may name fewer fields: Gotchas on
  [[role-packs]].

## Known debt

- 2026-12-15 (#278): a loaded role is looked up by name with the same one-line
  `roles.find((candidate) => candidate.name === name)` about a dozen times in
  `src/main/pairs/service.ts`, and again in `src/main/pairs/assignment.ts`,
  `src/main/pairs/agent-start.ts` and `src/main/sessions/agents.ts`. A
  wrapper would not leave less to read. Noted for the sweep (#237). Only a
  role's step has a function of its own, `roleStep` (#540).
- 2026-12-23 (#546): the comment on `roleStep` in `src/main/roles/loader.ts`
  says it is null "when no role of the project has that name". It is null
  for a role with no step too, such as a role of yours (decision 43), as the
  `planner` case of its test in `loader.test.ts` shows.
- 2026-12-23 (#541): `RoleLibrary.role` in `src/main/roles/loader.ts` has
  no caller left outside `loader.test.ts`, since `step` in
  `src/main/index.ts` reads the project's roles (#222).
