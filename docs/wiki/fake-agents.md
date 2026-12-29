---
title: Fake agents
summary: How the fake `claude` plays a team's agents, an agent from the agent bar and a chat in the end-to-end tests from a script, a chat that starts idle, how a spec gives it a conversation and how it stops it, a typed line with no step for it, a team agent shown working once its step is done, the record it keeps of each request they ran, and `script`, `requests` and `typedByRole`, with which a spec writes the script and reads back what happened.
updated: 2026-12-29
---

## What it does

An end-to-end test that runs a team cannot start real agents, so the fake
`claude` plays them. The spec writes a script, and each of its script steps
([[glossary]]) makes one role report and make requests with the real commands
from its brief, the way an agent would. The spec then reads back what the app
typed into each role and what each request printed. So `e2e/flow.spec.ts`
runs the whole flow, from adding a project to a cleaned-up merge
([[end-to-end-tests]]). A spec that makes an agent report by hand instead,
with no script step, does it with `firstTeam` ([[first-team]]).

## Where the code is

- `test/fakes/fake-agents.cjs`: the scripted agents the fake `claude` plays
  ([[testing]]). The script and the requests file are described at its top.
  `runScript` runs the steps and `runRequests` runs a step's requests and
  writes their records. The fake `claude` itself is
  `test/fakes/fake-claude.cjs`.
- `e2e/fix-setup.ts`, the helpers for a team, or a chat, the fake plays (the
  rest of the file is on [[fake-gh-helpers]] and [[first-team]]):
  - `Step`: one script step, for one of the five roles of a team, a
    project role a team runs (#222), or a chat, the role `chat`. Any step can name its session with `chatName`
    (#339, #532).
  - `script(scenario, steps)`: writes the script, `claude-script.json`, from
    `Step`s. It is the only code in `e2e/` and `test/` that writes the file
    (#339). A step can play the taskmaster and make requests, an answer
    with its text on standard input among them (#213).
  - `requests(scenario)`: reads `claude-requests.jsonl`, one request record
    per request the fake agents ran, in the order they ran, or none before
    the first (#331).
  - `typedByRole(scenario)`: every line typed into the team's sessions, in
    order, as `[role, line]`, the role being the last part of the session's
    name (#320). It reads `scenario.typed()` (`test/helpers/fakes.ts`).

## How it works

**The script.** `claude-script.json` in the scenario folder is a list of
script steps, each for a role. A step runs when a session whose name ends in
that role starts (`on: 'start'`), or when a line containing its `on` text is
typed into one. A session's role is the last word of its name, after the
dashes, once a `-q<n>` or a `-<n>` at the end is taken off (#220, #532):
`...-worker` plays `worker`, a question librarian's `...-librarian-q1` plays
`librarian`, and an agent from the agent bar, `...-reviewer-1`, plays
`reviewer`. A chat's `...-chat-<n>` plays `chat`. A step with `chatName`
names its session with the real chat-name command from its brief (#144,
#532), which every session the app starts has. A chat's step does nothing
else, since a chat's brief has no report or request command (Known debt).
No spec scripts both a team's role and an agent from the bar of the same
role, so an agent from the bar never takes a team's step. Steps that match the
same typed text run in order, the first not yet run first, so a role can act
differently on the same line the second time. The steps that ran are kept in
`claude-script-done.json`.

**A chat starts idle.** A chat from the agent bar (`newChat`) starts with
no prompt, and `test/fakes/fake-claude.cjs` starts a session with no prompt
idle, as Claude Code does ([[claude-code-sessions]]). So its badge says
"idle" right after `newChat`, with no script step, as `e2e/agents.spec.ts`
and `e2e/chat-name.spec.ts` check. A line typed into it makes it busy and
runs the steps for that line. A talk and a team's agent start with a
prompt, so they start busy and run their `start` steps. With no `start`
step for its role, a team's agent stays busy until the spec changes its
session with `scenario.updateSession`, which is how `e2e/recover.spec.ts`
holds a hand-off on a busy session (#517, [[busy-hand-offs]]). A chat
that starts idle has no transcript until a line is typed into it, as in
Claude Code, so **Model and effort** restarts it with no conversation to
resume; a spec that needs one, as `e2e/models.spec.ts` does, gives it one
with `scenario.converse` ([[restart-on-model]]). A spec stops
a chat as you do, with `stopAgent` ([[end-to-end-helpers]]). The fake's `stop` takes
the session's status away, so the app lists it stopped and the chat moves
to Done, "Done (1)".

**Reports and requests.** A step's reports run with the real report command
from the session's own brief, and its requests after them with the real
request command next to it (#208). The fake finds the report command as the
first line of the brief that matches `node … --token …`, and the request
command as that line with `report.cjs` swapped for `request.cjs`. A request
is its arguments, or `{ args, stdin }` to pass text on standard input, as an
answer is passed (#209). Each request waits for the app's answer, so they run
one after another in the background, as in a real background session, and
the session finishes its turn once they are done.

**A step that reports nothing** writes `reports: []`, since `Step` keeps
`reports` required. The fake runs reports only when the list is not empty
(`runScript` in `test/fakes/fake-agents.cjs`), so `reports: []` runs as no
`reports` did: with no requests either, the session finishes its turn at
once. Most specs that play a team have such a step, and a chat's step that
only names itself is one too. A typed line turns its session busy, as in a
real one, and only a step ends the turn (`endTurn`), so a session typed a
line with no step for it stays busy, and the app types nothing more into it.

**The request record.** For each request, `runRequests` appends one line of
JSON to `claude-requests.jsonl` in the scenario folder:

| Field | What |
| --- | --- |
| `id` | The id of the session that ran it |
| `args` | Its arguments, without the command |
| `status` | The request command's exit code (`main` in `src/cli/request.ts`): `0` when the app carried it out, or gave no answer within 15 seconds (`REQUEST_WAIT_MS`), and `stdout` then says `No answer from the app in 15 seconds. ...`, or with `--help`, which prints the usage; `1` when the app refused it, such as `Refused: Only the role that leads the issue can make a request.`, or the log could not be written or its folder is missing; `2` with no arguments or on a mistake of shape ([[agent-commands]]). So `0` alone does not say the app carried it out: compare `stdout` too |
| `stdout` | What it printed: the app's answer, such as `Done: skipped the before step.` |
| `stderr` | What it printed on standard error |

**A spec that plays a team** writes the script with `script` before Start,
as a spec that plays a chat does, and never writes the file itself. It types
its steps as `Step`, which `npm run typecheck` checks ([[testing]]). It
checks the hand-offs ([[glossary]]) the app typed with `typedByRole`, such as
`['worker', 'The reviewer posted a verdict on PR #12. Read it and continue.']`,
and polls `requests`, since the requests run in the background:
`expect.poll(() => requests(scenario), SLOW).toEqual([...])`.

**Fields are left out at the call.** `typedByRole` takes no flag, and
`requests` returns the whole record. A spec that compares less picks it at
the call:

- `appLines` in `e2e/round-limit.spec.ts` and in `e2e/taskmaster.spec.ts`
  are each `typedByRole(scenario).filter(([role]) => role !== 'planner')`,
  since the planner's lines are what you typed.
- `e2e/ask-librarian.spec.ts` maps each record to `[args, stdout]`.
- `e2e/taskmaster.spec.ts` has `printed(scenario)`, which keeps `args`,
  `status` and `stdout` of each record, as its polls compare whole objects
  with `toEqual`. It reads no file of its own.
- `e2e/answer.spec.ts` and `e2e/requests.spec.ts` compare the whole record,
  with `id: expect.any(String)`.

## Decisions

- 2026-12-16 (#320): the lines typed into a team's sessions are paired with
  their role in one place, `typedByRole` in `e2e/fix-setup.ts`, next to
  `script`, which the specs that play a team already import. It keeps the
  `?? ''` that two of the copies had, so it returns `[string, string][]`.
  Ruled out: the six copies in `fixes`, `flow`, `round-limit` and
  `taskmaster`, which had to change together when a session's name or what
  `typed()` records changed; a flag to leave out the planner, which the
  call does with a filter; and folding in the lines paired with the full
  session name, or `sessions()` by role, which are not the same mapping.
- 2026-12-16 (#331): what the fake agents' requests printed is read in one
  place, `requests` in `e2e/fix-setup.ts`, next to `script`, which writes the
  script those requests come from. It returns the whole request record, typed
  as such, and a spec that compares less picks its fields at the call. Ruled
  out: the four copies in `answer`, `requests`, `taskmaster` and
  `ask-librarian`, which had to change together whenever `runRequests`
  changed what it records; the three-field type the copies declared, which
  was narrower than what they returned; and the same `.map` in each of
  `taskmaster`'s four polls, which has one `printed` instead.
- 2026-12-16 (#339): the script is written in one place, `script` in
  `e2e/fix-setup.ts`, with one `Step` for every role, the chat included:
  its `role` is the union of the five roles of a team and `chat`, and
  `chatName` is optional on any step, as the fake reads one shape. So a
  change to the file's name or to what a step holds is made once.
  `reports` stays required, and a step that reports nothing writes
  `reports: []`. Ruled out: the copies in `flow`, `taskmaster`, `requests`
  and `clarify`, each with its own `Step` and `script`, three of them typing
  `role` as any `string`, and the inline write in `chat-name`, which all had
  to change together; a second type for a chat's step, more type code than
  the one shape needs; and making `reports` optional, which would loosen
  every team step to save one `[]`.

## Gotchas

- With `HECATON_E2E_STUCK_MS` set, an agent at build, review or after whose
  step reports nothing after a hand-off (but an approving verdict) or a
  report of work is typed the continue line once the wait passes
  ([[interrupted-agents]]). A step that means "it stops" reports `waiting`,
  as the worker's after the verdict in `e2e/stuck.spec.ts` does.
- **A team agent is idle once its step is done:** the step ends its turn
  (`endTurn` in `test/fakes/fake-agents.cjs`), and after a report of work,
  such as `implementing`, its badge says "interrupted"
  ([[interrupted-agents]]). To show it working, wait until its session is
  idle, then call
  `scenario.updateSession(id, { status: 'busy', state: 'working' })`, as
  `e2e/window.screenshot.ts` does ([[screenshots]]). Set busy before the
  step has ended, and the step's own end makes it idle again.
- A role in a script must have no dash in its name. The fake reads a
  session's role from the last word after the dashes, so a project role
  named `game-dev`, whose session ends in `-game-dev`, would play `dev`.
  That is why `e2e/project-roles.spec.ts` picks a role named `gamedev`
  (#222, [[lead-pick]]).
- `requests`'s type is not checked: `JSON.parse` returns whatever the fake
  wrote. A type narrower than the record does not narrow it, and a `toEqual`
  on whole records still compares every field. The old copies declared
  `args`, `status` and `stdout`, while `answer` and `requests` compared `id`
  and `stderr` too. When `runRequests` changes what it records, change the
  type with it.
- `typedByRole` takes the last part of the session's name as it is. It does
  not take off a `-q<n>` or a `-<n>` as the fake `claude` does, so a line
  typed into a question librarian, `...-librarian-q1`, would come back with
  the role `q1` ([[asking-a-librarian]]), and one typed into an agent from
  the bar, `...-reviewer-1`, with the role `1`. The app types nothing into
  either today.

## Known debt

- 2026-12-18 (#479): the header of `test/fakes/fake-agents.cjs` keeps the
  old file's wrap: a short line, "the app's answer, which the app gives",
  in the paragraph on `requests`.
- 2026-12-16 (#350): `Step` is looser than what the fake can run. With one
  `Step` for every role, the type lets a chat's step carry reports or
  `requests`, which no spec writes. The fake would fail such a step with
  `No command like ... in <brief>` (`commandFromBrief` in
  `test/fakes/fake-agents.cjs`), because a chat's brief (`chatBrief` in
  `src/main/sessions/chat-names.ts`) has no report or request command. A
  team step's `chatName` runs since #532, as every team agent's brief has
  the chat-name command.
- 2026-12-16 (#338): `typed()` is paired with the session's full name, not
  its role, in four places: `typedByApp` (below), and inline polls in
  `e2e/sign-off.spec.ts` and `e2e/review.spec.ts`. A plain pick of two
  fields, not the role mapping, so it was let go.
- 2026-12-16 (#338): `appLines` in `e2e/round-limit.spec.ts` and
  `e2e/taskmaster.spec.ts` are the same one line. Two copies, fine, and the
  issue asked for the filter at the call.
- 2026-12-16 (#338): `e2e/fixes.spec.ts` keeps
  `const lines = () => typedByRole(scenario)` in two tests, only a wrapper.
  It could pass `() => typedByRole(scenario)` to the poll, as
  `e2e/flow.spec.ts` does. Taste.
- 2026-12-16 (#332): `typedByApp`, the lines the app typed less your own,
  is written in both `e2e/questions.spec.ts` and `e2e/ask-librarian.spec.ts`.
  Two copies, fine for now.
- 2026-12-16 (#347): `requests` types `status` as a `number`, but
  `spawnSync` in `runRequests` gives `null` when a request is killed by a
  signal. The old copies had the same type, and no test kills a request.
- 2026-12-16 (#347): the pull request's body says `e2e/answer.spec.ts`
  imports `Step` and `script`. It imports only `script`, as it never names
  the type. Only the wording is off; the code is right.
