---
title: Asking a librarian
summary: How the taskmaster's `ask-librarian` request starts a read-only question librarian, `<role>-q<n>`, at no step of the path, the brief it gets, and how its one answer comes back.
updated: 2026-12-16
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

This page is the ask and the answer. How the app knows a question librarian
from the log, keeps it off the path, stops it and restarts it is on
[[question-librarian]]. Where the questions stand meanwhile is on
[[questions]] and [[question-wait]].

What the app does and what you see, with the refusals and the brief, are in
[`docs/design.md`](../design.md): "A question for a librarian" in section 11
until #270 moves it, the request command in section 12 until #271, the
taskmaster's steps 8 and 10 and the question librarian's brief in section 13
until #272 and #273, and the Questions list in section 16 until #275. This
page is the code.

## Where the code is

- `src/main/pairs/librarian.ts`: `ASKED_LIBRARIAN`, the outcome, and
  `askedLine`, the app's answer that started one.
- `src/main/pairs/requests.ts`: `decideAsk`, the rules of the ask, and
  `decideLibrarianAnswer`, the one request a question librarian may make,
  both called by `decideOne`; `RequestState.questionRole`; the
  `ask-librarian` case of `RequestAnswer` and of `requestDone`.
- `src/main/pairs/assignment.ts`: `questionRole`, the role asked.
- `src/main/pairs/service.ts`, on `PairService`: `askLibrarian` carries out
  the request, `startQuestionLibrarian` writes the brief and starts the
  session, and `allowedTools` gives it the request command.
- `src/main/pairs/messages.ts`: `MessageFile.question`, null for the
  question's own file, and `nextMessageNumber`, which counts every saved
  file.
- `src/main/roles/bar-brief.ts`: `questionBrief` and `QuestionBriefContext`,
  with `STARTED_FOR_QUESTION` and `QUESTION_STEPS`.
  `src/main/roles/builtin.ts`: `questionKickoff`, and `leadValues`, which
  gives the taskmaster `{{messages}}`.
- `src/shared/events.ts`: `ask-librarian` in `REQUEST_KINDS`, `RequestText`,
  `answerTextProblem(text, what)` and `QUESTION_ON_STANDARD_INPUT`.
  `src/cli/request-args.ts`: `parseRequestArgs` ([[agent-commands]]).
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

**The ask.** `decideOne` checks the token and that the team is running,
then that the asker leads the team, and hands an `ask-librarian` to
`decideAsk`. It checks the text with `answerTextProblem(text, 'question')`,
the role with `RequestState.questionRole`, which the service fills from
`questionRole`, and with `atWork` whether an agent of that role is at work,
or one was asked for earlier in the same run. The reason for the last names
the role by its title. It waits, and decides nothing, while the session list
has not loaded and an agent of the role has a session. The new agent's id is
`<role>-q<n>`, one past the highest `-q` number of the team's agents. The
question's file is named from the taskmaster to that id, numbered like an
answer, and holds no `Question:` line ([[data-on-disk]]).

**Carrying it out.** `askLibrarian` writes the question's file first: its
number comes from the log, so a run that stopped before its answer writes
the same file again. It makes the agent with `newTeamAgent`
([[new-team-agent]]), on the model and effort the project gives the role
(`chooseModel`, `chooseEffort`), then sets its id, ends its session name in
the same `-q<n>` ([[session-names]]), and puts the file on it as
`question`. It saves the record before the session starts, so the
librarian's answer is checked against its token. `startQuestionLibrarian`
writes the brief with `questionBrief`, not `writeAgentBrief`, and starts the
session with `startAgentSession` ([[agent-start]]) and `questionKickoff`:
"Answer the question in `<file>` in your messages folder. Your brief says
how." `allowedTools` gives it the report command, the messages folder and
the request command ([[sessions]]). `requestDone` then writes the app's
answer, with the outcome `asked-librarian`.

**Its brief.** `questionBrief` starts from the brief an agent of the role
gets from the agent bar ([[roles]]), read-only: for a role with a step,
`builtTemplate` with `STARTED_FOR_QUESTION` in place of the sentence about
the bar; for a role of yours, its own brief, the read-only paragraph and
that sentence. `QUESTION_STEPS` follows, then the Wiki paragraph, with each
repo's wiki in its own folder, and the Skills paragraph. Its values are the
project's three, the title and description, `{{issue}}`, `{{messages}}`,
`{{file}}`, `{{askedBy}}`, `{{askedByRole}}`, `{{report}}` and
`{{request}}`.

**Its one answer.** For a request from a question librarian, `decideOne`
calls `decideLibrarianAnswer` right after the token and running checks,
before the lead check. It accepts only an `answer`, only to the agent that
asked it, and only once: an answer already saved, or one accepted earlier in
the run, refuses a second. Its text is checked like any answer's. It needs
no open question of that agent: the accepted ask, which the log holds
([[question-librarian]]), is what allows it. The file's `Question:` line is
the taskmaster's question. The answer's line is the hand-off every answer
gets in `decideTeam`.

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
  ([[end-to-end-tests]]).

## Known debt

- 2026-12-16 (#332): in `askLibrarian` in `src/main/pairs/service.ts`, a
  session that fails to start refuses the request, but the agent stays on
  the record with `question` set and no session. Restart then refuses it
  ("not in the team's log", [[question-librarian]]), and the next message
  file gets the same number as its question's file.
- 2026-12-16 (#332): `questionRole` and `clarifyRole` in
  `src/main/pairs/assignment.ts` are two copies of "the first role on with a
  fact, by name". Two copies, fine for now.
- 2026-12-16 (#332): `startQuestionLibrarian` in `src/main/pairs/service.ts`
  writes the brief's repos line, `<owner>/<name> at <path>`, as
  `src/main/sessions/agents.ts` does for the agent bar. Two copies, fine for
  now.
