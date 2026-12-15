---
title: Starting a team's agent
summary: How PairService writes a team agent's brief, starts its session and keeps it on the agent, and which start does what.
updated: 2026-12-15
---

## What it does

Each agent of a team runs in a Claude Code session that the app starts. The
role's brief, filled in for this team, is written to the agent's brief file.
The session is started with that file, the skills folder, the agent's model
and effort, and the tools it runs with no prompt, and the new session is kept
on the agent in the team's record.

Each of those three parts is one method of `PairService` (#250). A new start
option for team agents, or a new place for briefs, is one change there.

What a brief says, and each of its values, are in
[`docs/design.md`](../design.md), section 13, until #272 moves them to a page
of their own.

An agent you start from the agent bar with a role (#201) is not in a team.
`AgentService` in `src/main/sessions/agents.ts` writes its brief (`barBrief`)
and starts it. The two paths share `chooseSkills` and `roleStartOptions`.

## Where the code is

- `src/main/pairs/service.ts`, on `PairService`:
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
  (design section 6).
- `src/main/sessions/claude.ts`: turns the start options into flags:
  `--append-system-prompt-file` for the brief, `--plugin-dir` for the skills,
  `--allowed-tools`, `--model`, `--effort`, `--resume`.

## How it works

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
| `startFromBrief` | Restart of a removed session, and a step a lead's request starts (#208), by the agent's step | `saveAgentSession` |
| `startPlannerSession` | An agent at the before step: from `startFromBrief`, Restart of a Clarify planner (`restartPlanner`), and a planning round (`startPlanning`, #207) | `saveAgentSession` |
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

## Gotchas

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
