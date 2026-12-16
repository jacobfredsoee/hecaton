---
title: Roles
summary: The role library: where roles are loaded from, when they reload, how code finds a role, the layout of a role's brief, and the brief built for the agent bar or a question.
updated: 2026-12-16
---

## What it does

Every agent has a role, defined by a role file. The app loads the built-in
roles and your own into one role library (decision 41), keeps it current while
it runs, and the rest of the main process reads a role's facts from it by the
role's name.

The role file's facts, the built-in roles and the rules for your own roles are
in [`docs/design.md`](../design.md), section 13, until #272 moves them here.

## Where the code is

- `src/main/roles/format.ts`: `parseRoleFile`, a role file's facts and brief.
- `src/main/roles/bar-brief.ts`: `barBrief`, `builtBarBrief` and
  `questionBrief`, the briefs that are not a role's brief on an issue.
- `src/main/roles/loader.ts`: `loadRoles` reads both folders; `RoleLibrary`
  keeps the result current; `betaRuleBroken` and `RESERVED_NAMES` hold the
  rules for your own roles.
- `resources/roles/`: the built-in role files. `roles/` in the app's data
  folder: your own.
- `src/main/index.ts`: the app's one `RoleLibrary`, started at launch. Its
  list is handed on as a function, such as `roles: () => roleLibrary.roles.roles`
  for `PairService`, so each caller reads it as it is at the call.

## How it works

- At launch, `RoleLibrary.start()` loads both folders, then watches your roles
  folder. A change there loads both folders again 100 ms later, so a save is
  read once.
- It also loads both folders every 5 seconds, whatever changed. The built-in
  folder is not watched, so this is the only reload that reads it again.
- `onChange` is called only when a load gives different roles from the last.
- `RoleLibrary.roles` is a fresh deep copy on every read.
- Code finds a role by its name in the list it was handed, with
  `roles.find((candidate) => candidate.name === name)`, then reads its facts.
  The controller decides by facts, never by a role's name (design section 13).
  A role that is not in the list, because its file was removed or is invalid,
  is not found, and each caller says what that means: for example, its
  approval does not count ([[approval]]).
- **The layout of a brief.** A built-in role's brief opens with
  `# You are the <role>`, who the agent is and the issue's facts. Then come
  `## Reporting`, with the report command, `## Steps` and `## Rules`. The
  librarian has `## What you may change` and `## How` before `## Reporting`,
  and the planner has `## At the round limit` between its steps and its
  rules. The taskmaster (#211) has `## Your three commands`, with the report,
  request and status commands, in place of `## Reporting`. The steps are numbered from 1 at column 0, one after another, and
  every other line of a step, code blocks included, is indented three spaces.
  A value goes in as one line of plain text, so text from GitHub cannot start
  a step ([`docs/design.md`](../design.md#13-roles), section 13). After the
  brief's own text, `renderBrief` in `src/main/roles/render.ts` adds
  `## Sign-off`, `## Wiki` and `## Skills`, in that order, each only when it
  applies ([[agent-start]]). A test reads one step of a brief with `stepOf`
  ([[test-helpers]]).
- **A brief from `bar-brief.ts`.** An agent started from the agent bar
  (#201), and a question librarian (#220), do not get the role's brief on an
  issue. For a role with a step, the app builds one from a template
  (`builtTemplate`): the title and description, where the agent was started,
  the project's name, base folder and repos, and whether it may change
  files. A role with no step, which is every role of yours, keeps its own
  brief, with `## Changing files` after it when its role has
  `read-only-from-bar`. `barBrief` picks for the bar. `questionBrief` says
  the agent was started for a question instead, and adds `## Your two
  commands`, `## Steps` and `## Rules` ([[asking-a-librarian]]). What the
  bar's brief says is in [`docs/design.md`](../design.md#13-roles), section
  13.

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
- `RoleLibrary.role(name)` finds a role by name, but only its tests call it.
  Code outside `src/main/roles/` is handed the list, not the library.

## Known debt

- 2026-12-16 (#328): step 9 of the taskmaster's brief,
  `resources/roles/taskmaster.md`, quotes the after step's line with
  "librarian", but the app words it from the role at `after`
  (`afterStepLine` in `src/main/roles/builtin.ts`). It matters only once
  projects have roles of their own (#222).
- 2026-12-15 (#321): step 7 of the worker's brief,
  `resources/roles/worker.md`, quotes only the round-limit form of the
  planner's line, with the latest review. The form without it, which the
  worker gets after a planning round the taskmaster began (#212), explains
  itself.
- 2026-12-15 (#313): when the pre-PR checks fail after the librarian merges
  the default branch, in step 7 of `resources/roles/librarian.md`, its brief
  says nothing specific, only the Rules' `failed`, and the librarian changes
  no code. That was so before #311, which made this the one push where it
  runs the checks.
- 2026-12-15 (#278): a loaded role is looked up by name with the same one-line
  `roles.find((candidate) => candidate.name === name)` about a dozen times in
  `src/main/pairs/service.ts`, and again in `src/main/index.ts`,
  `src/main/pairs/assignment.ts` and `src/main/sessions/agents.ts`. A wrapper
  would not leave less to read. Noted for the sweep (#237) and for #222, which
  may change how a role is found.
