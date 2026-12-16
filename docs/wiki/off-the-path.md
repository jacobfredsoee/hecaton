---
title: Off the path
summary: How an agent started for a question is kept off the issue's path, with no step from `agentStep` and no turn from `forQuestion`, and the other places that read its `question`.
updated: 2026-12-16
---

## What it does

An agent started for a question (#220), a question librarian
([[glossary]]), is on the team's record but at no step of the issue's path.
It works in the base folder, changes no files and answers one question, so
it must never be taken for the agent at a step of its role, such as the
librarian at the after step. Two facts keep it off the path: it has no
step, from `agentStep`, and `forQuestion`, which keeps it out of the turns.
A few other places read its `question` field for a purpose of their own.

How it is started, how its answer comes back and when the app stops it are
on [[asking-a-librarian]].

## Where the code is

- `src/main/pairs/record.ts`: `agentStep`, an agent's step on the path, and
  the agent's `question` in its schema.
- `src/main/pairs/service.ts`, on `PairService`: `agentFacts`, which calls
  `agentStep` and sets `forQuestion`; `updateStuck`, which reads
  `forQuestion`; and the readers of `question` that find no step:
  `startQuestionLibrarian` (the question's file), `restartAgent`'s branch
  for a question librarian, `startFromBrief` (the roles that sign off) and
  `allowedTools`.
- `src/main/pairs/team.ts`: `TeamAgentFacts.step` and
  `TeamAgentFacts.forQuestion`, and `inTurns` in `decideTeam`.
- `src/main/pairs/events.ts`: `PairEventFollower`, which calls `agentStep`.
- `src/main/index.ts`: `pairSource`, the team as the agents pane and the
  status file have it, which calls `agentStep`.
- `src/main/sessions/agents.ts`: `inPathOrder`, which lists an agent with no
  step last.
- Tests: the `agentStep (#330)` block in `src/main/pairs/record.test.ts`,
  and the #220 cases listed on [[asking-a-librarian]].

## How it works

**No step.** One pure function holds the rule (#330):
`agentStep(agent, roleStep)` is null for an agent with `question`, and else
`roleStep(agent.role)`. The three places that turn an agent on the record
into its step call it, each with its own way of reading a role's step:

- `agentFacts`, with the role facts it already found by name: the step
  that `decideTeam`, the requests and the gates read.
- `PairEventFollower`, with its `step` option: the step a report is checked
  against.
- `pairSource`, with `step`: the step on the pair that the window, the
  needs and the status file read ([[status-command]]).

With no step, a question librarian is handed no push, verdict or fix, is
listed last under the issue (`inPathOrder`), and a report only a step may
make, such as `filing`, is rejected from it. The after step's code (#219),
`mergeHold` in `hold.ts`, `afterStepCall` and the after step's request
rules, reads agents by step, so it never takes a question librarian for the
librarian at the after step.

**No turn.** `agentFacts` also sets `forQuestion`. `decideTeam` leaves an
agent with it out of `inTurns`, the agents that take turns in the team's
checkout, so one at work holds no hand-off, fix or step back. `updateStuck`
leaves it out of its check that every started agent is idle, since the app
stops it once it is done.

**The other readers of `question`.** Each decides something other than a
step, so each reads `question` itself:

- `startQuestionLibrarian` reads the file that holds the question, for its
  brief and first prompt.
- `restartAgent` starts a removed question librarian again on its question
  ([[team-agent-starts]]).
- `startFromBrief` leaves question librarians out of the team's roles that
  `signOff` reads, so the role of a question librarian does not count as a
  role at the after step, which decides whether a brief asks for a sign-off
  (#215).
- `allowedTools` gives a question librarian the request command, as it
  gives the lead.

## Decisions

- 2026-12-16 (#330): the rule that an agent started for a question is at
  no step is written once, in `agentStep`, and the three step readers call
  it, so the next kind of agent outside the path is added in one place. It
  takes the caller's way of reading a role's step, not a flag, so
  `agentFacts` does not look the role up again. Ruled out: three copies of
  `agent.question === undefined`, which had to change together; and
  `agentStep` for the other readers of `question`, which find no step but
  decide something else.

## Gotchas

- Code that turns an agent on a team's record into its step calls
  `agentStep`, never its role's step alone, or a question librarian gets the
  step of its role, such as the librarian's after step.
- No step is not the same as no turn: `inTurns` reads `forQuestion`, not
  the step. Only the `agentStep (#330)` block in
  `src/main/pairs/record.test.ts` checks on its own that a question
  librarian has no step: in the tests of `decideTeam`, `forQuestion` keeps
  it out of the turns either way.

## Known debt

- 2026-12-16 (#346): in `agentFacts` in `src/main/pairs/service.ts`, the
  comment "A librarian started for a question is at no step of the path
  (#220)." still sits above the `forQuestion` flag, though the no-step rule
  is now in `agentStep`. It could say what the flag is for: keeping the agent
  out of the turns.
