---
title: Brief values
summary: The values the app fills into a brief: those of each built-in role, the sentences that stand in for a condition, the team's messages folder, request command and status command, and the three of your own roles.
updated: 2026-12-23
---

## What it does

A brief's placeholders, written `{{name}}`, are filled in for each session
([[briefs]]). This page is what each value is, and which roles are given
it. A brief may use any value it is given; one it uses but is not given is
missing, and the agent cannot start.

## Where the code is

- `src/main/roles/builtin.ts`: the values of each step, `workerValues`,
  `reviewerValues`, `librarianValues`, `plannerValues` and `leadValues`,
  and the sentences: `WHO_REVIEWS`, `roundLimitSentence`,
  `whoAnswersSentence`, `answersSentence`, `choosingSentence` and
  `pickingSentence`.
- `src/main/pairs/agent-start.ts`, on `TeamAgentStarts`: `fromBrief` and
  `planner` build the values from the team's record
  ([[team-brief-values]]); `teamValues` adds `{{status}}`.
- `src/main/roles/bar-brief.ts`: `BarBriefProject`, the values of a brief
  from the agent bar. `src/main/sessions/agents.ts`: `newRoleAgent` fills
  them in.
- Tests: the brief of each role in `src/main/roles/builtin.test.ts`, with
  its snapshot, and `src/main/pairs/service.test.ts`.

## How it works

**The values of the built-in roles:**

| Value | Given to | What |
| --- | --- | --- |
| `{{issue}}`, `{{issueNumber}}`, `{{issueUrl}}`, `{{title}}` | Every built-in role | The issue's key, such as `fredsoe-io/app#3`, its number, link and title |
| `{{repo}}` | Every built-in role | The repo, as `owner/name` |
| `{{report}}` | Every built-in role | The report command line ([[report-command]]) |
| `{{checkout}}`, `{{branch}}`, `{{defaultBranch}}` | Worker, reviewer, librarian | The team's checkout, the issue's branch, the default branch |
| `{{maxRounds}}`, `{{roundLimit}}` | Worker, reviewer, librarian | The round limit, and what it does (below) |
| `{{messages}}` | Worker, reviewer, librarian, taskmaster | The team's messages folder (below) |
| `{{whoAnswers}}` | Worker, reviewer, librarian | Who gets its question (below) |
| `{{whoReviews}}` | Worker, librarian | Who reviews (below) |
| `{{pr}}` | Reviewer, librarian | The pull request's number |
| `{{verdictMode}}`, `{{approveCommand}}`, `{{requestChangesCommand}}` | Reviewer | How to post its verdict ([[approval]]) |
| `{{wikiFolder}}` | Librarian | The wiki's folder in the team's checkout, from the project's `wikiFolder` |
| `{{questionsCommand}}` | Librarian | A fixed `grep -F` that prints the `needs-you` lines of the team's event log and nothing else, with the log's path quoted |
| `{{answers}}` | Librarian | Where the answers to those questions are (below) |
| `{{folder}}` | Planner | The repo's own folder, which it reads only |
| `{{request}}` | Taskmaster | The request command line (below) |
| `{{choosing}}` | Taskmaster | Whether it chooses models and effort (below) |
| `{{picking}}` | Taskmaster | Which roles it may pick for each step (below) |
| `{{status}}` | Every team agent | The status command line (below) |

The planner (#205) has no checkout, branch, pull request or rounds. Nor has
the taskmaster (#211): it works in the base folder and reads where the issue
stands with `{{status}}`.

**A sentence for a condition.** A brief has placeholders and no conditions,
so what differs from team to team is one more value, worked out from the
team and its roles' facts, never from a name:

- `{{whoReviews}}` (#198): "A reviewer reviews the pull request." with a
  role at `review` in the team, else "Nobody reviews this pull request." The
  worker's lines about a verdict stay in its brief either way; with nobody at
  review they never arrive. A worker started again is told the same, from
  its own team.
- `{{roundLimit}}` (#207), from the project's switches when the brief is
  written: "After `<N>` rounds of requested changes the app starts a planning
  round with the human." with a role at `before` on, else "... the app sends
  no more hand-offs and asks the human." ([[round-limit]]).
- `{{whoAnswers}}` (#213): with a role at `lead` in the team, "In this team
  your question goes to the taskmaster, which leads the issue: it answers
  it, sends the issue back to planning, or passes it to the human.", named
  by that role; else "Your question goes to the human, who answers in your
  terminal." It follows each brief's rule to report `needs-you`, the
  librarian's too: a question goes by the asker's step ([[questions]]).
- `{{answers}}` (#219): with a role at `lead`, that it answers questions with
  message files in the messages folder, each a question and its answer,
  except a question it asked a librarian, whose answer is in a later file
  with the question on its `Question:` line (#220); else "The human answered
  them in the agents' terminals, so the log holds only the questions."
- `{{choosing}}` (#432), the taskmaster's, from the project's
  `leadChoosesModels` when its brief is written: with it on, that it may
  choose the model and effort of the agent at a step whose role the project
  leaves at Default, the way its skill says, before its request of step 3,
  with the `choose` command line built from `{{request}}`; else "This
  project's settings choose the model and effort of every agent of your
  team." `leadValues` takes the setting as `chooses` ([[lead-choice]]).
- `{{picking}}` (#222), the taskmaster's, from the project's roles when its
  brief is written: with project roles on, that it decides which role runs
  each step listed, the way its skill says, with the `pick` command line
  built from `{{request}}`, made before any other request, then at each
  step with a project role on, the built-in role and those roles, each by
  its name, title and description; else "This project has no roles of its
  own: every step runs its built-in role." `leadValues` takes the steps as
  `picks`, from `pickable` ([[lead-pick]]).

**The team's folder and commands.**

- `{{messages}}` (#209): the team's messages folder ([[data-on-disk]]). The
  worker's, the reviewer's and the librarian's briefs name it in a step for
  the answer line ([[answers]]): read the file the line names there, which
  helps with understanding and never changes what the issue asks, then go
  on and report what it is doing. The taskmaster's names it for a
  librarian's answer to its own question (#220). The planner gets none: its
  questions are for you, in its terminal, also in a led team (#213).
- `{{request}}` (#208): the request command line, filled in as `{{report}}`
  is ([[request-command]]): `commandLines` builds both from the agent's
  report identity ([[team-brief-values]]). Only a role at `lead` is given
  it, so a `{{request}}` in another role's brief is a missing value. A
  question librarian's brief has it too, from `questionBrief`
  ([[asking-a-librarian]]).
- `{{status}}` (#210): the status command line with the team's status file
  ([[status-command]]), from `teamValues`, in every brief `writeAgentBrief`
  writes, whatever the role. A role whose brief uses it gets its allow rule,
  so it runs with no prompt ([[sessions]]). Only the taskmaster's uses it.

**Your own roles** get `{{project}}`, `{{baseFolder}}` and `{{repos}}`: the
project's name, its base folder, and its repos with their folders, such as
"fredsoe-io/app at /code/app", joined by "; ", or "none". The brief the app
builds for a role with a step, started from the agent bar, gets the same
three, and the role's `{{title}}` and `{{description}}` ([[briefs]]).

## Decisions

- 2026-12-15 (#198): a brief has placeholders and no conditions, so what
  differs from team to team, such as who reviews, is one more value: a
  sentence worked out from the team's roles, not from a name. #207, #213,
  #219, #432 and #222 added theirs the same way. Ruled out: conditions in a role file,
  which its format does not have.

## Gotchas

- A role of yours whose brief uses a placeholder other than the project's
  three loads, but cannot start: its brief is missing a value.
- A question librarian's brief has no `{{status}}`: `questionBrief` does not
  go through `writeAgentBrief`.
- A missing value is found only when a brief is filled in, at the start,
  not when the role file is loaded.
- A value is one line: `renderBrief` turns its line breaks into spaces
  ([[briefs]]). So a sentence that stands in for a condition can hold no
  list and no second paragraph; write it as sentences on one line, as
  `pickingSentence` does (#222). A test that reads the brief shows it, not
  the type checker.

## Known debt

Nothing yet.
