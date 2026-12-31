---
title: The event log
summary: The one log per team where its agents and the app record what happened, its lines, every event type with who writes it and how the timeline shows it, how the app reads and checks a line, and the order of the lines.
updated: 2026-12-31
---

## What it does

Each team has one event log, `events/<project-id>/<pair-id>.jsonl` in the
app's data folder ([[data-on-disk]]): one JSON line per event, appended and
never rewritten. The team's agents write to it with the agent commands, a
report with the report command ([[report-command]]) and a request with the
request command ([[request-command]]), and the app writes its own events,
one of them through the edit guard ([[edit-guard]]). So
an idle session is no riddle: its last report says whether it waits for
another agent or asks you (decision 8, see [[decisions]]).

The app reads the log back for what it decides about a team: the
reconciler's steps ([[reconciler]]) and its hand-offs ([[hand-offs]]), the
Approved gate without a review account ([[approval]]), the requests
([[requests]]), the questions ([[questions]]), the badges and the timeline in
the window, and the status file ([[status-command]]). The log stays when the
team ends.

## Where the code is

- `src/shared/events.ts`: what every writer and reader shares.
  `AGENT_EVENT_TYPES` and `REQUIRED_FIELDS`, the reports and their flags;
  `APP_EVENT_TYPES`; `ONLY_AT_STEP` and `PR_REPORTER_EVENT_TYPES`, who may
  report what; `AgentEventLine`, `AppEventLine` and `NAME`.
- `src/main/events/log.ts`: `parseEventLine` and `parseEventLog`, which read
  a line and check it with `checkAgentLine`; `LogState`; `followEventLog`;
  `appendAppEvent`, which writes the app's lines; `inTimeOrder`; and the
  types `TeamEvent`, `TeamAgents` and `RejectReason`.
- `src/main/pairs/events.ts`: `PairEventFollower`, which follows the log of
  every team in view.
- `src/main/pairs/service.ts`, on `PairService`: every `appendAppEvent`.
  `src/cli/guard.ts`: `blocked`, which writes `edit-blocked`, the one app
  line the main process does not write.
- `src/main/pairs/describe.ts`: `agentText` and `appText`, a line's words on
  the team's timeline, with `folderText` for `cleaned`, and `describePair`,
  which counts the rejected lines.
  `src/renderer/src/agents/PairStrip.tsx` draws both.
- `src/main/platform/paths.ts`: `eventLog(projectId, pairId)`.
- Tests: `src/main/events/log.test.ts`, `src/main/pairs/events.test.ts`, and
  the timeline cases of `src/main/pairs/describe.test.ts`.

## How it works

**A line.** An agent's line holds `time`, `agent`, `role`, `type`, the type's
fields and `token`, in that order: a report, or a request, whose `type` is
`request`. An app line holds its details, then `time`, `"by": "app"` and
`type` (`appendAppEvent`). Each writer stamps the time as it makes the line
and writes it with one append, so lines written at the same moment stay
whole: the app with `appendAppEvent`, the agent commands with `appendLine`.
The file is created readable by you only. The app makes its folder when it
writes; the agent commands never make one ([[agent-commands]]).

**Reported by agents.** Each type takes the flags `REQUIRED_FIELDS` names and
no other ([[report-command]]). Who reports which is in the briefs of the
role files in `resources/roles/` ([[role-files]]); the command checks none of
it, and the app only what **Read and checked** below says. A project role
the taskmaster picked for a step reports what the built-in role at that
step does, since the app reads its step ([[lead-pick]]).

| Type | Flags | Who | What it says | On the timeline |
| --- | --- | --- | --- | --- |
| `implementing` | | worker | Working on the issue. | started working |
| `checks` | | worker, librarian | Running the pre-PR checks: the worker before every push, the librarian only before a push that merges the default branch (#311). Working; no gate or hand-off reads it. | is running the checks |
| `pr-opened` | `--pr`, `--sha` | worker | The pull request exists. A hand-off. | opened PR #571 |
| `addressing-feedback` | | worker, librarian | Working on requested changes. | is addressing the review |
| `pr-updated` | `--pr`, `--sha` | worker, librarian | New commits pushed. A hand-off. The librarian's also ends the merge's wait for it (#217, [[merge-gates]]). | pushed to PR #571 |
| `reviewing` | | reviewer | Reviewing the head commit. | started reviewing |
| `verdict` | `--verdict`, `--sha` | a role at review | The verdict is posted on GitHub. A hand-off. | approved, or requested changes |
| `signed-off` | `--pr` | the agent that reported the pull request | Its sign-off is on the pull request (#215). In a team with a role at after, what the after step waits for (#217, [[path]]). | signed off |
| `planning` | | planner | Reading, or writing the issue's update (#205). Working. | is planning |
| `planned` | | a role at before | The issue is updated (#205). | updated the issue |
| `filing` | | a role at after | Started on the wiki (#217). Working. | started on the wiki |
| `nothing-to-file` | | a role at after | Nothing to change (#217). Ends the merge's wait for it; the head does not move. | found nothing to file |
| `waiting` | | worker, reviewer, librarian | Done for now, waiting for another role. | is waiting |
| `needs-you` | `--question` | any role | A question in one line: for you, or in a led team for the taskmaster first ([[questions]]). The planner reports one each time it asks you something in its terminal, then `planning` once you have answered. | asks: `<question>` |
| `failed` | `--reason` | any role | Cannot go on. A led team's taskmaster is woken ([[led-teams]]). | failed: `<reason>` |

**Written by the app.**

| Type | When | Details | On the timeline |
| --- | --- | --- | --- |
| `auto-queued` | A team that auto queue asked for starts, at once or from the queue (#430, [[auto-queue]]): just before its `started`, so it is the log's first line | `issue` | Queued by auto queue |
| `started` | Start, also of a team that clarifies (#206) | `issue`, `agents`, and `continued: true` when the issue's branch already had work (#64, #211) | Team started |
| `build-step-started` | An agent at build of a led team starts, once the before step is settled (#211, [[led-teams]]) | `agent` | Build step started |
| `reviewer-started` | An agent at review starts on the reported pull request (#198) | `agent`, `pr` | Reviewer started |
| `after-step-started` | An agent at after starts on the approved, signed-off pull request (#217, [[path]]) | `agent`, `pr`; when the taskmaster did not decide (#219), `undecided`, its role, and `role`, the started agent's | After step started, or "The taskmaster did not decide. The librarian runs." |
| `request-done`, `request-refused` | The app answers a request (#208) | See [[request-command]]. A `request-done` holds an `outcome`, which every reader goes by ([[requests]]); a choice's, `chose`, also the `model` and `effort` chosen (#432); a pick's, `picked`, also the `role` picked (#222) | `Done: ...` or `Refused: ...` |
| `handoff-delivered` | A hand-off is typed ([[hand-offs]]), a fix too (#88) | `source`, what it hands off; `to`; `text`, the line; for a conflict `conflict`, `docs`, `code` or `both`, and `why` when the files could not be worked out (#218); for an answer its file as `message` (#209) | Answer delivered to worker-1; Question delivered to taskmaster-1, when `source` is a `needs-you` (#213); After step put to taskmaster-1, when it is `app after-step <pr>` (#219); Told reviewer-1 to continue, when it is `app continue <agent> <time>` (#518, [[interrupted-agents]]); else Hand-off delivered |
| `planning-started` | A planning round begins at the round limit (#207, [[round-limit]]) | `reason` (`round-limit`), `source`, the report that began it, `pr`, `rounds`, and `agent`, the planner | Planning round started |
| `merged` | The app merged ([[merging]]) | `pr`, `sha`, `method`, and `via`: `button` or `auto` | Merged |
| `cleaned` | The clean-up after a merge ([[merging]]) | `branch`, `branchDeleted`, and `folder`: `null`, or what became of the repo's own folder after a worktree team, with `repo`, `defaultBranch`, `updated`, and when not updated `reason` (`branch` with `branch`, `changes`, or `refused` with `error`) (#578, [[repo-folder-after-merge]]) | Cleaned up, or "Cleaned up. Updated the folder of o/app to the merged main." or "Cleaned up. Left the folder of o/app as it is: " and why |
| `stopped` | The team is stopped | none | Team stopped |
| `restarted` | Restart starts an agent's session again ([[stuck]]) | `agent`, `sessionId` | An agent was restarted |
| `model-changed` | An agent is restarted on another model or effort (#103, [[restart-on-model]]) | `agent`, `sessionId`, `model`, `effort` | model-changed (see Gotchas) |
| `agent-stopped` | The app stopped a question librarian once it answered or failed (#220, [[question-librarian]]) | `agent`, and `source`, the line that made it done | Stopped librarian-q1 |
| `edit-blocked` | The edit guard refused an edit of a team's agent outside its checkout (#300, [[edit-guard]]). Written by the guard, which Claude Code runs in the agent's session, not by the main process | `agent`, `path`, the edited file with `..` and links resolved | Blocked an edit outside the checkout: `<path>`, under the agent, the one app line shown under an agent. No badge, question or gate reads it |

A `planning-started` is stamped with the time before the planner is started
or typed, and appended after, so every report of the round comes after it.

**Read and checked.** `parseEventLine` takes a line with `"by": "app"` and a
known app type as the app's. Any other must have an agent line's shape, with
a report type or `request`; a line that has neither, or is not JSON, is a bad
line, counted in `badLines` and skipped. The shape, `agentLineSchema` in
`src/main/events/log.ts`, has the optional fields of a request: `request`,
`step`, `to` and `text` (#208, #209, #220), a choice's `model` and `effort` (#432),
whose effort must be one of the levels, and a pick's `name` (#222); the app
checks the model and the name when it answers ([[lead-choice]],
[[lead-pick]]). What each request holds is on
[[request-command]]. `checkAgentLine` then checks an
agent's line against the team's agents (`TeamAgents`), and keeps it with a
`rejected` reason when:

- `unknown-agent`: its `agent` is not an agent of the team;
- `wrong-token`: its token is not that agent's;
- `wrong-role`: its `role` is not that agent's;
- `not-allowed`: its type is one `ONLY_AT_STEP` keeps to a step and the
  agent is at another: `verdict` at review (#198), `planned` at before
  (#205), `filing` and `nothing-to-file` at after (#217). Or it is
  `signed-off` from an agent other than the one that reported the pull
  request, by the first accepted `pr-opened` in the file (`LogState`, #215).

The check reads the agent's step, never its role's name. A request is
checked for its agent, token and role only: who may make one, and what it
may ask, the app's answer says ([[requests]]). A rejected line counts for
nothing: every decision and the timeline skip it, but for a rejected
request, which the app refuses ("The token or role of the request does not
match."). The strip says how many there are, such as "1 report was rejected
(wrong token or not allowed)". Whether the Approved gate reads a verdict is the role's
`approval-counts` ([[approval]], decision 13).

**Followed.** `PairEventFollower` follows the log of every team that runs,
and of a merged one until it is cleaned up, with `followEventLog`: it reads
what is there, then each line appended, on a file watch and a look every
500 ms in case the file system gives no notice. It reads a line only once it
is whole, and keeps the bytes of one not finished yet. A file that shrinks is
read again from the start (see Known debt). Lines are checked against the
team's record as it is now, so an agent added while the team runs, such as a
planner brought in at the round limit, is known.

**A question passed on (#213).** The taskmaster passes questions on with the
`needs-you` it already has, with no flag that names one. Where each question
stands is read from the log alone, by `teamQuestions` ([[questions]]).

**The order of the lines (#261).** Each writer stamps a line's time before
it appends the line, and every agent of a team and the app write to one
log, so its lines can be out of order: `planning-started`, above, for one.
The app puts a log in time order by one rule: the time each line was made
decides, and lines with the same time keep their order in the log.
`inTimeOrder` is the one place the rule lives, and returns a sorted copy.
The decisions that need the time order call it, then filter for
themselves: `describePair`, the Approved gate (`approved` in `gates.ts`),
`decideTeam`, `decideRequests` and `openQuestion` (`requests.ts`),
`beforeStep` and `latestLine` (`lead.ts`, which `decideSilentLead` calls), `teamQuestions`
(`questions.ts`, #213), `questionLibrarians` (`librarian.ts`, #220), and
`afterStepCall` (`after.ts`, #219).

Two readers go by the order of the file instead, on purpose. `owedRedo` in
`src/main/pairs/hold.ts`, the redo owed after a conflict in code and in docs
(#218), is read in the order of the file so it holds across a restart, and
`mergeHold` and the redo in `decideTeam` take it from there. `LogState`
takes the first accepted `pr-opened` in the file as the agent that may
report `signed-off` (#215).

## Decisions

Agents reporting into a log is decision 8, and the approval its
token-bound report gives decision 13 ([[decisions]]).

- 2026-12-15 (#261): the order of a team's events is one pure function,
  `inTimeOrder`, next to `TeamEvent` in `src/main/events/log.ts`, so a change
  to the rule, such as the tie-break or a time that cannot be parsed, is made
  once and not in each of the five decisions that copied it. Lines with the
  same time keep their log order because `Array.prototype.sort` is stable, and
  a test pins it. Ruled out: a tie-break on each line's index, which the
  stable sort makes unneeded; a filter or "latest only" option on the
  function, since its callers filter for different reasons; and a place in
  `pairs/`, away from the type it orders.

## Gotchas

- The token guards against mistakes, such as a worker that reports a
  verdict. It is not a security boundary: everything runs as one user. App
  lines have no token at all, so a line an agent writes with `"by": "app"`
  is read as the app's.
- A team's events reach a decision in the order of the file. A decision that
  needs the order they happened in puts them in it with `inTimeOrder`, and
  filtering before or after it gives the same result, since a filter keeps
  the order it is given. Do not move `owedRedo` or the first `pr-opened` to
  time order in passing: it changes what the redo, the merge hold and the
  sign-off do, so it is a change to the code for an issue of its own.
- Bad lines are counted but shown nowhere: `PairEventFollower` passes no
  `onBadLines`.
- `appText` has no words for `model-changed`, so the timeline shows the type
  itself, "model-changed".

## Known debt

- 2026-12-17 (#440): `followEventLog` in `src/main/events/log.ts` still
  calls `fs.watch` outside `platform/`, to tail one log file, with its own
  `error` listener, fallback and poll. It is not a copy of `watchFolder`
  ([[watching-a-folder]]): it is a different job, one file, no debounce, and a
  check at once that keeps reads from overlapping.
- 2026-12-15 (#292): `inTimeOrder` in `src/main/events/log.ts` compares
  times with `localeCompare`, as the five copies it replaced did. A plain
  string comparison of the ISO times would say the same without locale
  collation. Every time has one format, so the order is right today, and the
  change was left out because it changes behaviour.
- 2026-12-16 (#354): when a log gets shorter, `followEventLog` in
  `src/main/events/log.ts` reads it again from the start, but
  `PairEventFollower` in `src/main/pairs/events.ts` adds what it reads to the
  events it already holds, so each is counted twice. Only a log cut by hand
  gets shorter.
- 2026-12-22 (#527): the timeline says "Told reviewer-1 to continue" and
  "After step put to taskmaster-1" with the agent's id, from `to`
  (`appText` in `src/main/pairs/describe.ts`). The role would read better.
