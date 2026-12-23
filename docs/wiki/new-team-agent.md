---
title: Making a team's agent
summary: How a new agent is made in a team's record with `newTeamAgent`, its id, session name, report token and naming key, and the five places that call it.
updated: 2026-12-23
---

## What it does

Each agent of a team is made in the team's record before its session starts:
its id, role, model, effort, session name, report token and naming key.
The record is saved with the new agent, and then the agent gets its brief
and its session ([[agent-start]]).

Making the agent is one function, `newTeamAgent` (#254). A new field on a
team agent, or a change to how its id, session name or token is made, is one
change there.

## Where the code is

- `src/main/pairs/record.ts`: `newTeamAgent`, next to `PairRecord`
  ([[team-records]]). Tests: `src/main/pairs/record.test.ts`.
- `src/main/pairs/naming.ts`: `agentId`, `pairSessionName` and `repoPart`,
  the agent's id and session name. `src/main/events/tokens.ts`: `newToken`.
- `src/main/pairs/service.ts`, on `PairService`: the five callers,
  `startPair`, `startClarify`,
  `addStepAgent(projectId, project, record, store, step)`, which adds the role
  the team runs at a step to a running team and saves the record,
  `askLibrarian`, which adds a question librarian (#220), and `keepPick`,
  which puts the role the taskmaster picked at a step (#222).

## How it works

`newTeamAgent({ projectId, repoName, repos, issueNumber, role })` takes one
role as an assignment gives it (`{ role, model, effort }`) and the names of
the project's repos, and returns:

- the id `<role>-1`, with the role, model and effort it was given;
- the session name `hecaton-<project>-<number>-<role>`, with the repo part
  after `<project>` when the project has several repos (#140,
  [[session-names]]);
- no session id, no start time, a fresh report token of 32 hex
  characters, and a fresh key of 32 hex characters for its name file,
  `nameKey`, both made by `newToken` (#532, [[chat-names]]).

Five places call it, and each keeps what is its own:

| Caller | Adds | Model and effort from |
| --- | --- | --- |
| `startPair` | One agent per role of the assignment, at Start | The assignment |
| `startClarify` | The planner alone, at Clarify (#206) | The assignment's one role |
| `addStepAgent` | The role the team runs at a step, to a running team: the role the taskmaster picked there, else the one on (`teamStepRole`, #222); the planner of a planning round (`startPlanning`, #207), or the role a lead's request starts (#208) | `roleAssignment`, from the project's setting and the role file |
| `askLibrarian` | A question librarian, to a running team, for the taskmaster's `ask-librarian` request (#220, [[asking-a-librarian]]). It replaces the id with `<role>-q<n>`, which `decideRequests` chose, ends the session name in the same `-q<n>`, and sets `question` to the question's file | `roleAssignment`, as `addStepAgent` |
| `keepPick` | An agent of the role the taskmaster picked for a step, in the place of the agent there that has not started (#222, [[lead-pick]]) | The picked role's entry of the assignment, from `withPick`, with the taskmaster's choice there |

Each saves the record with the new agent before the agent's session starts,
so its reports are checked against its token.

## Decisions

- 2026-12-15 (#254): one function, `newTeamAgent` in `record.ts` next to
  `PairRecord`, makes every new agent in a team's record, so a new field on a
  team agent, or a change to how its id, session name or token is made, is
  one change. It takes no flags: each caller passes one role as an
  assignment gives it. Ruled out: the three agent literals in `PairService` it replaced,
  which had to change together.
- 2026-12-15 (#254): `newTeamAgent` takes the names of the project's repos
  (`repos: readonly string[]`), not the project, so `record.ts` stays free of
  the project's type and each caller maps `project.repos` to names. Ruled
  out: passing the project.

- 2026-12-17 (#377): a team role's `{ role, model, effort }` is built in one
  function, `roleAssignment` in `src/main/pairs/assignment.ts`, which
  `clarifyAssignment`, `defaultAssignment`, `addStepAgent` and
  `askLibrarian` call. It replaced four copies of the same two
  `chooseModel` and `chooseEffort` calls, and reads the project's setting
  with `roleSetting` ([[models-and-effort]]). Ruled out: a copy in each
  caller, which had to change together.

## Gotchas

- `newTeamAgent` takes a role as an assignment gives it,
  `{ role, model, effort }`, not a role file. A caller that has a role file,
  as `addStepAgent` does, builds that shape with `roleAssignment`.
- `newTeamAgent` always gives the id `<role>-1`: a team has one agent of
  each role at a step. A step's agent is added only when the team has none
  of that id. A pick replaces the step's agent, so the step still has
  one. A question librarian is the one exception: `askLibrarian`
  gives it `<role>-q<n>` and the session name `...-<role>-q<n>`, so the
  librarian at the after step keeps `<role>-1`.

## Known debt

- 2026-12-15 (#287): each caller of `newTeamAgent` maps `project.repos` to
  names itself, in `startPair`, `startClarify`, `addStepAgent`,
  `askLibrarian` and `keepPick` (`src/main/pairs/service.ts`), and a talk
  does the same for `repoPart` in `src/main/sessions/agents.ts`. A one-line
  projection the compiler checks, and the issue chose names as the input,
  so it was let go.
- 2026-12-15 (#287): `startPair` keeps the repo names in a `repos` local,
  while `startClarify` and `addStepAgent` map them inline. Taste.
- 2026-12-15 (#287): `newTeamAgent`'s parameter named `role` holds
  `{ role, model, effort }`, so its body reads `role.role`. It follows the
  issue's name and the assignment's schema.
