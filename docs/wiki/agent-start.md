---
title: Starting a team's agent
summary: How TeamAgentStarts writes a team agent's brief, starts its session, with the edit guard while the project keeps agents in their checkout, and keeps it on the agent with its start time, and the one place to change each.
updated: 2026-12-29
---

## What it does

Each agent of a team runs in a Claude Code session that the app starts. The
agent is first made in the team's record ([[new-team-agent]]). Then the
role's brief, filled in for this team, is written to the agent's brief file.
The session is started with that file, the skills folder, a project role's
own skills from its repo, the agent's model and effort, the tools it runs
with no prompt and, while the project keeps
agents in their checkout, the edit guard, and the new session is kept on the
agent in the team's record.

Each of these three parts is one method of `TeamAgentStarts`, a module of
its own (#250, #408): `PairService` decides when an agent starts, and
`TeamAgentStarts` how. A new start option for team agents, or a new place for
briefs, is one change there. Starting the session and keeping it, once the
brief is written, is one method too, `launch` (#366). Where the brief's values, its command lines
among them, are built from the team's record is on [[team-brief-values]].
Which method starts an agent when, with which first prompt, is on
[[team-agent-starts]].

What a brief says is on [[briefs]], and each of its values on
[[brief-values]].

An agent you start from the agent bar with a role (#201) is not in a team.
`AgentService` in `src/main/sessions/agents.ts` writes its brief (`barBrief`)
and starts it. The two paths share `chooseSkills` and `roleStartOptions`.

A question librarian (#220) is in a team, but its brief is the bar brief
said for its question (`questionBrief` in `src/main/roles/bar-brief.ts`),
written by `questionLibrarian`, not `writeAgentBrief`, through
`writeNamedBrief` as every team agent's brief is. Its session is
started and saved with `launch`, as any team agent's
([[asking-a-librarian]]).

## Where the code is

- `src/main/pairs/agent-start.ts`, on `TeamAgentStarts`, built with
  `TeamAgentStartsOptions`: `paths`, `runner.start`, `reportRuntime`,
  `skillsDir`, `roles`, `fileExists` and `now`, which `PairServiceOptions`
  satisfies as it is. The four methods other code calls are `fromBrief`,
  `planner`, `questionLibrarian` and `resumeOnModel`
  ([[team-agent-starts]]). The parts of a start are private:
  - `writeAgentBrief(projectId, project, pairId, agent, roleFile, values, wiki, signOff?)`
    renders the role's brief and writes it with `writeNamedBrief`.
  - `writeNamedBrief(projectId, pairId, agent, brief)` adds the agent's
    naming part (#532, [[chat-name-command]]) when it has a `nameKey`, making the
    `chat-names/` folder first, and writes the brief to the agent's brief
    file. `agent` is its `id` and `nameKey`.
  - `launch(projectId, project, record, agent, roleFile, store, kickoff)`
    starts a new conversation for an agent whose brief is written, on the
    model and effort of `startsOn` (#432), saves it with them and its start
    time, and returns the new session's id.
  - `startSession(projectId, project, record, agent, roleFile, start)`
    writes the repo skills plugin of a project role (#538), calls
    `runner.start` and returns the new session's id. `record` is the
    team's `id` and `slot` (#300). `start` is `{ kickoff }` for a new
    conversation or `{ resume }` for an old one.
  - `saveSession(store, record, agentId, session)` puts the session id,
    the start time and, when they changed, the model and effort on the agent.
  - What they read: `teamValues` (the team's own values), `wikiIndexes`,
    `signOff` and `allowedTools`, also private.
  - `agentTeam(state)` turns a reconciler's `TeamState` into the `AgentTeam`
    (`planning`, `lead`, `reviewed`, `review`) that `fromBrief` reads, so Start,
    which has no `TeamState`, can call it ([[team-brief-values]]).
- `src/main/roles/builtin.ts`: `writeBrief`. `src/main/roles/render.ts`:
  `renderBrief`, and `signOffParagraph`, the Sign-off section.
  `src/main/roles/model.ts`: `chooseSkills`. `src/main/roles/sign-off.ts`:
  `chooseSignOff`.
- `src/main/roles/skills.ts`: `roleStartOptions`, the brief file, skills
  folder, repo skills plugin, model and effort as start options;
  `writeRepoSkillsPlugin`. `src/main/roles/project-roles.ts`:
  `roleSkillsRepo` ([[skills]]).
- `src/main/platform/paths.ts`: `briefFile(projectId, pairId, agentId)`,
  `briefs/<project-id>/<pair-id>-<agent-id>.md` in the app's data folder
  ([[data-on-disk]]).
- `src/main/sessions/claude.ts`: turns the start options into flags:
  `--append-system-prompt-file` for the brief, `--plugin-dir` for the app's
  skills and again for the repo skills plugin,
  `--allowed-tools`, `--model`, `--effort`, `--resume`, and `--settings` for
  the edit guard (`editGuard`).
- `src/main/events/command.ts`: `guardCommandLine`, the edit guard's
  command line ([[edit-guard]]).
- Tests: `src/main/pairs/service.test.ts`, such as `PairService: the review`
  and `PairService: the after step (#217)`.

## How it works

**The brief.** `writeAgentBrief` fills in the role's brief with:

- The team's own values (`teamValues`: `{{status}}`, #210), then the caller's
  values over them ([[team-brief-values]]).
- The skills the role uses in this project as they are now (`chooseSkills`,
  #196).
- The wiki indexes (#214): the issue's repo in the team's checkout, the
  project's other repos in their own folders. An agent at the before step has
  no checkout and reads the repo's own folder.
- The sign-off (#215), only in a team with a role at the after step:
  `chooseSignOff` gives a role at review its sign-off in the verdict, a role at
  build a sign-off comment, and every other step none.
- Last, its naming part (#532), from `writeNamedBrief`: the chat-name
  command for its own name file, and to name its own part of the work, not
  the issue ([[chat-name-command]]).

**The start.** `startSession` starts the session named
`agent.sessionName` in the project's base folder, with the agent's brief
file, the skills folder, the agent's model and effort, and these tools with
no prompt: the report command, reading the team's messages folder (#209),
the request command for a role at the lead step (#208) and for a question
librarian (#220), the status command for a role whose brief uses
`{{status}}` (#210), and the chat-name command for an agent with a
`nameKey` (#532). While `project.settings.keepInCheckout` is on, it also
gives the edit guard (#300), with the team's event log, the agent's id and
the team's checkout, `record.slot?.path`, which a team that clarifies does
not have ([[edit-guard]]). The setting is read here, at each start.
For a project role whose repo is not the base folder, it first writes the
repo skills plugin next to the brief, linked to the repo's own folder and
never the team's checkout, and passes it too (#538, [[skills]]).

**The save.** `saveSession` reads the record again
(`store.get(record.id) ?? record`) and changes only that agent, so nothing
saved while the session started is lost.

**Start and save, once the brief is written.** `launch` takes the start
time, works out the model and effort with `startsOn` in
`src/main/pairs/assignment.ts`, starts the session on them with
`startSession` and `{ kickoff }`, and saves it with them with
`saveSession`. `startsOn` gives the agent's own model and effort, except at
the first start of an agent whose role the taskmaster chose for: then the
choice under the project's setting as it is now ([[lead-choice]]). Since
every new conversation goes through `launch`, that is the one place a
choice is applied. It takes the time after the brief is
written and before the session starts, not after: the rules that read
`startedAt` count from it ([[team-agent-starts]]). `fromBrief`, `planner`
and `questionLibrarian` end with it, and so every start of a new
conversation, Start's and Clarify's included (#408): `startPair` and
`startClarify` call `fromBrief` and `planner` and keep no copy of the brief or
the start. Only `resumeOnModel` does not use it: it resumes the conversation
the agent holds, or with none starts without one and with no first prompt
(#573, [[restart-on-model]]), and saves the model and effort too, with the
time taken after the session starts. `restartAgentOnModel` in `PairService`
calls it.

## Decisions

- 2026-12-15 (#250): each part of a start is one method, `writeAgentBrief`,
  `startSession` and `saveSession` (named `startAgentSession` and
  `saveAgentSession` in `PairService` until #408), so a new start option for team
  agents or a new place for briefs is one change. Ruled out: the seven copies
  of the start it replaced, which had to change together.
- 2026-12-15 (#250): writing the brief is its own method, not part of
  `startSession` as the issue proposed. Restart on another model resumes
  with the brief written at start and writes none. Ruled out: one method that
  writes and starts, which would have needed a "no brief when resuming" flag.
- 2026-12-15 (#250): `saveSession` takes the session and start time plus
  an optional model and effort, merged into the agent, so restart on another
  model keeps its one `store.put`. Ruled out: the issue's signature with only
  the session and the time.
- 2026-12-17 (#366): starting a new conversation for an agent whose brief is
  written, and keeping it with its start time, is one method, `launch`, so
  how a session starts is read in one place and the later move of the starts
  out of `PairService` (#408) is a clean move. Ruled out: the three copies
  of the start and save it replaced, in `questionLibrarian`, `fromBrief` and
  `planner`.
- 2026-12-17 (#366): `launch` takes the start time itself, just before the
  session starts, so it needs no time parameter. Before, each start took it
  at its top, before the brief was written. Nothing reads the time of the
  brief, and `planning-started` keeps its own stamp. Ruled out: passing the
  time in, which would have changed the signature the issue gave.
- 2026-12-18 (#408): how a team agent's session starts is a module of its
  own, `TeamAgentStarts` in `src/main/pairs/agent-start.ts`, built with the
  options it reads, not eleven methods of `PairService` (#250, #366, #429).
  `startPair` and `startClarify` call `fromBrief` and `planner` instead of
  keeping a copy of the context, the brief and the start, so every start of a
  new conversation goes through `launch`. `fromBrief` takes the team as
  `AgentTeam`, which `agentTeam(state)` works out from a `TeamState`, because
  `startPair` has none yet; building a fake `TeamState` for it was ruled out.
  Start passes `review: { kind: 'comment' }`, which is never read, since it
  never starts a reviewer. The cost is that Start and Clarify now take
  `startedAt` just before the session starts, as every other start does
  (#366), not just after. The rules that read `startedAt` only compare it
  with later events. Ruled out: reshaping the long positional parameter lists
  in the same move.

## Gotchas

- Restart on another model passes the brief file written when the agent was
  started, since a brief is not part of the conversation
  ([[claude-code-models-and-effort]]).
  A change to the role, the project's skills or the wikis since then does not
  reach it. When the file is gone it refuses with "Its brief is missing."
- The values are merged with the team's own first, so a caller's value of the
  same name wins.
- Each start looks up its role by name in the project's roles, the
  library's then its project roles ([[roles]]), as they are at that call, so
  a project role the taskmaster picked for a step is found (#222).
- Every agent of a team starts in the project's base folder, whatever its
  step: `startSession` passes `project.baseFolder`. A worker's checkout
  reaches it through its brief, which says where to work, and, while the
  project keeps agents in their checkout, through the edit guard, which
  refuses its edits outside the checkout ([[edit-guard]]). Its shell
  commands are not guarded.

## Known debt

- 2026-12-15 (#284): `writeAgentBrief` takes eight positional parameters,
  with `pairId` and `agentId` as two adjacent strings the compiler cannot tell
  apart. It takes the whole `project` only for `project.settings`, and
  `startSession` takes it only for `project.baseFolder` and, since #300,
  `project.settings`.
- 2026-12-15 (#284): `restartAgentOnModel` in `PairService` works out the
  brief file's path to check that it exists, and `startSession` works out the
  same path again.
  Both use `paths.briefFile`, so they cannot drift apart today.
- 2026-12-15 (#313): in `signOffParagraph`, the reviewer's bullet on the
  checks for a head the librarian pushed says the worker's word on the head
  before a push of only the docs still holds. After the librarian's own merge
  of the default branch, the word that holds is the librarian's. A reader
  can work it out.
- 2026-12-17 (#429, #408): `launch` takes seven positional parameters, as
  the issue gave it, like `writeAgentBrief` (#284), and `fromBrief` nine.
  #408 moved the starts into `TeamAgentStarts` and kept the lists, a move and
  not a reshape. One start object would be the natural next step.
- 2026-12-18 (#481): `src/main/pairs/agent-start.ts` declares its own
  `type AgentRecord = PairRecord['agents'][number]`, while
  `src/main/pairs/record.ts` exports `AgentRecord`, the same type. Importing
  it would leave one name for one thing.
- 2026-12-18 (#481): `startPair` saves the record again after each
  `fromBrief` (`save({ agents: (store.get(pairId) ?? record).agents })`), only
  to bring its local `record` up to date, so the store is written twice per
  agent. Harmless.
