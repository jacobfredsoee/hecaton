---
title: Requests
summary: How the taskmaster asks the app to start, bring back or skip a step with a request, the rules that refuse one in order with their reasons, what the app does with one it accepts, how each request is answered once, and what reads the app's answers, each by its outcome.
updated: 2027-01-01
---

## What it does

The agent that leads the issue, the taskmaster at step `lead` ([[taskmaster]],
#211), asks the app for something with the request command (#208): to start
a step of the path or skip one, to give another agent its answer
([[answers]], #209), to ask a librarian a question
([[asking-a-librarian]], #220), where the project lets it, to choose the
model and effort of the agent at a step ([[lead-choice]], #432), or to pick
the role that runs a step ([[lead-pick]], #222). The app
answers each request once, oldest
first, with a line of its own in the team's log: done, or refused with a
reason. So the taskmaster moves its team along the path without carrying
messages (decisions 25 and 26, see [[decisions]]).

This page is the rules and what the app does with a start, a bring-back or
a skip. The command itself, its flags, the line it writes, the app's answer
lines and what it prints are on [[request-command]].

## Where the code is

- `src/main/pairs/requests.ts`: `decideRequests`, pure, with `RequestState`
  and `RequestAnswer`; `decideOne`, the rules in order; `afterStepRefusal`,
  the after step's three (#219); `decideStart`, the last two and whether to
  start or bring back; `atWork`; `decideChoose`, a choice's rules
  ([[lead-choice]]); `decidePick`, a pick's ([[lead-pick]]); `requestDone`,
  what the app's answer says; and `broughtBack`, which the sent-back
  hand-off reads.
- `src/main/pairs/service.ts`, on `PairService`: `answerRequests`, which
  fills `RequestState`, carries out what is accepted and writes every
  answer, first in a team's run (`advance`); `carryOutRequest`, which
  starts, brings back, skips or saves; and `addStepAgent`, which adds the
  role the team runs at a step to the team.
- `src/main/pairs/assignment.ts`: `teamStepRole`, the role a team runs at a
  step: the one the taskmaster picked, else the one the project has on there
  (`stepRole`). `src/main/roles/builtin.ts`: `stepKickoff` and
  `sentBackLine`.
- `src/shared/events.ts`: `REQUEST_KINDS`, `REQUEST_STEPS`, `requestSource`
  and `requestAnswerText`.
- `src/main/pairs/describe.ts`: `agentText` and `appText` put a request and
  its answer on the timeline, and `describePair` closes the lead's question
  or failure at its request.
- Tests: `src/main/pairs/requests.test.ts`, "requests (#208)" in
  `service.test.ts`, the #208 cases in `team.test.ts` and
  `describe.test.ts`, and `e2e/answer.spec.ts`, whose worker is refused
  because only the role that leads the issue can make a request, and
  `e2e/taskmaster.spec.ts` ([[end-to-end-specs]]).

## How it works

**Answered first in a team's run.** `advance` answers a team's requests
before GitHub is asked anything, so the command's wait is short
([[team-run]]). `answerRequests` does nothing when the log holds no
`request` line. Else `decideRequests` takes the requests with no
`request-done` or `request-refused` yet, oldest first, and says for each:
refuse it with a reason, start the step's agent, bring back the one it has,
record a skip, save an answer, ask a librarian, or keep a choice or a pick.
It reads the team's agents and their sessions, the title of the role the
team would add at each step (`stepRoles`: the one the taskmaster picked,
else the one the project has on, from the role switches as they are now),
the role a question is asked of, what a choice may be for (`choosing`: null
unless the project lets the lead choose, #432), what a pick may be
(`picking`: the role at each step and every role of the project, #222), and
how far the path has come
(`reached`, from `decideTeam`: review once a pull request is reported,
after once it is approved and signed off).

**The rules, in order.** The first that fails refuses. A reason names a role
by its title, since the decisions read only its step. After the first two
rules, a request of a question librarian goes to its own rules
([[asking-a-librarian]]); after the third, an `answer` goes to the rules on
[[answers]], an `ask-librarian` to those on [[asking-a-librarian]], a
`choose` to those on [[lead-choice]], and a `pick` to those on
[[lead-pick]].

| The request is refused when | Reason |
| --- | --- |
| Its token or role is not the agent's | The token or role of the request does not match. |
| The team is not running | The team is not running. |
| The asker's role is not at `lead` | Only the role that leads the issue can make a request. |
| It names no request or no step | A request names what it asks for and its step. |
| It skips a step other than `before` or `after` | The build step cannot be skipped. |
| It starts or skips `after`, and the project has no role on at `after` (#219) | This project has no role on at the after step. |
| It starts or skips `after` before the pull request is approved and signed off (#219) | There is nothing to decide yet. The pull request is not approved and signed off. |
| It starts or skips `after` once an agent at `after` has a session, or was started earlier in the run (#219) | The Librarian was already started on this pull request. |
| It starts a step the project has no role on at | This project has no role on at the before step. |
| It starts `review` before a pull request is reported | The turn of the review step has not come. |
| The step was started or brought back earlier in the run, or its agent is busy, on a permission prompt, or just started (`atWork`) | The Planner is already at work on this issue. |

A skip is decided before the rule that the project has a role on at the
step: a step with no role is left out anyway, so a led team in a project
with the planner off still reaches its worker (#211, [[led-teams]]). The
after step's own rules come first, so a skip of `after` needs a role on.

**What it accepts.** `carryOutRequest` carries a start or a bring-back out
on the project's checkout for the role, and on the model and effort of
[[models-and-effort]], the taskmaster's choice among them when it made one
before the agent's first start ([[lead-choice]]):

- **Start** a step whose agent has no session. When the team has no agent at
  the step, `addStepAgent` adds the role the team runs at it as one more
  agent: the role the taskmaster picked there, else the role the project
  has on (`teamStepRole`, [[lead-pick]]), `<role>-1` with a fresh token,
  saved before its session starts ([[new-team-agent]]), such as `planner-1`
  for `before`.
  `TeamAgentStarts.fromBrief` starts it with its brief and the step's first prompt,
  `stepKickoff`: Clarify's for the planner, and the one the path gives each
  other step ([[team-agent-starts]]). A start that fails is refused, "Could
  not start the before step: `<why>`.", and is not tried again: the
  taskmaster asks again.
- **Bring back** the agent at the step when it is idle, stopped or gone. A
  stopped session is resumed. The sent-back line is then a hand-off
  ([[hand-offs]], [[typing-into-sessions]]), typed once the session is
  idle; for a session that stays stopped or is gone, the team shows "A
  hand-off is waiting", and Restart brings it back ([[stuck]]). Never the
  agent at `after`: once it has a session, the after step's rules refuse
  the request.
- **Skip** the before step: recorded. In a led team it settles the before
  step, and the worker starts ([[led-teams]]).
- **Skip** the after step (#219): recorded, and the merge goes on without
  it: the hold lets go, and the gates decide as always ([[merge-gates]]).
  The build and the review step can never be skipped.

A start or a bring-back of the before step begins a planning round
([[round-limit]]). A choice is kept in the team's assignment, and starts
nothing ([[lead-choice]]). A pick is kept there too, and puts its role's
agent at the step in place of the one not started yet ([[lead-pick]]).

**Answered once.** Each answer is written to the log, `request-done` or
`request-refused`, named by the request, and the command prints it
([[request-command]]). A request with an answer in the
log is never decided again, also when the app restarts in between, and
`answerRequests` keeps the requests it answered in this run of the app, in
case writing an answer fails. An answer written means the step was started:
within one run, a step started or brought back counts as at work, so two
starts of one step in a run are one start and one refusal.

**What reads an answer.** A `request-done` holds an `outcome`: `started`,
`brought-back`, `skipped`, `answered`, `asked-librarian`, `chose` (#432) or
`picked` (#222), and a `step` for all but `answered` and `asked-librarian`.
Every reader must go by the `outcome`, never by the `step` alone. So a new
outcome with a step, such as `chose` or a `picked` at `before`, settles no
step and starts none, with no change to the readers; a reader that went by
the step alone would take a pick at `before` for a settled before step. The
readers, each with the outcomes it takes:

- `nextBeforeStep` in `src/main/pairs/lead.ts`: `started` at `build`, and
  `started`, `brought-back` or `skipped` at `before` ([[led-teams]]);
- `bringsInBefore` in `src/main/pairs/rounds.ts`: `started` or
  `brought-back` at `before` ([[round-limit]]);
- `afterStepSkipped` in `src/main/pairs/after.ts`: `skipped` at `after`
  ([[merge-gates]]);
- `broughtBack` in `src/main/pairs/requests.ts`: `brought-back`, for the
  sent-back hand-off;
- `savedAnswer` in `src/main/pairs/messages.ts`: `answered` ([[answers]]);
- `askedLine` in `src/main/pairs/librarian.ts`: `asked-librarian`
  ([[asking-a-librarian]]).

**When it waits.** Until the session list has loaded once, a request whose
answer needs it waits, and every request after it, so the answers keep the
requests' order: a start or a bring-back of a step whose agent has a
session, and a question whose role has an agent with a session. The app
does not guess whether that agent is at work. A start of a step with no
session, a skip, an answer, a choice and a pick need no session list.

**A team with no lead.** A team that clarifies its issue has no agent at
`lead`, so each request to it is refused. A merged team's log is read until
it is cleaned up, and each request to it is refused: the team is not
running.

**What you see.** A request changes no agent's badge: it says nothing about
where its agent stands. One of the taskmaster's closes a question or a
failure it reported before (#211, [[taskmaster]]): it reports nothing else,
so its request is what it did next. The timeline shows the request and the
app's answer ([[request-command]]).

## Decisions

The numbered decisions behind requests are 25, 26 and 34 ([[decisions]]).

- 2026-12-15 (#211): a request to skip the before step is accepted when
  the project has no role on at that step; only a start needs one. A step
  with no role is left out anyway, and without this a led team in a
  project with the planner off could never reach its worker. Ruled out:
  #208's rule, which refused the skip too.
- 2026-12-16 (#219): the after step can be skipped, and a start and a
  skip of it are checked by three rules of their own. An agent at `after`
  with a session counts as started, so a start no longer brings a
  librarian back, as under #208. Ruled out: keeping that bring-back, since
  the issue checks starts and skips by the same rules.

## Gotchas

- A refused start is not tried again, unlike a step that `advance` starts,
  which is tried again after a minute ([[team-agent-starts]]). The
  taskmaster reads the reason and asks again.
- A line written by hand goes through the same rules: `decideRequests`
  checks the text of an answer or a question again, since only the command
  checked it before.
- The answer of a run is not in that run's state: a skip does not run
  `decideTeam` again, so a stale session list can start a step the skip
  left out in the same run ([[team-run]], [[team-agent-starts]]).

## Known debt

Nothing yet.
