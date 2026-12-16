---
title: Decisions waiting for their page
summary: The dated decisions whose topic page the move into the wiki has not written yet, each under the page and the part that will write it.
updated: 2026-12-16
---

## What it does

A change to a numbered decision, and a decision made after the move into
this wiki began (#221), is dated under Decisions on its topic page
([[decisions]]). Some of those pages are not written yet: their part of
`docs/design.md` has not moved ([[moving-the-design]]). Until it does, the
entry waits here, under the page it belongs on and the issue of the part
that writes it.

## Where the code is

- `docs/design.md`: the map at its top names each page and the issue of the
  part that writes it. The section not moved yet still says what the app
  does; this page holds only the dated decisions and what was ruled out.

## How it works

The part that writes a page puts each entry listed for it under that page's
Decisions as it stands, and takes it off this list. A librarian that files a
decision for a page not written yet adds it here, under that page, and
writes what the app does into the design section it belongs to.

- For `sign-off.md` (#273):
  - 2026-12-15 (#290): decision 37 changed. In a team with a librarian, a
    finding about the wiki or the docs never requests changes of the worker,
    also one the change made untrue, unless the issue is itself about the wiki
    or the docs: it goes under "Wiki errors" in the reviewer's sign-off, and
    the librarian fixes it before the merge. On #287 a review that asked the
    worker for two wiki lines could not end: the worker leaves the wiki to the
    librarian, and the librarian starts only after the approval. On a head the
    librarian pushed, such a finding requests changes of the librarian as
    usual. Ruled out: "never requests changes" alone, which also stopped the
    review of the librarian's push; and a change to the filing bar of the
    `reviewing` skill, which would have reached teams without a librarian.
  - 2026-12-15 (#311): the reviewer's rule for the checks on a head the
    librarian pushed is a bullet of its Sign-off section, not of its role
    file, so a reviewer in a team without a librarian reads nothing about
    one. Without it, a reviewer would request changes on every push of only
    the docs, since no checks ran on that head. Ruled out: "no check reads
    them" in that bullet, since the built-in roles serve every project and
    another repo's checks may read its docs.
  - 2026-12-15 (#311): an issue whose "What to build" names a doc outside
    the wiki, such as `CLAUDE.md` or a section of `docs/design.md` not moved
    yet, is about that doc, so the worker changes it in its pull request. The
    wiki stays the librarian's. #311 named both, and the reviewer approved
    the worker's change to them. Ruled out: leaving them to the librarian, as
    the worker's brief does with the docs of an issue not about them.
- For `worker.md` (#273), which `reviewer.md` and `librarian.md` link:
  - 2026-12-15 (#311): only the worker runs the pre-PR checks, before every
    push, and names on the pull request the checks and the head commit they
    passed on. The reviewer checks that word for the head it reviews and
    requests changes when it is missing or a check failed. The librarian runs
    them only before a push that merges the default branch, which brings code
    in, and says which passed. Jacob decided it: the worker writes the code,
    and the reviewer and the librarian running the full checks, end-to-end
    tests included, slowed every team and added no gate. Ruled out: the
    reviewer and the librarian running them too, and the librarian running
    none at all, which left the code of its merge unchecked.
- For `taskmaster.md` (#273):
  - 2026-12-15 (#211): a team led by the taskmaster gets its checkout at
    Start, as any team, so the checkout is held while the issue is planned.
    The issue chose this as the default, and Jacob may change it. Ruled out,
    for now: preparing the checkout when the worker starts.
  - 2026-12-15 (#211): the taskmaster reports only `needs-you` and `failed`,
    and a request of its closes a question or a failure it reported before.
    `describePair` words "waiting for" from whose approval counts, so a
    `waiting` of its would read "waiting for reviewer"; and without the close
    its badge would stay "needs you" after it went on, which holds
    auto-merge. Ruled out: a `waiting` report for the taskmaster.
  - 2026-12-15 (#211): the strip says "deciding" until the taskmaster's
    request is carried out, then "planning" while the planner it brought in
    plans, as for Clarify and the round limit. The issue said "deciding"
    until the before step is settled, "then what it says today"; "planning"
    is what the strip says while a planner works. Ruled out: "deciding" until
    the planner is done, since the decision has been made by then.
  - 2026-12-15 (#212): when another agent of a led team fails, you are
    notified as before and the taskmaster is woken too. The issue chose
    this as the default, and Jacob may change it so that a failure goes to
    the taskmaster first, as a question does in #213. Ruled out, for now:
    the failure going to the taskmaster alone.
  - 2026-12-15 (#212): a silent taskmaster needs you after five minutes
    from its session's start, only while the before step is still
    deciding, and nothing is typed into it. A refused request does not end
    the silence, since it still has to decide. The wait reuses the
    service's `stuckAfterMs`, so `HECATON_E2E_STUCK_MS` shortens both.
    Ruled out: a test variable of its own.
  - 2026-12-15 (#212): a failed worker during a planning round still shows
    the team as `failed`, which ranks above `planning`, and still needs you,
    as the issue said to leave it.
  - 2026-12-16 (#219): in a led team the taskmaster decides whether the
    after step runs (decision 25). One pure `afterStepCall` says `ask`,
    `waiting`, `skipped` or `undecided`, and `mergeHold` reads the same
    skip; the skip is read from the log each time, as the before step's
    is. Ruled out: keeping it in the team's record, which the issue left
    open.
  - 2026-12-16 (#219): a taskmaster stopped, gone or failed lets the
    librarian run at once, and is not handed the line, so no "A hand-off is
    waiting" shows. Ruled out: the line waiting for a Restart, which would
    hold the issue up (decision 25).
  - 2026-12-16 (#219): the wait after the line is #212's five minutes
    through `silentSince`, counted only while the taskmaster is idle, and
    only an accepted request ends it. This follows the issue's rule over its
    summary ("five minutes at the most"), as #212 and #213 do. Ruled out: a
    wait of its own.
  - 2026-12-16 (#219): the line is worded from the role at `after`, "signed
    off" alone when no approval counts. Ruled out: "librarian" written into
    it, since the decisions read a role's step, never its name.
  - 2026-12-16 (#219): the skill's rule, as the issue words it: skip the
    filing only when every part of every sign-off says "Nothing."; in doubt
    it runs. Ruled out: a skip decided at the start of the issue, before
    there are sign-offs to read.
- For `librarian.md` (#273):
  - 2026-12-16 (#219): in a led team the librarian reads the taskmaster's
    answers, the message files in the messages folder, through one more
    value, `{{answers}}`, worded by `answersSentence` with or without a
    lead, as `{{whoAnswers}}` is. Ruled out: a condition in the role file,
    which its format does not have.
- For `round-limit.md` (#270):
  - 2026-12-15 (#212): after a planning round the taskmaster began, every
    agent at build that was started before the round began reads the issue
    again, chosen by the `step` fact and its `startedAt`
    ([[team-agent-starts]]). Ruled out: #207's rule, the agent that
    reported the pull request, which would leave a worker that failed
    before opening one waiting for ever.
  - 2026-12-15 (#212): the line it gets is #207's `plannedLine` without the
    review, which #207 left for this issue; its signature became
    `plannedLine(issueKey, fromRole, reviewOn)`, since there may be no pull
    request. Ruled out: a new line, and a change to the worker's brief.
  - 2026-12-15 (#212): after such a round the count of rounds goes on, as
    the issue said, unless the count reaches the round limit during the
    round or already when it begins: the round is then one at the round
    limit, so the review held back at the limit reaches the worker, the
    count starts over, and `describePair` agrees with `decideTeam`
    (`nextRounds` takes `maxRounds`). Found in review: the first version
    kept the round's `request` reason to its end and lost the held-back
    review. Ruled out: writing `planning-started` when the limit is reached
    during the round, which would have typed the round-limit line into a
    planner that is already planning.
  - 2026-12-15 (#212): a round at the round limit stays one when the
    taskmaster asks for planning during it, so the held-back review is never
    lost.
- For `requests.md` (#270):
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
- For `agents-pane.md` (#275):
  - 2026-12-15 (#211): every team's block lists its agents in the order of
    the path, by step (`inPathOrder` in `src/main/sessions/agents.ts`), not
    only a led team's, so a planner brought in at the round limit is listed
    above the worker too. Ruled out: the order of the record, where an agent
    that joins later is listed last.
- For `notifications.md` (#275):
  - 2026-12-15 (#211): an item about a team as a whole opens its agent at
    build, found by step (`workSession` in
    `src/main/notifications/needs.ts`), since the first agent listed is now
    the taskmaster, or a planner brought in at the round limit. Pair agents
    in the window's view carry their `step` for this. Ruled out: the first
    agent listed, which would have opened the taskmaster's terminal.
- For `wiki.md` (#276):
  - 2026-12-15 (#290): a page points at code by file and by function, type
    or constant, never by line number. A line number goes stale with any
    change to the file, so almost every merge left a wiki line untrue. Ruled
    out: rewriting the line numbers already in the wiki in #290. The
    librarian takes them out as it touches each page.

## Decisions

Nothing yet. Why entries wait here is a decision of [[moving-the-design]].

## Gotchas

- A page can be named by two parts in the map, such as `requests.md` (#270,
  #271) or `taskmaster.md` (#273, #276). The first part to write it takes
  its entries.

## Known debt

Nothing yet.
