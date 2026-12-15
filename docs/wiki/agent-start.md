---
title: Starting a team's agent
summary: How a team's agent is made in its team's record, how PairService writes its brief, starts its session and keeps it on the agent, and which start does what.
updated: 2026-12-15
---

## What it does

Each agent of a team runs in a Claude Code session that the app starts. First
the agent is made in the team's record, with its id, model, effort, session
name and report token, and the record is saved. Then the role's brief, filled
in for this team, is written to the agent's brief file. The session is started
with that file, the skills folder, the agent's model and effort, and the tools
it runs with no prompt, and the new session is kept on the agent in the team's
record.

Making the agent is one function, `newTeamAgent` (#254). Each of the other
three parts is one method of `PairService` (#250). A new field on a team
agent, a new start option for team agents, or a new place for briefs, is one
change there.

What a brief says, and each of its values, are in
[`docs/design.md`](../design.md), section 13, until #272 moves them to a page
of their own.

An agent you start from the agent bar with a role (#201) is not in a team.
`AgentService` in `src/main/sessions/agents.ts` writes its brief (`barBrief`)
and starts it. The two paths share `chooseSkills` and `roleStartOptions`.

## Where the code is

- `src/main/pairs/record.ts`: `newTeamAgent`, next to `PairRecord`. Tests:
  `src/main/pairs/record.test.ts`.
- `src/main/pairs/naming.ts`: `agentId`, `pairSessionName` and `repoPart`,
  the agent's id and session name. `src/main/events/tokens.ts`: `newToken`.
- `src/main/pairs/service.ts`, on `PairService`:
  - `addStepAgent(projectId, project, record, store, step)` adds the role the
    project has on at a step to a running team, and saves the record.
  - `writeAgentBrief(projectId, project, pairId, agentId, roleFile, values, wiki, signOff?)`
    renders the role's brief and writes it to the agent's brief file.
  - `startAgentSession(projectId, project, pairId, agent, roleFile, start)`
    calls `runner.start` and returns the new session's id. `start` is
    `{ kickoff }` for a new conversation or `{ resume }` for an old one.
  - `saveAgentSession(store, record, agentId, session)` puts the session id,
    the start time and, when they changed, the model and effort on the agent.
  - What they read: `teamValues` (the team's own values), `wikiIndexes`,
    `signOff` and `allowedTools`.
- `src/main/roles/render.ts`: `renderBrief`. `src/main/roles/model.ts`:
  `chooseSkills`. `src/main/roles/sign-off.ts`: `chooseSignOff`.
  `src/main/roles/builtin.ts`: `writeBrief`.
- `src/main/roles/skills.ts`: `roleStartOptions`, the brief file, skills
  folder, model and effort as start options.
- `src/main/platform/paths.ts`: `briefFile(projectId, pairId, agentId)`,
  `briefs/<project-id>/<pair-id>-<agent-id>.md` in the app's data folder
  ([[data-on-disk]]).
- `src/main/sessions/claude.ts`: turns the start options into flags:
  `--append-system-prompt-file` for the brief, `--plugin-dir` for the skills,
  `--allowed-tools`, `--model`, `--effort`, `--resume`.

## How it works

**The agent.** `newTeamAgent({ projectId, repoName, repos, issueNumber, role })`
takes one role as an assignment gives it (`{ role, model, effort }`) and the
names of the project's repos, and returns:

- the id `<role>-1`, with the role, model and effort it was given;
- the session name `hecaton-<project>-<number>-<role>`, with the repo part
  after `<project>` when the project has several repos (#140,
  [`docs/design.md`](../design.md), section 9);
- no session id, no start time, and a fresh report token of 32 hex
  characters.

Three places call it, and each keeps what is its own:

| Caller | Adds | Model and effort from |
| --- | --- | --- |
| `startPair` | One agent per role of the assignment, at Start | The assignment |
| `startClarify` | The planner alone, at Clarify (#206) | The assignment's one role |
| `addStepAgent` | The role on at a step, to a running team: the planner of a planning round (`startPlanning`, #207), or the role a lead's request starts (#208) | `chooseModel` and `chooseEffort`, from the project's setting and the role file |

Each saves the record with the new agent before the agent's session starts,
so its reports are checked against its token.

**The brief.** `writeAgentBrief` fills in the role's brief with:

- The team's own values (`teamValues`: `{{status}}`, #210), then the caller's
  values over them. The caller's come from the agent's step: `workerValues`
  at build and lead, `plannerValues` at before, `reviewerValues` at review,
  `librarianValues` at after. A role at the lead step also gets `{{request}}`
  (#208).
- The skills the role uses in this project as they are now (`chooseSkills`,
  #196).
- The wiki indexes (#214): the issue's repo in the team's checkout, the
  project's other repos in their own folders. An agent at the before step has
  no checkout and reads the repo's own folder.
- The sign-off (#215), only in a team with a role at the after step:
  `chooseSignOff` gives a role at review its sign-off in the verdict, a role at
  build a sign-off comment, and every other step none.

**The start.** `startAgentSession` starts the session named
`agent.sessionName` in the project's base folder, with the agent's brief
file, the skills folder, the agent's model and effort, and these tools with
no prompt: the report command, reading the team's messages folder (#209),
the request command for a role at the lead step (#208), and the status
command for a role whose brief uses `{{status}}` (#210).

**The save.** `saveAgentSession` reads the record again
(`store.get(record.id) ?? record`) and changes only that agent, so nothing
saved while the session started is lost. `startPair` and `startClarify` keep
their own `save` instead: they update the record they are building.

**Which start does what.** Every start writes the brief and starts a new
conversation, except restart on another model.

| Method | When | Saved by |
| --- | --- | --- |
| `startPair` | Start: the roles at build | its own `save` |
| `startClarify` | Clarify: a planner alone on its issue (#206) | its own `save` |
| `startFromBrief` | Restart of a removed session, and a step a lead's request starts (#208, its agent added first by `addStepAgent`), by the agent's step | `saveAgentSession` |
| `startPlannerSession` | An agent at the before step: from `startFromBrief`, Restart of a Clarify planner (`restartPlanner`), and a planning round (`startPlanning`, #207, its planner added first by `addStepAgent`) | `saveAgentSession` |
| `startReviewers` | The agents at review, once the pull request is reported (#198) | `saveAgentSession` |
| `startAfterStep` | The agents at after, on an approved, signed-off pull request (#217) | `saveAgentSession` |
| `restartAgentOnModel` | **Model and effort**: resumes the conversation, writes no brief | `saveAgentSession`, with the model and effort |

Restart of a stopped session attaches to it (`options.resume`) and goes
through none of these: the session keeps the options it had.

## Decisions

- 2026-12-15 (#250): each part of a start is one method, `writeAgentBrief`,
  `startAgentSession` and `saveAgentSession`, so a new start option for team
  agents or a new place for briefs is one change. Ruled out: the seven copies
  of the start it replaced, which had to change together.
- 2026-12-15 (#250): writing the brief is its own method, not part of
  `startAgentSession` as the issue proposed. Restart on another model resumes
  with the brief written at start and writes none. Ruled out: one method that
  writes and starts, which would have needed a "no brief when resuming" flag.
- 2026-12-15 (#250): `saveAgentSession` takes the session and start time plus
  an optional model and effort, merged into the agent, so restart on another
  model keeps its one `store.put`. Ruled out: the issue's signature with only
  the session and the time.
- 2026-12-15 (#254): one function, `newTeamAgent` in `record.ts` next to
  `PairRecord`, makes every new agent in a team's record, so a new field on a
  team agent, or a change to how its id, session name or token is made, is
  one change. It takes no flags: each caller passes one role as an
  assignment gives it, and `addStepAgent` keeps choosing the model and effort
  itself. Ruled out: the three agent literals in `PairService` it replaced,
  which had to change together.
- 2026-12-15 (#254): `newTeamAgent` takes the names of the project's repos
  (`repos: readonly string[]`), not the project, so `record.ts` stays free of
  the project's type and each caller maps `project.repos` to names. Ruled
  out: passing the project.

## Gotchas

- `newTeamAgent` takes a role as an assignment gives it,
  `{ role, model, effort }`, not a role file. A caller that has a role file,
  as `addStepAgent` does, works out the model and effort and builds that
  shape.
- An agent's id is always `<role>-1`: a team has one agent of each role. A
  step's agent is added only when the team has none of that id.
- Restart on another model passes the brief file written when the agent was
  started, since a brief is not part of the conversation
  ([[claude-code-models-and-effort]]).
  A change to the role, the project's skills or the wikis since then does not
  reach it. When the file is gone it refuses with "Its brief is missing."
- The values are merged with the team's own first, so a caller's value of the
  same name wins.
- `planning` in the brief is `state.beforeStepOn` in `startFromBrief` and
  `startAfterStep`, and `clarifyRole(roles, rolesOn) !== null` in `startPair`
  and `startReviewers`. They mean the same: `teamState` works out
  `beforeStepOn` that way.
- Each start looks up its role by name in the [[roles]] library, as it is at
  that call.

## Known debt

- 2026-12-15 (#284): the context of a team agent's brief built from the
  team's record (issue, repo, checkout, branch, report line, messages,
  rounds, planning) is written out in `startFromBrief`, `startReviewers` and
  `startAfterStep`. Filed as #283: the two step starts could go through
  `startFromBrief`.
- 2026-12-15 (#284): `writeAgentBrief` takes eight positional parameters,
  with `pairId` and `agentId` as two adjacent strings the compiler cannot tell
  apart. It takes the whole `project` only for `project.settings`, and
  `startAgentSession` takes it only for `project.baseFolder`.
- 2026-12-15 (#284): `restartAgentOnModel` works out the brief file's path to
  check that it exists, and `startAgentSession` works out the same path again.
  Both use `paths.briefFile`, so they cannot drift apart today.
- 2026-12-15 (#284): `startReviewers` and `startAfterStep` pass
  `{ kickoff: ... }` wrapped over three lines, as Prettier formats it. Only
  how it looks.
- 2026-12-15 (#287): each caller of `newTeamAgent` maps `project.repos` to
  names itself (`src/main/pairs/service.ts:811`, `:964`, `:1854`), and a
  talk does the same for `repoPart` in `src/main/sessions/agents.ts:767`. A
  one-line projection the compiler checks, and the issue chose names as the
  input, so it was let go.
- 2026-12-15 (#287): `startPair` keeps the repo names in a `repos` local,
  while `startClarify` and `addStepAgent` map them inline. Taste.
- 2026-12-15 (#287): `newTeamAgent`'s parameter named `role` holds
  `{ role, model, effort }`, so its body reads `role.role`. It follows the
  issue's name and the assignment's schema.
- 2026-12-15 (#289): this page is past 200 lines since #287 grew it. Split
  it the next time it grows.
