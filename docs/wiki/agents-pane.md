---
title: The agents pane
summary: The left pane of the window: each agent's row with its emblem, name, badge and second line, the order of a team's agents, a team's block, Queued, Done and its order, a selected agent's actions and Rename, and how the pane scrolls in its own areas. The mark on a project's tab for its open agents is on project-activity.
updated: 2027-01-01
---

## What it does

The agents pane, on the left of the window ([[window]]), lists the selected
project's agents, from top to bottom:

1. The chats, talks, explainers and agents started from the agent bar
   with a role (#123, #201, #305), while they run ([[chats-and-talks]]).
2. One block per team, under its issue (#146).
3. **Queued**: the teams waiting their turn or their blockers ([[queue]]).
4. **Done**, collapsed: the stopped agents and the done teams (#102, #150).

Each row is one agent: its small emblem, its name ([[chat-names]]), its
badge ([[badges]]) and a second line with what it is and its model.
Selecting a row shows the agent's terminal in the middle
([[terminal-pane]]). The pane's header is its title only:
chats start from the agent bar (#139, [[agent-bar]]). A project's tab shows
a mark while it has open agents, a running team's or any in the top list:
that is on [[project-activity]] (#82, #495, #502, #510). The pane widths are on
[[pane-sizes]], and the mark on an agent that needs you on
[[notifications]].

## Where the code is

- `src/renderer/src/agents/AgentsPane.tsx`: `AgentsPane`; `AgentRow`, a
  row with its actions, `NameField` (Rename) and `ModelChanger`; `ModelLine`
  and `FailureLine`;
  `PairGroup`, a team's block with Explain; `QueuedPairs` and `QueuedPair`;
  `DoneGroup`;
  `MainFailures`, which only draws the failing default branches the main
  process sends; `TrustActions`.
- `src/renderer/src/agents/DoneArea.tsx`: `DoneArea`, the open Done that
  keeps its place, with `keptScrollTop` from `keepPlace.ts`.
  `SmallEmblem.tsx` draws the emblem ([[icons-and-emblems]]).
- `src/main/sessions/agents.ts`: `AgentService.view`, the pane's view;
  `inPathOrder`; `pairView`, each team agent with its `step`, emblem,
  `label` and `what`; `agentGroup` ([[chats-and-talks]]).
- `src/main/sessions/done.ts`: `doneOrder`, with `stopTimes` for when each
  stopped.
- `src/main/sessions/main-failures.ts`: `mainFailures`, pure: the teams in,
  one failure per failed run out. `AgentService.view` sets it as
  `AgentsView.mainFailures`, and `listNeeds` in
  `src/main/notifications/needs.ts` calls the same function (#380).
- `src/shared/agents.ts`: `AgentsView` (with `done` and `mainFailures`),
  `AgentView` (with `canRestart` and `failed`), `PairAgentsView`, `MainFailureView`,
  `DoneEntry` and `agentLine`. `src/shared/agent-types.ts`:
  `AGENT_TYPES`. `src/shared/pairs.ts`: `placeInLine` and `waitsForText`.
  `src/main/index.ts`: `queuedPairs`.
- `src/main/pairs/service.ts`: `PairService.agentsSource`, a team's facts for
  the pane and its status file: who approves (`approver()`), whether a role
  at the before step is on (`beforeStepOn()`) and the question wait
  (`questionWait()`), each read in one place with the reconciler (#367).
  `src/main/index.ts`: `agentsSourceOf` hands it to `AgentService` and the
  `TeamStatusWriter`.
- `src/renderer/src/styles.css`: `.agents-running`, `.agents-done`, `.agent`,
  `.agent-badge`, `.agent-model`, `.agent-failure`, `.pair-group`,
  `.pair-heading`, `.pair-title` and `.queued-pairs`.
- IPC: `agents.list` and the event `agents.changed`, which carry the teams
  too, in `AgentsView.pairs`: no other request or event sends the teams
  (#597); `agents.stop`, `agents.remove`, `agents.resume`, `agents.rename`,
  `agents.changeModel`, `pairs.stop`, `pairs.restartAgent` and
  `pairs.remove`.
- Tests: `agents.test.ts`, `done.test.ts` and `main-failures.test.ts` in
  `src/main/sessions/`,
  `src/shared/agents.test.ts` and `keepPlace.test.ts`; end to end,
  `agents.spec.ts`, `agents-scroll.spec.ts`, `pairs.spec.ts`,
  `rename.spec.ts`, `agent-name.spec.ts`, `talk.spec.ts`, `explain.spec.ts`,
  `taskmaster.spec.ts` and `stuck.spec.ts`.

## How it works

**A row (#200).** Each starts with the agent's small emblem in front of its
name ([[icons-and-emblems]]): a team's worker has the hammer, its reviewer
the magnifying glass, its taskmaster the banner, its planner the scroll and
its librarian the open book; an agent from the bar with a role has its
role's; an agent of your own roles the shield with its letter; a project
role's agent, from the bar or picked by the taskmaster for a step
([[lead-pick]]), its drawing, else the shield with its letter; a chat or a
talk Generalist's bubble. So every row starts with an emblem and the names
line up. The emblem adds no words for a screen reader, since the second
line says what the agent is. When the name and the badge do not fit on one
line, as at the pane's smallest width (180 px), the badge goes under the
name, at the right
(`.agent` wraps), so a name is never cut in the middle of a word.

**The second line (#103, #174, #532).** Every row's starts with what the
agent is and a middle dot, then its model: "Generalist · Opus 5.5, xhigh
effort" for a chat, "Reviewer 2 · ..." for an agent from the bar, "Worker ·
..." for an agent of a team, by its role's title, so "Game dev · ..." for a
project role the taskmaster picked (#222), "Talk #12 · ..." and "Explain
#12 · ...". While
nothing is known of its model it is what the agent is alone, "Worker". What
it is, is the name the app gives it, so it stays once the agent has named
itself ([[chat-names]]), and every row has the same shape. It is one muted
line, cut with "..." at its end, with all of it in its tooltip, and named
"Type and model of <label>", such as "Type and model of Chat 1". The main
process sends each agent's `what`, a string that is never null: Generalist's
name from `AGENT_TYPES` for every chat, else the name the app gives it. The
pure `agentLine` builds the line from it and the model line
([[models-and-effort]]).

**A team's block (#146).** Drawn like a row of the issue list: its heading
has the issue's number, muted, and its title at an issue title's size on one
line that ends in "..." when long, so **Stop** stays in view. Its agents are
under it, and the quiet line under an issue row (`--border-quiet`) is under
the whole block. A queued or done team's heading is drawn the same way. It
says "stuck" for a stuck team ([[stuck]]), and "Merged" in place of **Stop**
once it merged, until it is cleaned up. A starting or running team has
**Explain** before **Stop** (#305), which starts or opens its explainer
([[explainers]]); the main process sends it as `PairAgentsView.canExplain`.
**Stop** asks first; for a team that
clarifies its issue (#206), it speaks of its planner, not of a branch or a
pull request ([[teams]]).

**The order of a team's agents (#211).** In the order of the path: the
taskmaster, then the planner, the worker, the reviewer and the librarian,
each once its session has started. So the librarian comes in last once the
after step starts it (#217), and a planner brought in at the round limit is
listed above the worker. A question librarian (#220), at no step, comes
after them all, while it works and once stopped. Agents at one step keep the
order they joined in. The main process sorts them (`inPathOrder`, by step)
and sends each team agent with its `step`.

**Queued (#100, #117).** Below the running teams: the teams waiting their
turn, each with its place ("1st in line") and **Remove**, then those waiting
for their blockers, with "waits for #111, #103" in place of a place, then
any that left the queue without starting, with why ([[queue]]). A team auto
queue queued has an "auto" mark after its place or its "waits for", from
`QueuedPairView.autoQueued` ([[auto-queue]], #430).

**Done (#102, #150, #170).** A collapsed group at the bottom with the
stopped chats, talks, explainers and role agents and the done teams, counted
together: "Done (3)". It is one list, the newest first. A team finished at
its record's `endedAt`, the time it merged; a chat, talk, explainer or role
agent when the app saw its session stop, or, with no stop time, at its start
([[chats-and-talks]]). Ties go by session name, so the order holds between
polls. The pure `doneOrder` decides in the main process, and the view sends
the order as `done`. Each stopped agent there has **Restart**, except one
that Claude Code could not start: its badge says "failed", a line under its
second line gives Claude Code's reason, and it has **Remove** in Restart's
place ([[chats-and-talks]], #574).

**A selected agent.** It has **Model and effort**, which restarts it on another
model or effort ([[restart-on-model]]). A chat, talk, explainer or role agent
has **Stop**, or **Remove** once stopped. A failed one shows **Remove**
whether it is selected or not. A team's agent that is stopped or gone
has **Restart** while its team runs ([[stuck]]); the main process decides it and
sends it as `AgentView.canRestart`, and the window draws the button when it is
true. A chat also has **Rename**, and so does a double click on its name: the
name turns into a text field with the name selected. Enter saves, and so does
clicking away after a change. Escape, or clicking away with no change, cancels.
What a name may be is on [[chat-names]].

**The messages at the top.** Missing tools, a failed start, and a default
branch whose failed run holds teams back: once per failed run, "<repo>:
<reason> It holds back PR #12, #14, and no agent in a team can fix it.",
with **Open the run** ([[merging]]). The main process groups the failures
(`mainFailures`, running teams only) and sends them as
`AgentsView.mainFailures`, so the window only draws them and the
notifications say the same ([[stuck]]).

**What the window leaves to the main process (#380).** Which teams run is
not worked out in the window: it draws the teams that `AgentsView.done`
does not name, so Done and the running area follow one list. The window
still reads `pair.status` to choose a label, such as "Merged" in place of
**Stop**, never to choose a group.

**Scrolling in its own areas (#150).** Nothing in the pane is drawn outside
it, so the status bar and the terminal pane are never covered. What runs
(chats, teams and Queued) takes the height it needs and scrolls in its own
area past that. Closed, Done is one line under it. Opened, Done fills the
room left and scrolls on its own, with its "Done (N)" line at the top of
that area, so it closes again without scrolling back. An open Done keeps
room for that line and about three rows (`min-height: 272px`), however much
runs: a stopped chat's row, with its type line and **Restart**, is 74 px, or
about 81 px in Windows' font (#582), and four would not fit beside what runs in
the smallest window. Both scroll positions are kept while the list updates.

**Done keeps its place (#170).** Scrolled down, when one finishes and comes
in on top, or what runs above grows or shrinks, the rows in view stay where
they are on screen, and only the count and the top of the list change. At
its top, the one that finished shows there. The window's own scroll
anchoring is off for Done (`overflow-anchor: none`), since it keeps rows
still within Done but not when Done itself moves: the pure `keptScrollTop`
works out the scroll from where the rows in view were just before the
change.

## Decisions

- 2026-12-22 (#532): `AgentView.agentType` is replaced by `what`, a string
  that is never null, so every row's second line says what the agent is,
  now that an agent of a role names itself and its name no longer says its
  role. A talk's and an explainer's line now names the talk or explainer, not
  "Generalist"; a chat keeps "Generalist". Ruled out: #174's model-only line
  for an agent of a role, which wrapped and was named "Model of Worker", and
  its class `.agent-model-typed`, now part of `.agent-model`.
- 2026-12-17 (#380): the window draws what the main process works out:
  the failing default branches (`AgentsView.mainFailures`), the running
  teams (the ones `done` does not name) and Restart (`AgentView.canRestart`),
  so the window holds no truth ([[architecture]]). Ruled out: a separate
  `running` list, which would send every team twice over IPC.
- 2026-12-13 (#170): Done is sorted newest first: the one that finished last
  is at the top. Ruled out: #150's oldest first, which put the one that had
  just finished at the bottom of a long list.
- 2026-12-15 (#211): every team's block lists its agents in the order of
  the path, by step (`inPathOrder`), not only a led team's, so a planner
  brought in at the round limit is listed above the worker too. Ruled out:
  the order of the record, where an agent that joins later is listed last.

## Gotchas

- A merged team stays with the running teams, with "Merged" where **Stop**
  was, until it is cleaned up. Only then is it under Done, sorted by when it
  merged, not by when it was cleaned up.
- A stopped or failed team is in no group of the pane. A queued team that
  failed to start is under Queued.
- The top list is sorted by session name, its numbers as numbers, never by
  the name an agent shows, so a renamed chat, or an agent that names
  itself, keeps its place. The row
  "Trust this folder" comes first and has no emblem ([[sessions]]).

## Known debt

- 2026-12-17 (#380): the sentence "It holds back ..., and no agent in a team
  can fix it." is written twice, in `MainFailures` in `AgentsPane.tsx` and in
  `listNeeds` in `needs.ts`: two copies of text, not of a decision.
- 2026-12-17 (#380): `AgentsPane.tsx` draws Restart on `agent.canRestart &&
  agent.agentId`. The `agentId` part is redundant, since `canRestart` is true
  only for a team agent, but it keeps the type narrow for the click handler.
