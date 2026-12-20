---
title: The queue
summary: How a project runs at most "Teams at once" teams and queues the rest, first in, first out; when a queued team starts or leaves; how a team waiting for its blockers moves on or leaves; which issues a team works on; and the pure functions that decide.
updated: 2026-12-20
---

## What it does

A project runs at most `pairsAtOnce` teams, its "Teams at once"
([[project-settings]], decision 11, see [[decisions]]). Start when every
place is taken queues the issue instead of refusing it (#100), and the team
starts by itself when its turn comes. A blocked issue can instead wait for
its blockers with **Start when unblocked** (#117, [[blocked-by]]): it has no
place in line until they are closed. A team that clarifies its issue is
never queued and takes no place ([[teams]]). With the project's **Auto
queue** on, the app sends these starts itself for every issue a team can
take, through the same rules ([[auto-queue]], #430).

## Where the code is

- `src/main/pairs/decide.ts`: `decide`, which starts, queues or refuses a
  start, stops, removes, and says which queued teams start;
  `nextFromQueue`, the next in line with the start checks run again;
  `startRefusal`; `queueOrder`, `queuePlaces`, `queueListing` and
  `removable`. For waiting teams: `workedOn`, `whenUnblockedRefusal`,
  `waitingFate`, `isWaiting` and `MERGED_ISSUE_CLOSES_WITHIN_MS`. It asks
  `isActive` in `src/shared/pairs.ts` which teams are at work, starting or
  running, and `statusRuns` which teams hold a place under the cap, those
  and a merged team not yet cleaned up (`holdsAPlace`; [[team-records]]).
- `src/main/pairs/service.ts`, on `PairService`: `queueState`, what `decide`
  is given; `queuePair`, `startQueued`, `leaveQueue` and `advanceQueue`.
  Auto queue's `autoQueue` and `leaveAlone` requests are on [[auto-queue]].
- `src/main/forge/issue-list.ts`: `IssueListService.settled` and `listedAt`.
- `src/main/index.ts`: `reconcileAll`, which has the issue list of a project
  with a running or queued team fetched once a minute (`issueRefreshDue` in
  `src/main/forge/refresh-policy.ts`), and the run started when "Teams at
  once" changes.
- Tests: `src/main/pairs/decide.test.ts`, `service.test.ts`, and
  `e2e/pairs.spec.ts` and `e2e/unblocked.spec.ts` ([[end-to-end-tests]]).

## How it works

**Start, queue or refuse.** `decide` takes the starts in the order they
came. Start is refused when the issue is not in the list ("`<key>` is not in
the issue list. Refresh it and try again."), a team is already working on it
("A team is already working on `<key>`."), an open pull request closes it,
or it is blocked and neither **Start anyway** nor **Start when unblocked**
was used. An issue already queued, or waiting for its blockers, is refused:
"#12 is already queued." Otherwise it starts when a place is free and no
one is in line, and else it is queued behind those in line: no one jumps
the queue.

**The line.** Each project has its own queue, first in, first out, by the
time each was queued (`queueOrder`). A queued team has a record
([[team-records]]) but no slot, branch, tokens or sessions, and its event
log starts when it starts. It gets its team when it starts, from the roles
the project has on then ([[teams]]). It is listed under Queued in the agents
pane, with its place, until it starts ([[agents-pane]]).

**When the next one starts.** As soon as a place is free: a team is
stopped, fails to start, or is cleaned up after its merge, or "Teams at
once" is raised, when as many start as now fit (`advanceQueue`, at the end
of each run, [[reconciler]]). A merged team keeps its place until it is
cleaned up, moments later in the next run, so the next team never takes a
checkout that is still being released. If its clean-up fails, it keeps its
place, and its slot, until the clean-up succeeds; that failure needs you
already. A running team that needs you keeps its place. Lowering "Teams at
once" stops nothing: the queue waits until fewer teams run than the new cap.

**Its turn.** The start checks run again (`nextFromQueue`): the issue is
still in the list, has no open pull request, and is not blocked, unless it
was queued with **Start anyway**. If one fails, the team leaves the queue:
it is marked `failed` with the reason, still listed under Queued and on the
issue, and you are notified ([[notifications]]). The next
one in line goes instead. A queued team whose start then fails, such as on
a branch that moved on both sides, leaves the queue the same way.

**The queue needs the issue list.** Until the list has been fetched in full
once in this run of the app, every repo with the blockers looked up, and
while a fetch is under way (`settled`), the queue waits rather than send
every team away as not in the list. A project with a queued team, or one
waiting for its blockers, has its list fetched once a minute, like one with
a running team. After a merge in the project the list is fetched again at
once, so the next link in a chain does not wait for the minute
([[merging]]).

**Remove** takes a queued team, or one that left the queue, out of the list
with no confirmation: nothing of it was started (`removable`). It also takes
the issue out of auto queue, as Stop does, until you start it by hand
([[auto-queue]]).

**Waiting for blockers (#117).** A waiting team is a queued team with the
open blockers it waits for, `waitsFor`. It has no place in line: it takes
none of the project's places and holds no one up, so issues behind it that
are ready start as usual. Each run, `waitingFate` says what becomes of it:

- **It keeps waiting** while a team works on each open blocker, also one
  that opened while it waits. The blockers it shows follow the list.
- **It moves on** once none of its blockers is open: it joins the line by
  the time it was first queued, not by when its blockers closed. So with a
  place free and no one in line before it, it starts; otherwise it waits its
  turn. With one place, if #113 was queued waiting before #110 was queued
  ready, #113 goes first once #111 and #103 are closed. Its turn runs the
  start checks as for any queued team.
- **It leaves** once an open blocker has no team working on it: it is
  marked `failed` with the reason, "#111 is still open, but no team works on
  it.", and you are notified, as for a queued team that could not start.
  That happens when the blocker is removed from the queue, fails to start,
  is stopped, or is done while its issue stays open five minutes after the
  merge (a pull request merged without "Closes #N"). One whose own issue
  left the list leaves as well.

A chain leaves link by link: removing or failing one link sends the next
away, which sends the one after it, each in the next pass of the same run
(`advanceQueue`), each naming the blocker it waited for.

**Which issues a team works on** (`workedOn`): a team that is starting,
running or queued, waiting ones included. A team that merged also counts,
for a while: GitHub closes the issue that "Closes #N" names a little after
the merge, so a list read just after it can still show the issue open. A
merged or done team counts until the issue list has been read in full five
minutes after its merge (`MERGED_ISSUE_CLOSES_WITHIN_MS`, the same five
minutes after which [[merging]] flags an issue still open after its merge).
The list knows when it was last read in full: the start of the oldest repo
fetch behind it (`listedAt`). The merge time is taken once GitHub has
merged. So a waiting team moves on within about a minute of GitHub closing
the issue, and leaves only when a list read after the five minutes still
shows it open. A team that clarifies its issue never counts: it closes
nothing ([[teams]]).

## Decisions

Nothing yet.

## Gotchas

- A cycle of blockers made on GitHub while teams wait can wait for ever. If
  #A waits for #B, #B waits for #C, and #B then gets "Blocked by #A", #A and
  #B wait for each other once #C closes, since each counts as worked on by
  the other. Remove one of them. A cycle cannot be queued from the app: its
  first issue always has a blocker no team works on yet.
- A queued team's record is built again when it starts, so its `createdAt`
  becomes the time it started; its `queuedAt` and `startAnyway` are kept
  ([[team-records]]).
- The refusal for a team already at work names the issue by its full key,
  `owner/repo#12`; the one for a queued issue by its number, `#12`.

## Known debt

- 2026-12-18 (#469): `worksOn` in `src/main/pairs/decide.ts` takes a status
  and wraps it as `isActive({ status })`. Taking the pair, as `holdsAPlace`
  does, would read more simply.
