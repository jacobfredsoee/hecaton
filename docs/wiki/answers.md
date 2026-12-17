---
title: Answers
summary: How the taskmaster answers another agent's question with an `answer` request, the rules that refuse one, the message file the app saves, the line that points the agent at it, and what the agent and the team show until it reports again.
updated: 2026-12-17
---

## What it does

In a led team, the taskmaster answers another agent's question with an
`answer` request, its text on standard input (#209, decision 31, see
[[decisions]]). The app saves the answer as a message file in the team's
messages folder and, once the agent that asked is idle, types it one fixed
line that points at the file. No text an agent wrote is typed into a
terminal (decision 19). The agent reads the file, goes on, and reports what
it is doing, which closes its question.

An answer helps the agent understand the work, such as where a helper
lives. It never changes what the issue asks: what would change the scope
goes into the issue, through the planner, when the taskmaster sends the
issue back to planning ([[questions]]).

A question librarian answers the taskmaster's question with the same
request, by rules of its own ([[asking-a-librarian]]). Where each question
stands is on [[questions]], and the request command itself on
[[request-command]].

## Where the code is

- `src/main/pairs/requests.ts`: `decideAnswer`, the rules of an answer, and
  `openQuestion`, the question of the agent it is for; the `answer` case of
  `RequestAnswer` and of `requestDone`.
- `src/shared/events.ts`: `answerTextProblem` and `MAX_ANSWER_TEXT`, which
  the request command and the app both check, and
  `ANSWER_ON_STANDARD_INPUT`. `src/cli/request-args.ts`: the `answer` case
  of `parseRequestArgs`.
- `src/main/pairs/messages.ts`: `MessageFile`, `messageFileName`,
  `nextMessageNumber`, `messageFileText`, and `savedAnswer`, which reads an
  answer back from its `request-done`.
- `src/main/pairs/service.ts`, on `PairService`: `carryOutRequest` writes
  the file with `writePrivateFile`, and `advance` types the line.
- `src/main/pairs/team.ts`: `decideTeam` hands the line off.
  `src/main/roles/builtin.ts`: `answerLine`.
- `src/main/pairs/describe.ts`: the request and its delivery on the
  timeline, and the asker's badge once the line is delivered.
- Tests: the #209 cases in `src/main/pairs/requests.test.ts`,
  `messages.test.ts`, `team.test.ts` and `describe.test.ts`, "answering an
  agent (#209)" in `service.test.ts`, the answer cases of
  `src/cli/request-args.test.ts` and `test/request-cli.test.ts`, and
  `e2e/answer.spec.ts` and
  `e2e/questions.spec.ts` ([[end-to-end-tests]]).

## How it works

**The command.** An answer is an `answer` request ([[request-command]]) with
`--to`, the id of the agent whose question it answers, and no `--step`. Its
text comes on standard input, the way the reviewer passes its verdict, so
quotes and backticks in an answer about code reach the app as written
([[claude-code-permissions]]):

```sh
<request command> answer --to worker-1 <<'EOF'
The helper is `formatDate` in "src/shared/dates.ts".
EOF
```

The command reads standard input only once the arguments are right, and
never waits on a terminal: one is read as empty. It checks the text with
`answerTextProblem` and, on a mistake, says what to fix, exits 2 and writes
nothing. A text given as a word after `answer` is told to come on standard
input instead. The line holds `to` and the `text` as read, its last line
break included:

```json
{"time":"...","agent":"taskmaster-1","role":"taskmaster","type":"request","request":"answer","to":"worker-1","text":"The helper is ...\n","token":"..."}
```

**The rules.** After the first three rules of every request, the token,
the team running and the lead ([[requests]]), `decideAnswer` decides an
`answer`. The first that fails refuses:

| The answer is refused when | Reason |
| --- | --- |
| It names no agent, or holds no text | An answer names the agent it is for and holds its text. |
| Its text is empty, more than 8,000 characters, or not plain text | What is wrong, such as "The answer is empty. Pass it on standard input: ..." |
| It is for the agent that sent it | An agent cannot answer its own question. |
| It names no other agent of the team | reviewer-2 is not an agent of this team. |
| That agent has no open question: its latest report is not `needs-you`, or came after the answer was sent | worker-1 has no open question. |

The request command refuses a bad text itself; a line written by hand that
breaks the same rules is refused here with the same words. Plain text means
tabs and line breaks, and no other control characters, and the length is
counted in characters (`answerTextProblem`). An answer needs no session
list, so it is decided at once.

**What it accepts, the app does:**

1. It saves the answer as a message file in the team's messages folder,
   such as `001-taskmaster-1-to-worker-1.md`, with the question it answers
   on its `Question:` line ([[data-on-disk]] has the file). Then it writes
   `request-done` with the `outcome` `answered`, the `agent` it is for, the
   role of the agent that sent it as `fromRole`, and the file's name as
   `message`. The number comes from the log (`nextMessageNumber`), so a run
   that stopped between the two saves the same file again, not a second
   one. Saving that fails is refused: "Could not save the answer: `<why>`."
2. Once the agent that asked is idle, it types the answer line into it,
   "The taskmaster answered your question. Read `<file>` in your messages
   folder and continue." ([[typing-into-sessions]]). It is a hand-off of
   `decideTeam` named by the request ([[hand-offs]]), so it shares one line
   per session per run, `handoff-delivered` and the alert: never into a
   session that is busy or on a permission prompt, once, and recorded. For
   a stopped session the team shows "A hand-off is waiting".
3. The agent reads the file, goes on and reports what it is doing, as its
   brief says ([[worker]], [[reviewer]], [[librarian]]). That report closes
   its question.

Once the answer's line is delivered, the asker's badge is idle, no longer
"asked the taskmaster" or "needs you", until it reports again. Its question
stays open until then, so auto-merge waits ([[questions]], #213).

**What you see.** Nothing from the answer is typed. Its text is in the log
and in the file. The team's timeline shows the request as "answered
worker-1" under the taskmaster, the app's answer as "Done: saved
001-taskmaster-1-to-worker-1.md for worker-1.", and its delivery as "Answer
delivered to worker-1".

## Decisions

Nothing yet. An answer as a message file is decision 31, and the line that
points at it decision 19 ([[decisions]]). Why the line names the file and
not its path is on [[typing-into-sessions]].

## Gotchas

- An answer is for a question asked before it was sent: a report the agent
  made after that, before the app decided the answer, closes the question,
  so the answer is refused, and no line points an agent that has gone on
  at an answer it no longer needs (`openQuestion`).
- `savedAnswer` drops a `request-done` whose `fromRole` or file name could
  not be typed as plain text, so no line is handed off for it.

## Known debt

Nothing yet.
