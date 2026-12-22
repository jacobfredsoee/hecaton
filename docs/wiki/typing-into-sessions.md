---
title: Typing into a session
summary: When the app types into a session, how a hand-off line is typed only into an idle session, why one can wait on a busy session, and the two fixed lines that point an agent at an answer or bring it back to its issue.
updated: 2026-12-22
---

## What it does

The app writes to a session's terminal in exactly two cases: you typed it,
or the app delivers a hand-off ([[glossary]]), a fixed line that tells an
agent to act (decision 19, see [[decisions]]). A hand-off is typed only
when the session is `idle`. Never when it is `busy`, and above all never
when it is `waiting`, because a carriage return would answer its permission
prompt ([[claude-code-permissions]]).

Which hand-off is due when, and the alert when one waits on a stopped
session, is decided by `decideTeam`: see [[hand-offs]], [[requests]] and
[[answers]]. A session stays `busy` while a background task it started
still runs, also after its agent's turn has ended, so a hand-off can wait
on it for ever. The briefs tell an agent to stop its background tasks
before it ends its turn, and after ten minutes such a hand-off needs you
(#517, [[busy-hand-offs]]).
The line that brings a planner back at the round limit is typed the
same way, and so is the continue line, which tells an agent whose turn
broke off before it reported to go on (#518, [[interrupted-agents]]). This
page holds how a line is typed, and two of the lines: the answer line and
the sent-back line.

## Where the code is

- `src/main/sessions/agents.ts`, on `AgentService`: `typeWhenIdle`, which
  types one line, with `TYPING` (`TypingTimes`), `drawn` and
  `closeTerminal`; `TypeResult` (`typed`, `not-idle`, `gone`).
- `src/main/sessions/terminals.ts`: `TerminalManager`, its `open`, `watch`,
  `write` and `close`.
- `src/main/pairs/service.ts`: `PairServiceOptions.typer`; `advance`, which
  types the hand-offs of a team's run, and `startPlanning`, the planner's
  line.
- `src/main/pairs/team.ts`: `decideTeam` and `Handoff`.
- `src/main/roles/builtin.ts`: `answerLine` and `sentBackLine`.
- `src/main/pairs/messages.ts`: `savedAnswer` and `MESSAGE_FILE_NAME`.
  `src/main/pairs/requests.ts`: `decideStart`, which brings an agent back.
- Tests: the `typeWhenIdle` tests in `src/main/sessions/agents.test.ts`,
  `terminals.test.ts`, `src/main/pairs/team.test.ts`, `service.test.ts`,
  `messages.test.ts` and `src/main/roles/builtin.test.ts`; end to end,
  `e2e/review.spec.ts`, `e2e/recover.spec.ts`, `e2e/answer.spec.ts`,
  `e2e/questions.spec.ts`, `e2e/ask-librarian.spec.ts` and
  `e2e/taskmaster.spec.ts`.

## How it works

**How a line is typed.** `typeWhenIdle(sessionId, line, cwd)` checks for
itself, with a fresh session list, never the last poll:

1. The line is one line of printable ASCII, a space to `~`. Anything else
   throws "A hand-off is one line of plain text."
2. It reads the session list (`claude agents --json --all`). A session that
   is `busy` or `waiting` is `not-idle`; one that is stopped or not listed
   is `gone`. Nothing is typed in either case.
3. It uses the session's attach terminal when it has one: only the running
   sessions of the selected project have one ([[sessions]]). Otherwise it
   opens one, `claude attach <id>`, 120 by 30, in the base folder, and waits
   until the screen has drawn: something printed, then 400 ms with nothing,
   or 5 seconds at the most.
4. It reads the session list again, right before it types, since the
   session may have moved on meanwhile.
5. It types the line, then a carriage return 250 ms later.
6. A terminal it opened is closed 1.5 seconds after, also when the second
   look found the session no longer idle.

Once the app is quitting it types nothing.

**The answer line (#209).** When the agent that leads the issue has
answered another agent's question, or a question librarian has answered the
taskmaster (#220, [[asking-a-librarian]]), the app tells the agent that
asked with one fixed line, `answerLine`, worded from the role of the agent
that answered:

```
The taskmaster answered your question. Read 001-taskmaster-1-to-worker-1.md in your messages folder and continue.
```

A question librarian's answer reads "The librarian answered your question.
Read 002-librarian-q1-to-taskmaster-1.md in your messages folder and
continue." Nothing of the answer is in the line (decisions 19 and 31): the
role is a role name, and the file's name is made by the app from a number
and two agent ids ([[data-on-disk]]), which `savedAnswer` checks against
`MESSAGE_FILE_NAME`. The agent reads the file with no prompt, by its allow
rule for its team's messages folder ([[sessions]]). It is a hand-off like
the others, named by the request, so it is typed only when the session is
`idle`, once, with its `handoff-delivered` event, which names the file as
`message`, and never twice after a restart. One waiting on a stopped or
gone session raises the same alert as any hand-off.

**The sent-back line (#208).** When the agent that leads the issue asks the
app to start a step whose agent is idle, stopped or gone, the app brings
that agent back with one fixed line, `sentBackLine`:

```
Issue <owner>/<repo>#<n> was sent back to you. Read it again and continue.
```

It is a hand-off like the others, named by the request (`<agent> request
<time>`), so it is typed by the same delivery, only when the session is
`idle`, once, with its `handoff-delivered` event, and never twice after a
restart. A stopped session is resumed first. One that stays stopped, or is
gone, raises the same alert as any hand-off waiting on it.

## Decisions

- 2026-12-15 (#209): the answer line names the message file, never its full
  path: a line takes printable ASCII only, and a home folder can hold other
  characters. The agent finds the file in its messages folder, which its
  brief names. Ruled out: the full path.

## Gotchas

- A team of a project that is not selected has no attach terminals, so each
  line to it opens a terminal for the moment and closes it after.
- `typeWhenIdle` throws on a line that is not printable ASCII, rather than
  returning a result. So the parts of a new line are checked before it is
  built, as `savedAnswer` and `askedLine` check a message file's name.

## Known debt

- 2026-12-11 (#53): `claude agents` cannot see text you have typed into a
  session's terminal but not sent. A hand-off typed into that terminal is
  added to your text and sent with it. Holding hand-offs while such text is
  waiting is left for later; `typeWhenIdle` in
  `src/main/sessions/agents.ts` does nothing about it.
