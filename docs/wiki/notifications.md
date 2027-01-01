---
title: Notifications
summary: What needs you, across all projects, and how it reaches you: every kind of item with its agent and title, a led team's questions, one notification per item, the Dock badge, the count on a project's tab and the mark on an agent, and what a click opens.
updated: 2027-01-01
---

## What it does

When something needs you, the app shows a system notification, counts it on
the Dock icon and on its project's tab, and marks the agent it is about with
"!". Clicking the notification brings the app forward on that agent's
terminal. Each thing that needs you is one item: it is notified once, when
it appears, and stays counted until it is resolved.

What needs you is worked out across all projects, by a pure function, from
the same agents views the window gets ([[agents-pane]]), so a project you
are not looking at still tells you. Most items come from where a team stands
([[badges]]).

## Where the code is

- `src/main/notifications/needs.ts`: `listNeeds`, every item from every
  project's agents view, with `attentionNeed` in it, the one place a team's
  attention becomes an item, and `askedNeed`, a question's item; `workSession`, the agent an item about a whole
  team opens; `teamAgentName`, a team agent by its role and the name it
  gave itself; `newNeeds`, the items not open before.
- `src/main/notifications/service.ts`: `NeedsService`, which notifies the new
  items and sets the Dock badge, through the `Notifier` interface.
  `src/main/platform/notifier.ts`: `electronNotifier`, the real one.
- `src/main/index.ts`: `updateBadges`, which looks again, and the
  `NeedsService` with its `onOpen` for a click.
- `src/shared/notifications.ts`: `NeedKind`, `NeedItem` and `NeedsView`.
- The window: `useNeeds.ts`; `App.tsx`, which counts the items per project
  and opens a clicked one; the count (`.needs-count`) in `ProjectTabs.tsx`;
  the mark, `NeedsMark` in `AgentsPane.tsx`.
- IPC: `needs.list`, and the events `needs.changed` and `needs.open`.
- Tests: `needs.test.ts` and `service.test.ts` in `src/main/notifications/`;
  end to end, `needs.spec.ts`, `questions.spec.ts`, `approved.spec.ts`,
  `stuck.spec.ts`, `taskmaster.spec.ts` and `clarify.spec.ts`. An app
  a test launched shows none of it on your screen
  ([[recording-notifications]]).

## How it works

**What needs you.** An item about a team has the issue's number and title
in its title, such as "#12 Mirror figure: Worker asks". An agent that has
named itself has its name after its role in the items about that agent,
"Worker (Mirror test plan) asks", "... is waiting on a permission prompt"
and "... failed" (`teamAgentName`, #532, [[chat-names]]): the sentence needs
the role. "The worker session is gone" keeps the role alone. An item about
a chat, a talk, an explainer or an agent from the bar uses the name it
shows.

| Item | On | Title after the issue |
| --- | --- | --- |
| A team agent reported `needs-you` and its question is with you | that agent, or the taskmaster for one it passed on (below) | "Worker asks", with the question |
| A team agent on a permission prompt | that agent | "Worker is waiting on a permission prompt" |
| A team agent failed | that agent | "Worker failed", with the reason |
| A team agent's session is gone, once the session list has loaded ([[agent-session-state]]) | that agent | "the worker session is gone" |
| At the round limit ([[round-limit]]) | the worker | "round limit reached" |
| At the checks limit ([[fixes-and-conflicts]]) | the worker | "checks keep failing" |
| A hand-off or a planning round waits for a stopped session ([[hand-offs]]) | the stopped agent | "a hand-off is waiting" |
| A hand-off has waited ten minutes on a session that stays busy after its agent said it rests, `session-busy` (#517, [[busy-hand-offs]]) | that agent | "a hand-off is waiting", with "A hand-off to the reviewer has waited 10 minutes. Its session still counts as busy after it said it was waiting, so it may have left a background task running. Look in its terminal." |
| The review token file is missing ([[approval]]), or a step could not start: the build step, the review, the after step or a planning round, tried again each minute ([[team-agent-starts]]) | the worker | "needs you" |
| The taskmaster stays silent at its decision for five minutes, `lead-silent` (#212, [[led-teams]]) | the taskmaster | "needs you" |
| An agent stopped before it reported, and did not go on after the app told it to continue, `did-not-continue` (#518, [[interrupted-agents]]) | that agent | "needs you", with "The reviewer stopped before it reported, and did not go on after the app told it to continue. Look in its terminal." |
| Stuck ([[stuck]]) | the worker | "stuck", with "Nobody is acting on it. <Gate>: <reason>" |
| Ready to merge (#89, below) | the worker | "ready to merge" |
| Its clean-up after the merge failed ([[reconciler]]) | the worker | "needs you" |
| A queued team could not start when its turn came (#100), or a team waiting for its blockers left the queue because one has no team working on it any more (#117) ([[queue]]) | no agent | "could not start from the queue", with the reason |

Two more are not about one team. One of your chats, talks, explainers or role
agents on a permission prompt is an item on it, "<Project>: Chat 1 is waiting on
a permission prompt". A stuck team whose first closed gate is Main healthy is
one item for the project per repo and run, on no agent, however many teams it
holds back: "<Project>: <repo> cannot merge", with the teams it holds. That gate
is closed while the latest run on the default branch failed, still runs, or
could not be read ([[merge-gates]]). A team counts as stuck on it after five
minutes with nobody acting, or after 30, `STUCK_IN_PROGRESS_MS`, while the run
still runs ([[stuck]]).

- **Ready to merge** is a team that is approved, or has no review step
  (#198), with every gate the project has on open, and auto-merge off, not
  offered or held back, so it waits for your click on Merge ([[badges]]).
  It says "PR #12 is approved and every merge gate is open. Press Merge to
  merge it.", or for a team with no review step "Nobody reviews PR #12, and
  every merge gate is open. Press Merge to merge it." A new push ends it;
  ready again later, it is a new item.
- **A planning round** at the round limit (#207) is not the round limit: no
  round-limit item, and it needs you only when its planner asks, as any
  agent's question.
- **A planner in a team that clarifies its issue** (#206): its question is
  "#12 Title: Planner asks", with the count on the tab and its mark, and the
  app types nothing into it ([[teams]]).
- **A failed agent of a led team** needs you as before, and its taskmaster
  is woken too. A failed or gone taskmaster still needs you after the
  before step is settled, and so does its own question, until a request of
  the taskmaster closes it, though its team goes on ([[led-teams]],
  [[question-holds]]).
- **A done team** needs nothing more. A pull request that GitHub has not
  confirmed yet is not listed: the app checks it again by itself.

**A question in a led team (#213)** raises nothing while it is with the
taskmaster, or with a librarian it asked (#220). It is an item only once it
comes to you ([[question-wait]]), one per question, on the terminal where
you answer it:

- Passed on (#544): "#12 Mirror figure: Worker asks, passed on by the
  taskmaster", with the question and under it "Taskmaster: <its note>". It
  is on the taskmaster at rest, whose terminal a click opens, and none while
  it is busy; once the taskmaster cannot act, on the agent that asked
  ([[passed-on-questions]]). Its key is the asker's wherever it sits,
  `<asker> needs-you <time>`, so a question that moves is notified once.
- After the wait: "#12 Mirror figure: Worker asks", with the question and
  under it "The taskmaster did not answer.", or "The librarian did not
  answer." for one a librarian kept. It is on the agent that asked.
- When the taskmaster cannot act: as any question, on the agent that asked.

**Once, when it appears.** Each item has a key, and `newNeeds` says which
are new: each is notified once, when it appears, and stays open with no new
notification until it is resolved. If the same thing happens again later,
that is a new item, and so is a second question from the same agent. A
question's item is keyed by when it was asked, not by its text, so one that
comes to you later is notified once ([[questions]]). A stuck team's key
holds its gate, so stuck again on another gate is a new item. A team's
attention is keyed by its project, its team and its kind. One built by
`attentionNeed` (below) is keyed by the agent it names too, whatever its
kind (`PairAttention.agent`): the same attention about another agent is a
new item. So a `did-not-continue` item is keyed by its agent, while a
`session-busy` item, which builds its own, is keyed by the team alone.

**The counts.** The Dock badge is the number of open items; it is set only
when that changes. Each project's tab shows its own count, named
"2 need you" ([[project-tabs]]): a red pill with a number, 16 px high and,
with one digit, 16 px wide (`.needs-count`). Each agent that needs you has
a mark, "!", named "Needs you". The mark comes from the items, not from the
badge: `App.tsx` collects the `sessionId` of every item, and `AgentsPane`
draws `NeedsMark` on each agent whose session is in that set. So the
session an item names decides both its mark and what a click opens, and
moving an item to another session moves its mark.

**A click** brings the window forward, selects the item's project and shows
the item's agent there ([[issue-view]]). It selects through the projects
store, as a click on a project's tab does (`projects.select`): `onOpen` in
`src/main/index.ts` calls `registry.projects.select`, then sends
`needs.open`. So the window sees a change of `selectedProjectId`, and
whatever follows the selection follows a click on a notification too, such
as the project's tab scrolled into view ([[project-tabs]]).

An item about a team as a whole, such as a stuck team, a round limit or a
team ready to merge, opens its agent at build, the worker, also when a
taskmaster or a planner is listed above it (#211): `workSession` finds it by
its step, and falls back to the team's first agent. A silent taskmaster's
item (#212) opens the taskmaster's terminal instead: you talk to it. A
`did-not-continue` item (#518) and a `session-busy` item (#517) open the
terminal of the agent they name. An item on no agent only selects its
project.

**A team's attention** whose item says "needs you" is built in one place,
`attentionNeed` in `listNeeds` (#528): the title "<heading>: needs you", the
attention's message as the body, the key above, and the terminal its caller
gives, else the work session. A caller passes only the `NeedKind` and that
terminal: `review-token-missing`, `start-failed` and `cleanup-failed` on a
merged team give none, so they open the worker; `lead-silent` gives the
taskmaster's session; `did-not-continue` gives the session of the agent it
names. `round-limit`, `session-stopped`, `session-busy` and `checks-limit`
have titles of their own, so each builds its item itself. A new attention
kind with the words "needs you" is one more call.

**When it is worked out.** In the main process, every five seconds and
whenever sessions or reports change (`updateBadges`, which works out the
open agents in each project too, [[project-activity]]). `listNeeds` is
pure: every project's agents view in, the items out.

## Decisions

- 2026-12-15 (#211): an item about a team as a whole opens its agent at
  build, found by step (`workSession`), since the first agent listed is now
  the taskmaster, or a planner brought in at the round limit. Team agents in
  the window's view carry their `step` for this. Ruled out: the first agent
  listed, which would have opened the taskmaster's terminal.
- 2026-12-22 (#528): a team's attention becomes a "needs you" item in one
  function, `attentionNeed`, local to `listNeeds`, since its words, its key
  and the fallback to the work session were written out in four places and
  change together. It takes the attention itself, because TypeScript's
  narrowing of `pair.attention` does not reach into a closure, and it takes
  the agent for the key from the attention, with no flag. Ruled out: a
  non-null assertion on `pair.attention`; and building the `round-limit`,
  `session-stopped` and `checks-limit` items with it, since their titles
  differ and change for other reasons.

## Gotchas

- A question or a failure is not notified while the agent's session is
  busy, since a busy session is "working" whatever it reported
  ([[badges]]). A test sets the session idle before it expects the item.
- Every open item is notified again when the app starts: `NeedsService`
  starts with no items and keeps none on disk.
- A system notification is shown only where Electron supports one, and the
  Dock badge works on macOS and some Linux desktops and does nothing
  elsewhere.

## Known debt

- 2026-12-22 (#530): the key in `attentionNeed`, in
  `src/main/notifications/needs.ts`, is one template literal with a ternary
  and a nested template in it. A local `about` for the agent's part would
  read more easily.
- 2026-12-22 (#530): in `listNeeds`, attention items are pushed to `items`
  with `items.push(attentionNeed(...))`, while every other team item goes
  through `add`. If `attentionNeed` returned `Omit<NeedItem, 'projectId'>`,
  every team item could use `add`. Taste.
- 2026-12-22 (#530): `start-failed` has no test of its own in
  `src/main/notifications/needs.test.ts`; it shares its branch with
  `review-token-missing`.
- 2026-12-22 (#530): `needs.test.ts` does not test the fallback to the work
  session for a `lead-silent` team with no taskmaster session, or for a
  `did-not-continue` whose agent has no session.
