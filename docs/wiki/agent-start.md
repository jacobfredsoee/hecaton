---
title: Starting a team's agent
summary: How PairService writes a team agent's brief, starts its session and keeps it on the agent, and where the brief's values from the team's record are built.
updated: 2026-12-16
---

## What it does

Each agent of a team runs in a Claude Code session that the app starts. The
agent is first made in the team's record ([[new-team-agent]]). Then the
role's brief, filled in for this team, is written to the agent's brief file.
The session is started with that file, the skills folder, the agent's model
and effort, and the tools it runs with no prompt, and the new session is kept
on the agent in the team's record.

Each of these three parts is one method of `PairService` (#250). A new start
option for team agents, or a new place for briefs, is one change there. The
values of the brief of an agent at build, lead, review or after in a running
team are built from the team's record in one method too, `startFromBrief`
(#283). A planner's are built in `startPlannerSession`. Which method starts
an agent when, with which first prompt, is on [[team-agent-starts]].

What a brief says, and each of its values, are in
[`docs/design.md`](../design.md), section 13, until #272 moves them to a page
of their own.

An agent you start from the agent bar with a role (#201) is not in a team.
`AgentService` in `src/main/sessions/agents.ts` writes its brief (`barBrief`)
and starts it. The two paths share `chooseSkills` and `roleStartOptions`.

A question librarian (#220) is in a team, but its brief is the bar brief
said for its question (`questionBrief` in `src/main/roles/bar-brief.ts`),
written by `startQuestionLibrarian`, not `writeAgentBrief`. Its session is
started with `startAgentSession` and saved with `saveAgentSession`, as any
team agent's ([[asking-a-librarian]]).

## Where the code is

- `src/main/pairs/service.ts`, on `PairService`:
  - `startFromBrief(projectId, project, record, agent, roleFile, store, state, pr, kickoff)`
    builds the brief's values from the team's record by the agent's step,
    then writes the brief, starts the session and saves it.
  - `writeAgentBrief(projectId, project, pairId, agentId, roleFile, values, wiki, signOff?)`
    renders the role's brief and writes it to the agent's brief file.
  - `startAgentSession(projectId, project, pairId, agent, roleFile, start)`
    calls `runner.start` and returns the new session's id. `start` is
    `{ kickoff }` for a new conversation or `{ resume }` for an old one.
  - `saveAgentSession(store, record, agentId, session)` puts the session id,
    the start time and, when they changed, the model and effort on the agent.
  - What they read: `teamValues` (the team's own values), `wikiIndexes`,
    `signOff` and `allowedTools`.
- `src/main/roles/builtin.ts`: `workerValues`, `plannerValues`,
  `reviewerValues`, `librarianValues` and `leadValues`, the values of each
  step, and `writeBrief`. `src/main/roles/render.ts`: `renderBrief`, and
  `signOffParagraph`, the Sign-off section. `src/main/roles/model.ts`:
  `chooseSkills`. `src/main/roles/sign-off.ts`: `chooseSignOff`.
- `src/main/roles/skills.ts`: `roleStartOptions`, the brief file, skills
  folder, model and effort as start options.
- `src/main/platform/paths.ts`: `briefFile(projectId, pairId, agentId)`,
  `briefs/<project-id>/<pair-id>-<agent-id>.md` in the app's data folder
  ([[data-on-disk]]).
- `src/main/sessions/claude.ts`: turns the start options into flags:
  `--append-system-prompt-file` for the brief, `--plugin-dir` for the skills,
  `--allowed-tools`, `--model`, `--effort`, `--resume`.
- Tests: `src/main/pairs/service.test.ts`, such as `PairService: the review`
  and `PairService: the after step (#217)`, and the snapshots of the
  built-in briefs in `src/main/roles/__snapshots__/builtin.test.ts.snap`.

## How it works

**The values from the team's record.** `startFromBrief` builds the context
every team agent's brief shares from the team's record: the issue, the repo,
the checkout, the branch, the report line, the messages folder, the rounds
and `planning`. Then it adds the values of the agent's step:

- at review, `reviewerValues` with the pull request and how to post the
  verdict, from `state.review` ([[approval]]);
- at after, `librarianValues` with the pull request, whether a role at review
  reviews its push, the event log, the wiki folder in the checkout, and
  `{{answers}}` (#219), which `answersSentence` words from the shared
  context's `lead` and `messages`: where the answers to the team's
  questions are, and in a led team that a question asked of a librarian
  (#220) is a file of its own, with its answer in a later file;
- at lead, `leadValues` (#211): the issue, its repo, the report and
  request (#208) command lines, and the team's messages folder, where a
  librarian's answer to it is saved (#220). It has no checkout, branch or
  rounds: it works in the base folder and reads where the issue stands with
  `{{status}}`, from the team's own values;
- at build, `workerValues`, with whether a role at review reviews.

An agent at the before step goes to `startPlannerSession` instead, which
builds the planner's values from the record itself: its brief is for an
issue and it reads the repo's own folder (#207). A planning round
(`startPlanning`) and Restart of a Clarify planner (`restartPlanner`) call
`startPlannerSession` directly. `startFromBrief` refuses a team with no
checkout, and a step at review or after with no pull request.

**The brief.** `writeAgentBrief` fills in the role's brief with:

- The team's own values (`teamValues`: `{{status}}`, #210), then the caller's
  values over them.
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
the request command for a role at the lead step (#208) and for a question
librarian (#220), and the status command for a role whose brief uses
`{{status}}` (#210).

**The save.** `saveAgentSession` reads the record again
(`store.get(record.id) ?? record`) and changes only that agent, so nothing
saved while the session started is lost. `startFromBrief` takes the start
time before it starts the session, not after. `startPair` and `startClarify`
keep their own `save` instead: they update the record they are building.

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
- 2026-12-15 (#211): the role that leads the issue has values of its own,
  `leadValues`, not the worker's with `{{request}}` added: it has no
  checkout or branch of its own to work in, and reads where the issue stands
  with the status command. Its first prompt, and the one after its session
  was removed, are its own too, since `restartKickoff` speaks of the branch
  and the pull request.

## Gotchas

- Restart on another model passes the brief file written when the agent was
  started, since a brief is not part of the conversation
  ([[claude-code-models-and-effort]]).
  A change to the role, the project's skills or the wikis since then does not
  reach it. When the file is gone it refuses with "Its brief is missing."
- The values are merged with the team's own first, so a caller's value of the
  same name wins.
- `planning` in the brief is `state.beforeStepOn` in `startFromBrief`, and
  `clarifyRole(roles, rolesOn) !== null` in `startPair`. They mean the same:
  `teamState` works out `beforeStepOn` that way.
- Each start looks up its role by name in the [[roles]] library, as it is at
  that call.
- Every agent of a team starts in the project's base folder, whatever its
  step: `startAgentSession` passes `project.baseFolder`. A worker's checkout
  reaches it only through its brief, which says where to work.

## Known debt

- 2026-12-15 (#284): `writeAgentBrief` takes eight positional parameters,
  with `pairId` and `agentId` as two adjacent strings the compiler cannot tell
  apart. It takes the whole `project` only for `project.settings`, and
  `startAgentSession` takes it only for `project.baseFolder`.
- 2026-12-15 (#284): `restartAgentOnModel` works out the brief file's path to
  check that it exists, and `startAgentSession` works out the same path again.
  Both use `paths.briefFile`, so they cannot drift apart today.
- 2026-12-15 (#308): the context of a team agent's brief (issue, repo,
  checkout, branch, report line, messages, rounds, planning) is written out in
  two places in `src/main/pairs/service.ts`: `startFromBrief`, and
  `startPair`, which builds it from the issue and slot it is starting. Two
  copies are fine; a third goes to a `tech-debt` issue.
- 2026-12-15 (#313): in `signOffParagraph`, the reviewer's bullet on the
  checks for a head the librarian pushed says the worker's word on the head
  before a push of only the docs still holds. After the librarian's own merge
  of the default branch, the word that holds is the librarian's. A reader
  can work it out.
