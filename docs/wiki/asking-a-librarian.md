---
title: Asking a librarian
summary: How the taskmaster's `ask-librarian` request starts a read-only question librarian, `<role>-q<n>`, at no step of the path, the rules that refuse the ask and the librarian's answer, the brief it gets, and how its one answer comes back.
updated: 2026-12-23
---

## What it does

When the wiki does not answer a question of its team but the code, its
history or old issues can, the taskmaster asks a librarian (#220, decision
30) with the `ask-librarian` request, the question on standard input. The
app saves the question as a message file, such as
`001-taskmaster-1-to-librarian-q1.md`, and starts a question librarian
([[glossary]]), `librarian-q1`, read-only in the base folder, with a first
prompt that names the file. The librarian may make one request: its answer
to the taskmaster. The app saves it, types the answer's line to the
taskmaster once it is idle, and stops the librarian's session, which stays
listed with the team. The taskmaster passes the answer on, or uses it.

This page is the ask, its rules and the answer. How the app knows a
question librarian from the log, keeps it off the path, stops it and
restarts it is on [[question-librarian]]. Where the questions stand
meanwhile is on [[questions]] and [[question-wait]], and the request
command itself on [[request-command]]. The taskmaster's steps 8 and 10 are
on [[taskmaster]], and the role on [[librarian]]. The Questions list is on
[[terminal-pane]].

## Where the code is

- `src/main/pairs/librarian.ts`: `ASKED_LIBRARIAN`, the outcome, and
  `askedLine`, the app's answer that started one.
- `src/main/pairs/requests.ts`: `decideAsk`, the rules of the ask, and
  `decideLibrarianAnswer`, the one request a question librarian may make,
  both called by `decideOne`; `RequestState.questionRole`; the
  `ask-librarian` case of `RequestAnswer` and of `requestDone`.
- `src/main/pairs/assignment.ts`: `questionRole`, the role asked.
- `src/main/pairs/service.ts`, on `PairService`: `askLibrarian` carries out
  the request. `src/main/pairs/agent-start.ts`, on `TeamAgentStarts`:
  `questionLibrarian` writes the brief and starts the session, and
  `allowedTools` gives it the request command.
- `src/main/pairs/messages.ts`: `MessageFile.question`, null for the
  question's own file, and `nextMessageNumber`, which counts every saved
  file.
- `src/main/roles/bar-brief.ts`: `questionBrief` and `QuestionBriefContext`,
  with `STARTED_FOR_QUESTION` and `QUESTION_STEPS`.
  `src/main/roles/builtin.ts`: `questionKickoff`, and `leadValues`, which
  gives the taskmaster `{{messages}}`.
- `src/shared/events.ts`: `ask-librarian` in `REQUEST_KINDS`, `RequestText`,
  `answerTextProblem(text, what)` and `QUESTION_ON_STANDARD_INPUT`.
  `src/cli/request-args.ts`: `parseRequestArgs` ([[request-command]]).
- `src/main/pairs/describe.ts`: `agentText` shows the request as "asked a
  librarian a question".
- `resources/roles/taskmaster.md`, steps 6, 8 and 10, and
  `resources/skills/leading-an-issue/SKILL.md`, "Questions from your team".
- Tests: the #220 cases in `src/main/pairs/requests.test.ts`,
  `messages.test.ts`, `service.test.ts` and `describe.test.ts`,
  `src/cli/request-args.test.ts`, the question brief's snapshot in
  `src/main/roles/builtin.test.ts`, and `e2e/ask-librarian.spec.ts`
  ([[end-to-end-tests]]).

## How it works

**The command.** An `ask-librarian` request ([[request-command]]) takes
neither `--step` nor `--to`: the app starts the librarian. The question
comes on standard input, read and checked as an answer's is ([[answers]]),
with "question" in each message, such as "The question is empty."; a text
given as a word after `ask-librarian` is told to come on standard input. The
line holds the `text` as read:

```json
{"time":"...","agent":"taskmaster-1","role":"taskmaster","type":"request","request":"ask-librarian","text":"Why does `listRows` keep archived rows?\n","token":"..."}
```

**The ask.** `decideOne` checks the token and that the team is running, then
that the asker leads the team ([[requests]]), and hands an `ask-librarian`
to `decideAsk`. It checks the text with
`answerTextProblem(text, 'question')`, the role with
`RequestState.questionRole`, which the service fills from `questionRole`,
never a project role (#533, [[teams]]), and with `atWork` whether an agent
of that role is at work. The first that fails refuses:

| The question is refused when | Reason |
| --- | --- |
| It holds no text | A question for a librarian holds its text. |
| Its text is empty, more than 8,000 characters, or not plain text | What is wrong, as for an answer: "The question is empty. ..." |
| The project has no role on that is read-only from the agent bar | This project has no librarian on. |
| An agent of that role is at work in the team, the librarian at the after step included, or one was asked for earlier in the run | A Librarian is already at work on this issue. |

The last reason names the role by its title. The ask waits, deciding nothing,
while the session list has not loaded and an agent of the role has a
session. The new agent's id is `<role>-q<n>`, one past the highest `-q`
number of the team's agents. The question's file is named from the
taskmaster to that id, numbered like an answer, and holds no `Question:`
line ([[data-on-disk]]).

**Carrying it out.** `askLibrarian` writes the question's file first: its
number comes from the log, so a run that stopped before its answer writes
the same file again. It makes the agent with `newTeamAgent`
([[new-team-agent]]), on the model and effort the project gives the role
(`chooseModel`, `chooseEffort`), never on a choice of the taskmaster's,
since it is at no step ([[lead-choice]]), then sets its id, ends its session name in
the same `-q<n>` ([[session-names]]), and puts the file on it as
`question`. It saves the record before the session starts, so the
librarian's answer is checked against its token. `TeamAgentStarts.questionLibrarian`
writes the brief with `questionBrief`, not `writeAgentBrief`, and starts and
saves the session with `launch` ([[agent-start]]) and `questionKickoff`:
"Answer the question in `<file>` in your messages folder. Your brief says
how." `allowedTools` gives it the report command, the messages folder and
the request command ([[sessions]]). `requestDone` then writes the app's
answer, with the outcome `asked-librarian`, the librarian as `agent`,
`fromRole` and the file's name as `message`. A start that fails is
refused: "Could not ask a librarian: `<why>`."

**Its brief.** `questionBrief` starts from the brief an agent of the role
gets from the agent bar ([[briefs]]), read-only: for a role with a step,
`builtTemplate` with `STARTED_FOR_QUESTION` in place of the sentence about
the bar; for a role of yours, its own brief, the read-only paragraph and
that sentence: "You were started by the app for one question of the team
that works on issue `<key>`. You are not on its path: you open and review no
pull request, and get no hand-off. Answer the question as the steps below
say, then stop." `QUESTION_STEPS` follows, its commands, steps and rules
([[question-librarian]]), then the Wiki paragraph, with each repo's wiki in
its own folder, and the Skills paragraph. Its values are the
project's three, the title and description, `{{issue}}`, `{{messages}}`,
`{{file}}`, `{{askedBy}}`, `{{askedByRole}}`, `{{report}}` and
`{{request}}`.

**Its one answer.** For a request from a question librarian, `decideOne`
calls `decideLibrarianAnswer` right after the token and running checks,
before the lead check: the one exception to the rule that only the lead
makes requests. It needs no open question of the taskmaster: the accepted
ask, which the log holds ([[question-librarian]]), is what allows it.

| The librarian's request is refused when | Reason |
| --- | --- |
| It is not an answer | An agent started for a question can only answer it. |
| It names no agent or holds no text, or its text breaks an answer's rules | As for an answer ([[answers]]) |
| It is for any agent but the one that asked it | An agent started for a question can only answer taskmaster-1, which asked it. |
| It has answered already, or earlier in the run | An agent started for a question answers it once. |
| The agent that asked it is no longer in the team's record | `<to>` is not an agent of this team. |

The last can only happen when the taskmaster that asked has left the
team's record, since the rule before it has already checked that the answer
is for that agent.

**The answer comes back.** The app saves it as a message file, with the
taskmaster's question on its `Question:` line, and types the answer line to
the taskmaster once it is idle, as for every answer ([[answers]]): "The
librarian answered your question. Read `<file>` in your messages folder and
continue." It then stops the librarian's session once it has finished its
turn, and the librarian stays listed with the team, stopped
([[question-librarian]]). The taskmaster passes the answer on with an
`answer` of its own, or uses it for its own decision. A librarian that
cannot answer reports `failed` with a one-line reason: the taskmaster is
woken with the line for a failed agent ([[led-teams]]), and the app stops
the librarian as after an answer. The timeline shows "asked a librarian a
question", "Done: asked librarian-q1 the question in
001-taskmaster-1-to-librarian-q1.md." and "Stopped librarian-q1".

## Decisions

- 2026-12-16 (#220): the role asked is read from the `read-only-from-bar`
  fact (#214), the first on by name, as `clarifyRole` picks. A role of yours
  with that fact gets its own brief with the read-only paragraph. Ruled out:
  the name `librarian`.
- 2026-12-16 (#220): its id is `<role>-q<n>`, numbered past every `-q`
  agent of the team, and its session name ends in the same `-q<n>`. Ruled
  out: `<role>-1`, the id of the librarian at the after step, which works in
  the checkout and may write.
- 2026-12-16 (#220): the exception for its answer is in `decideRequests`,
  with the other checks, after the token and running checks and before the
  lead check. Ruled out: a check of its own outside the one pure function.

## Gotchas

- The ask counts every agent of the role in the team, so a librarian at
  the after step that is at work refuses it too.
- The question's text is in the message file and the log only. It is never
  typed and never on a command line: the first prompt names the file, and
  `askedLine` takes only a file name that matches `MESSAGE_FILE_NAME`.
- The fake `claude` reads `...-librarian-q1` as the role `librarian`
  ([[fake-agents]]).

## Known debt

- 2026-12-16 (#332): in `askLibrarian` in `src/main/pairs/service.ts`, a
  session that fails to start refuses the request, but the agent stays on
  the record with `question` set and no session. Restart then refuses it
  ("not in the team's log", [[question-librarian]]), and the next message
  file gets the same number as its question's file.
- 2026-12-16 (#332): `questionRole` and `clarifyRole` in
  `src/main/pairs/assignment.ts` are two copies of "the first role on with a
  fact, by name". Two copies, fine for now.
- 2026-12-16 (#332): `questionLibrarian` in `src/main/pairs/agent-start.ts`
  writes the brief's repos line, `<owner>/<name> at <path>`, as
  `src/main/sessions/agents.ts` does for the agent bar. Two copies, fine for
  now.
