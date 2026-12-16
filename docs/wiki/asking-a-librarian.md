---
title: Asking a librarian
summary: How the taskmaster's `ask-librarian` request starts a read-only question librarian, `<role>-q<n>`, at no step of the path, how its one answer comes back, and when the app stops it.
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
listed with the team. The taskmaster passes the answer on, or uses it. Where
the questions stand meanwhile is on [[questions]] and [[question-wait]].

What the app does and what you see, with the refusals and the brief, are in
[`docs/design.md`](../design.md): "A question for a librarian" in section 11
until #270 moves it, the request command in section 12 until #271, the
taskmaster's steps 8 and 10 and the question librarian's brief in section 13
until #272 and #273, and the Questions list in section 16 until #275. This
page is the code.

## Where the code is

- `src/main/pairs/librarian.ts`: `ASKED_LIBRARIAN`, the outcome;
  `askedLine`, the app's answer that started one; `questionLibrarians`, each
  question librarian and what became of it (`AskedLibrarian`); and
  `decideLibrarianStops`, the sessions to stop (`LibrarianStop`).
- `src/main/pairs/requests.ts`: `decideAsk`, the rules of the ask, and
  `decideLibrarianAnswer`, the one request a question librarian may make,
  both called by `decideOne`; `RequestState.questionRole`; the
  `ask-librarian` case of `RequestAnswer` and of `requestDone`.
- `src/main/pairs/assignment.ts`: `questionRole`, the role asked.
- `src/main/pairs/service.ts`, on `PairService`: `askLibrarian` carries out
  the request, `startQuestionLibrarian` writes the brief and starts the
  session, the stop loop over `decideLibrarianStops` in the team's run, and
  the branch of `restartAgent` for a question librarian. Also `agentFacts`
  (`forQuestion`), `allowedTools`, `updateStuck` and the sign-offs, which
  each keep it off the path.
- `src/main/pairs/record.ts`: the agent's `question`, the file that holds
  its question. `src/shared/pairs.ts`: `PairAgentView.question`.
- `src/main/pairs/team.ts`: `TeamAgentFacts.forQuestion`, and `inTurns`.
  `src/main/pairs/events.ts`: `PairEventFollower`. `src/main/index.ts`: the
  window's pair source. Both give a question librarian no step.
- `src/main/pairs/messages.ts`: `MessageFile.question`, null for the
  question's own file, and `nextMessageNumber`, which counts every saved
  file.
- `src/main/roles/bar-brief.ts`: `questionBrief` and `QuestionBriefContext`,
  with `STARTED_FOR_QUESTION` and `QUESTION_STEPS`.
  `src/main/roles/builtin.ts`: `questionKickoff`, and `leadValues`, which
  gives the taskmaster `{{messages}}`.
- `src/shared/events.ts`: `ask-librarian` in `REQUEST_KINDS`, `RequestText`,
  `answerTextProblem(text, what)`, `QUESTION_ON_STANDARD_INPUT`, and
  `agent-stopped` in `APP_EVENT_TYPES`. `src/cli/request-args.ts`:
  `parseRequestArgs` ([[agent-commands]]).
- `src/main/pairs/describe.ts`: `agentText` shows the request as "asked a
  librarian a question", and `appText` the stop as "Stopped librarian-q1".
- `resources/roles/taskmaster.md`, steps 6, 8 and 10, and
  `resources/skills/leading-an-issue/SKILL.md`, "Questions from your team".
- Tests: `src/main/pairs/librarian.test.ts`, the #220 cases in
  `requests.test.ts`, `questions.test.ts`, `messages.test.ts`,
  `service.test.ts` and `describe.test.ts`, `src/cli/request-args.test.ts`,
  the question brief's snapshot in `src/main/roles/builtin.test.ts`,
  `PairStrip.test.tsx`, and `e2e/ask-librarian.spec.ts`
  ([[end-to-end-tests]]).

## How it works

**Known from the log.** `questionLibrarians` walks the log in time order. A
question librarian is the `agent` of an app `request-done` whose `outcome`
is `asked-librarian` and whose `message` is a message file's name
(`askedLine`). The taskmaster's `request` line of that source says who asked
it (`by`) and the question. Its answer is a later `request-done` that
`savedAnswer` reads for a request of the librarian's; its failure is its
`failed` report; and `agent-stopped` says the app stopped it. Three readers
take it from there: `decideRequests` for its one answer, `teamQuestions`
for where the questions stand, and `decideLibrarianStops` for the stop. The
`question` field on its record plays no part in these: it only keeps the
agent off the path.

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
no open question of that agent: the accepted ask is what allows it. The
file's `Question:` line is the taskmaster's question. The answer's line is
the hand-off every answer gets in `decideTeam`.

**The stop.** In each run of a team, after the hand-offs,
`decideLibrarianStops` gives each question librarian that has an answer the
app accepted or a `failed` report, has no `agent-stopped` yet, and whose
session is listed and neither busy nor stopped. The executor calls
`runner.stop`, which keeps the conversation, and appends `agent-stopped`
with the `agent` and the line that made it done as `source`. A stop that
fails is tried in the next run. A librarian you restart afterwards runs on,
since the log says it was stopped once.

**Off the path.** `agentFacts` gives a question librarian no step and
`forQuestion`, and the event follower and the window's pair source give it
no step. So it takes no turn in the team's checkout (`inTurns` in
`decideTeam`), is handed no push, verdict or fix, is asked for no sign-off
and is not counted among the roles that sign off, is left out of
`updateStuck`'s check that every agent is idle, and is listed last under the
issue (`inPathOrder`). The after step's code (#219), `mergeHold` in
`hold.ts`, `afterStepCall` and the after step's request rules, reads agents
by step, so it never takes a question librarian for the librarian at the
after step. A report only a step may make, such as `filing`, is rejected
from it.

**Restart.** A question librarian whose session was removed starts again
through `startQuestionLibrarian`, with its question brief and first prompt,
for the agent that `questionLibrarians` says asked it. With no accepted ask
for it in the log, Restart refuses: "The question it was started for is not
in the team's log." A stopped one is attached to like any agent
([[team-agent-starts]]).

## Decisions

- 2026-12-16 (#220): a question librarian is known from the log, by the
  accepted `ask-librarian` that started it. That one fact allows its one
  answer, puts the questions with it and makes the app stop it. The
  `question` field on its record only keeps it off the path. Ruled out:
  reading it from its id or its name, and a `needs-you` report as what
  allows its answer, as the issue said.
- 2026-12-16 (#220): the role asked is read from the `read-only-from-bar`
  fact (#214), the first on by name, as `clarifyRole` picks. A role of yours
  with that fact gets its own brief with the read-only paragraph. Ruled out:
  the name `librarian`.
- 2026-12-16 (#220): its id is `<role>-q<n>`, numbered past every `-q`
  agent of the team, and its session name ends in the same `-q<n>`. Ruled
  out: `<role>-1`, the id of the librarian at the after step, which works in
  the checkout and may write.
- 2026-12-16 (#220): the app stops it once, and records the stop as
  `agent-stopped`, so a librarian you restart keeps running. Ruled out:
  stopping it on every run while its answer stands, which would stop a
  restarted one again.
- 2026-12-16 (#220): the exception for its answer is in `decideRequests`,
  with the other checks, after the token and running checks and before the
  lead check. Ruled out: a check of its own outside the one pure function.

## Gotchas

- The ask counts every agent of the role in the team, so a librarian at
  the after step that is at work refuses it too.
- A question librarian whose session stops or is removed without an answer
  or a `failed` keeps its questions "with a librarian": its wait counts only
  a listed, idle session ([[question-wait]]). Restart it.
- A question librarian that reports `failed` makes the team's phase
  `failed`, and notifies you, until the app stops it: a stopped agent counts
  for no phase and no hold ([[agent-session-state]]). It wakes the
  taskmaster with the line for a failed agent (#212).
- The question's text is in the message file and the log only. It is never
  typed and never on a command line: the first prompt names the file, and
  `askedLine` takes only a file name that matches `MESSAGE_FILE_NAME`.
- The fake `claude` reads `...-librarian-q1` as the role `librarian`
  ([[end-to-end-tests]]).

## Known debt

- 2026-12-16 (#332): in `askLibrarian` in `src/main/pairs/service.ts`, a
  session that fails to start refuses the request, but the agent stays on
  the record with `question` set and no session. Restart then refuses it
  ("not in the team's log"), and the next message file gets the same
  number as its question's file.
- 2026-12-16 (#332): `questionRole` and `clarifyRole` in
  `src/main/pairs/assignment.ts` are two copies of "the first role on with a
  fact, by name". Two copies, fine for now.
- 2026-12-16 (#332): `startQuestionLibrarian` in `src/main/pairs/service.ts`
  writes the brief's repos line, `<owner>/<name> at <path>`, as
  `src/main/sessions/agents.ts` does for the agent bar. Two copies, fine for
  now.
