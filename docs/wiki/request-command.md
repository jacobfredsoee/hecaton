---
title: The request command
summary: How the taskmaster, or a question librarian, runs the request command, `hecaton-request`, its forms, what it checks before it writes, the request line, the app's two answer lines, what it prints and how long it waits.
updated: 2027-01-01
---

## What it does

The agent that leads a team, the role at step `lead` ([[taskmaster]]), asks
the app for something with the request command (#208, decision 24, see
[[decisions]]): to start or skip a step of the path, to give another agent
its answer (#209), to ask a librarian a question (#220), to choose the
model and effort of the agent at a step (#432), or to pick the role that
runs a step (#222). A question
librarian uses it for its one answer. The command appends one request line
to the team's event log ([[event-log]]), waits for the app's answer in the
same log, and prints it.

This page is the command. The rules by which the app accepts or refuses a
request, and what it does with one, are on [[requests]]. The `answer` form
is on [[answers]], the `ask-librarian` form on [[asking-a-librarian]], the
`choose` form on [[lead-choice]], and the `pick` form on [[lead-pick]].
Its opening is shared with the other agent commands ([[agent-commands]]),
and so are its build and the way its allow rule is written
([[building-agent-commands]]).

## Where the code is

- `src/cli/request.ts`: `main`, which appends the request line with
  `appendLine` from `src/cli/command.ts` ([[agent-commands]]) and then
  waits, with `readStandardInput` and `readFrom`.
- `src/cli/request-args.ts`: `REQUEST_USAGE` and `parseRequestArgs`, with
  `readFlags` from `src/cli/command.ts` ([[agent-commands]]) and
  `checkIdentity` from `src/cli/report-args.ts` ([[report-command]]),
  `checkChoice` for a choice, and the `pick` case for a pick.
- `src/cli/request-answer.ts`: `findAnswer`, `waitForAnswer`,
  `REQUEST_WAIT_MS` and `REQUEST_POLL_MS`.
- `src/shared/events.ts`: `REQUEST_KINDS`, `REQUEST_STEPS`, `requestSource`
  and `requestAnswerText`, which the command and the app share.
- `src/main/pairs/requests.ts`: `requestDone`, the details of the app's
  `request-done`. `src/main/pairs/service.ts`, on `PairService`:
  `answerRequests`, which writes each answer.
- `src/main/events/command.ts`: `requestCommandLine` and `requestAllowRule`.
  `src/main/roles/builtin.ts`: `leadValues`, which gives it to the brief as
  `{{request}}`.
- Tests: `src/cli/request-args.test.ts`, `src/cli/request-answer.test.ts`,
  `test/request-cli.test.ts`, and `e2e/answer.spec.ts`, whose worker runs
  it from its brief and is refused ([[end-to-end-specs]]).

## How it works

```
hecaton-request start-step|skip-step --step before|build|review|after
hecaton-request answer --to <agent id>        (the answer on standard input)
hecaton-request ask-librarian                 (the question on standard input)
hecaton-request choose --step before|build|review|after
                --model <model> --effort low|medium|high|xhigh|max
                                              (--model, --effort or both)
hecaton-request pick --step before|build|review|after --name <role>
                --log <path> --agent <id> --role <role> --token <token>
```

**How it is run.** It is built to `out/cli/request.cjs`, next to
`report.cjs`, and run the same way ([[report-command]]). A brief gets the
command line as `{{request}}`, with the same four flags as its report
command filled in, and the session starts with its allow rule
([[sessions]]). Only an agent at `lead` and a question librarian get either.

**What it checks.** The first mistake is printed with what to fix, and the
command exits 2 and writes nothing ([[agent-commands]]):

- the flags as the report command reads them, with `--step`, `--to`,
  `--model`, `--effort` and `--name`;
- one request of `REQUEST_KINDS`. `merge` is told "The app merges. A merge
  is never a request."; a second word after `answer` or `ask-librarian` is
  told to pass the text on standard input;
- the four flags as the report command checks them;
- `--model` and `--effort` only for `choose`: any other request is told
  "`<request>` does not take --model.";
- `--name` only for `pick`: any other request is told "`<request>` does not
  take --name.";
- for `start-step`, `skip-step`, `choose` and `pick`, `--step`, one of
  `before`, `build`, `review` and `after`, and no `--to`;
- for `choose`, `--model`, `--effort` or both: a model is an alias or a full
  model name (`MODEL_NAME`), and an effort one of the levels
  ([[lead-choice]]);
- for `pick`, `--name`, "--name is required: the role to pick, such as
  worker or game-dev.", in lower-case letters, digits and dashes (`NAME` in
  `src/shared/events.ts`), else "--name must be a role's name, such as
  worker or game-dev, not "<name>"." ([[lead-pick]]);
- for `answer` and `ask-librarian`, the flags and the text by their own
  rules ([[answers]], [[asking-a-librarian]]).

It has no flag for an issue or a checkout: a request is for the issue whose
log it is written to, and the app chooses the checkout as for any start
(decision 35). Only `choose` names a model or an effort, and the app
refuses it unless the project lets the taskmaster choose. Only `pick` names
a role, and the app checks it against the project's roles when it answers. Then the log's
folder must exist, as for a report.

**What it writes.** One line, stamped now, appended with `appendLine` as
the report command appends a report ([[agent-commands]]). A write that fails
is printed as `hecaton-request: could not write to <log>: <error>`, and it
exits 1. An answer holds `to` and `text` in place of `step`,
a question `text`, a choice its `step` with the `model`, the `effort` or
both, and a pick its `step` and the `name` of the role:

```json
{"time":"...","agent":"taskmaster-1","role":"taskmaster","type":"request","request":"start-step","step":"before","token":"..."}
```

**The app's answer** is one line of its own, whose `request` names the
request as `<agent> request <time>` (`requestSource`):

- `request-done`, with its `outcome` and its `text`. A start has the `step`,
  `started`, the `agent` started when one was, and "started the before
  step."; a bring-back `brought-back`, the `agent` and "sent the issue back
  to the Planner."; a skip `skipped` and "skipped the before step.". An
  answer's, `answered`, is on [[answers]], a question's, `asked-librarian`,
  on [[asking-a-librarian]], a choice's, `chose`, with its `model` and
  `effort`, on [[lead-choice]], and a pick's, `picked`, with its `role`, on
  [[lead-pick]].
- `request-refused`, with the `reason` from the rules on [[requests]],
  [[answers]], [[asking-a-librarian]], [[lead-choice]] or [[lead-pick]].

**What it prints.** Once its line is written, it reads the log from where
the log ended before it, the size `appendLine` returned, every 250 ms for up
to 15 seconds, for the app's answer (`waitForAnswer`), skipping a line that
is not whole JSON yet. It
prints `Done: <text>` and exits 0, or `Refused: <reason>` and exits 1
(`requestAnswerText`). With no answer by then, such as while the app is
closed, it prints "No answer from the app in 15 seconds. Your request is in
the team's log, and the app answers it when it can." and exits 0: the app
answers it once it runs.

**On the timeline** a start shows as "asked to start the before step", a
skip as "asked to skip the before step", and the app's answer as the
command printed it. An answer's, a question's, a choice's and a pick's
words are on their pages.

## Decisions

Nothing yet. A request to the app is decision 24, and why a merge is never
one decision 6, which makes the app the controller ([[decisions]]).

## Gotchas

- A request the command wrote is not yet accepted: the app checks its token
  and role when it reads the log, and refuses a rejected one ([[requests]]).
- A request made while the app is closed is answered when it starts, and
  the command has given up by then. The answer is in the log and on the
  timeline, not in the agent's terminal.

## Known debt

- 2026-12-17 (#441): `src/cli/request.ts`: the opening comment's "the
  answer's text and the question it reads from standard input" reads
  awkwardly, and the doc comment of `readStandardInput` runs past 100
  characters. Prettier leaves comments alone.
