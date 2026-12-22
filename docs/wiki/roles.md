---
title: Roles
summary: The role library: where roles are loaded from, when they reload, how code finds a role, which roles each project has on, and a role started from the agent bar with no issue.
updated: 2026-12-22
---

## What it does

Every agent has a role: the job it does, defined by a role file
([[role-files]]). The app loads the built-in roles and your own into one
role library (decision 41, see [[decisions]]), keeps it current while it
runs, and the rest of the main process reads a role's facts from it by the
role's name. The code decides by those facts and never by a role's name, so
that a later version can put other roles in an issue's path (#198): what
each fact decides is on [[teams]].

Each project switches each role on or off, and every role it has on is in
its agent bar, where one click starts an agent of it with no issue (decision
42). What a role's brief holds is on [[briefs]], and the skills a role names
on [[skills]].

## Where the code is

- `src/main/roles/loader.ts`: `loadRoles` reads both folders
  ([[role-files]]); `RoleLibrary` keeps the result current.
- `src/main/index.ts`: the app's one `RoleLibrary`, started at launch. Its
  list is handed on as a function, such as `roles: () => roleLibrary.roles.roles`
  for `PairService`, so each caller reads it as it is at the call.
  `roleFacts`, which `step` reads a role's step from, asks the library for
  the one role with `RoleLibrary.role` (#357).
- `src/main/projects/roles.ts`: `roleIsOn`, `barRoles` and
  `barStartRefusal`.
- `src/main/sessions/agents.ts`: `newRoleAgent` on `AgentService`, a start
  from the agent bar.
- Tests: `src/main/roles/loader.test.ts`, `src/main/projects/roles.test.ts`,
  `src/main/sessions/agents.test.ts`, and `e2e/agent-bar.spec.ts`.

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
- Only `src/main/index.ts` holds the library itself. Code outside it and
  `src/main/roles/` is handed the list, not the library, and finds a role by
  its name in that list, with
  `roles.find((candidate) => candidate.name === name)`, then reads its facts.
  A role that is not in the list, because its file was removed or is
  invalid, is not found, and each caller says what that means: for example,
  its approval does not count ([[approval]]).

**The switches** (#195, decision 41). A project's settings have a row per
role in the library, with a switch, and `roleIsOn` answers for each: the
worker, the role at `build`, is always on (decision 28); every other
built-in role is on in a new project (#326), and your own roles are off
until you switch them on, in each project by itself. The settings, an
issue's team and the agent bar read that one rule. The rows, the projects
added before #326 and the invalid files listed under the rows are on
[[project-settings]].

**Started from the agent bar** (#201, decision 42). `barRoles` gives the
bar's roles after Generalist: every role on, built-in or yours, in the order
of the settings' Roles part, each with its emblem (#200). The project store
sends them with the project, so the bar follows a switch or a role file
within a few seconds. One click starts an agent of the role with no issue
(`newRoleAgent`): a session in the project's base folder that waits for you,
like a chat, with no checkout of its own, no report command and no
hand-offs. A worker started this way does what you ask; a reviewer can tell
you how it would review something. Your own roles start from here only
(decision 43): a role of yours cannot have a step yet ([[role-files]]).
Their place in an issue's path, and what two roles at one step mean, such
as whether two reviewers must both approve, is still to come in #222.

- A role that is off in the project, or not in the library, is refused with
  the reason (`barStartRefusal`), such as "The Reviewer is switched off in
  this project."
- A role with a step gets a brief the app builds, a role with none its own
  ([[briefs]]). Either may change files as its `edits-files` says, unless it
  is `read-only-from-bar`, as the librarian is: then it only answers
  questions.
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

## Gotchas

- Two reads of the library in one run of the reconciler can differ: a reload
  can land between them, after an `await`. When two answers must agree, read
  the roles once and use that list for both. [[approval]] has a case under
  Known debt.
- An agent of a role of yours started before #201, from the New agent menu,
  stays listed with Stop, Remove and Restart, as a chat does.

## Known debt

- 2026-12-15 (#278): a loaded role is looked up by name with the same one-line
  `roles.find((candidate) => candidate.name === name)` about a dozen times in
  `src/main/pairs/service.ts`, and again in `src/main/pairs/assignment.ts`
  and `src/main/sessions/agents.ts`. A wrapper would not leave less to read.
  Noted for the sweep (#237) and for #222, which may change how a role is
  found.
- 2026-12-17 (#415): `roleFacts` in `src/main/index.ts` is now a one-line
  alias of `roleLibrary.role`, and its one caller is `step` next to it, which
  could call `roleLibrary.role` itself.
