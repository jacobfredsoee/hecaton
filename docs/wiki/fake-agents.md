---
title: Fake agents
summary: How the fake `claude` plays a team's agents in the end-to-end tests from a script, the record it keeps of each request they ran, and `script`, `requests` and `typedByRole`, with which a spec writes the script and reads back what happened.
updated: 2026-12-16
---

## What it does

An end-to-end test that runs a team cannot start real agents, so the fake
`claude` plays them. The spec writes a script, and each of its script steps
([[glossary]]) makes one role report and make requests with the real commands
from its brief, the way an agent would. The spec then reads back what the app
typed into each role and what each request printed. So `e2e/flow.spec.ts`
runs the whole flow, from adding a project to a cleaned-up merge
([[end-to-end-tests]]).

## Where the code is

- `test/fakes/fake-program.cjs`: the fake programs ([[testing]]). The script
  and the requests file are described at its top. `runRequests` runs a
  step's requests and writes their records.
- `e2e/fix-setup.ts`, the helpers for a team the fake plays (the rest of the
  file is on [[end-to-end-helpers]]):
  - `Step`: one script step, for one of the five roles of a team.
  - `script(scenario, steps)`: writes the script, `claude-script.json`, from
    `Step`s. A step can play the taskmaster and make requests, an answer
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
dashes, once a `-q<n>` at the end is taken off (#220): `...-worker` plays
`worker`, and a question librarian's `...-librarian-q1` plays `librarian`.
A chat's `...-chat-<n>` plays `chat`, and its step can have it name itself
with the real chat-name command from its brief (#144). Steps that match the
same typed text run in order, the first not yet run first, so a role can act
differently on the same line the second time. The steps that ran are kept in
`claude-script-done.json`.

**Reports and requests.** A step's reports run with the real report command
from the session's own brief, and its requests after them with the real
request command next to it (#208). The fake finds the report command as the
first line of the brief that matches `node … --token …`, and the request
command as that line with `report.cjs` swapped for `request.cjs`. A request
is its arguments, or `{ args, stdin }` to pass text on standard input, as an
answer is passed (#209). Each request waits for the app's answer, so they run
one after another in the background, as in a real background session, and
the session finishes its turn once they are done.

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

## Gotchas

- `requests`'s type is not checked: `JSON.parse` returns whatever the fake
  wrote. A type narrower than the record does not narrow it, and a `toEqual`
  on whole records still compares every field. The old copies declared
  `args`, `status` and `stdout`, while `answer` and `requests` compared `id`
  and `stderr` too. When `runRequests` changes what it records, change the
  type with it.
- `typedByRole` takes the last part of the session's name as it is. It does
  not take off a `-q<n>` as the fake `claude` does, so a line typed into a
  question librarian, `...-librarian-q1`, would come back with the role
  `q1` ([[asking-a-librarian]]). The app types nothing into one today.
- `fix-setup.ts`'s `Step` takes the five roles of a team, not `chat`, and
  has no `chatName`, so a chat's step cannot be written with `script` yet:
  `e2e/chat-name.spec.ts` writes it inline (#339).

## Known debt

- 2026-12-16 (#338): five specs write `claude-script.json` themselves, each
  with its own `Step`, although `fix-setup.ts` exports `script`:
  `e2e/flow.spec.ts`, `e2e/taskmaster.spec.ts`, `e2e/requests.spec.ts`,
  `e2e/clarify.spec.ts`, and `e2e/chat-name.spec.ts` inline, for one chat
  step. Filed as #339, labelled `tech-debt`.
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
