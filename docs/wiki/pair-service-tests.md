---
title: PairService tests
summary: How a test of PairService in src/main/pairs/service.test.ts starts, with the project and fakes each test gets and the logs read as the follower would, the builders of a report, pull request #12 at a head, green or failed checks and a team in review, how a test makes an agent's start fail, and how one reaches the trust terminal.
updated: 2027-01-02
---

## What it does

The tests of `PairService`, the reconciler and every team's actions
([[reconciler]]), are one file, `src/main/pairs/service.test.ts`, of about
4,400 lines. Each test starts from the same project, set up by the file's
`beforeEach`, and builds what it needs with the builders at the top of the
file. A new test reaches for them first: they say "in review" or "green" in
place of the steps that make it. Where a builder goes, and when a copy
becomes an issue, are on [[test-helpers]], with the fakes these tests use,
`FakeForge` and `FakeSessionRunner`.

## Where the code is

All in `src/main/pairs/service.test.ts`:

- `beforeEach`: the project `p` on a temporary repo `o/app` with an origin
  (`createRepoWithOrigin`), the built-in roles, the project's `settings`
  with every gate on, a `FakeForge` as `forge`, a `FakeSessionRunner` as
  `runner`, the fake `clock`, and the `PairService` built on them as
  `service`. `afterEach` removes the folder.
- `WORKER_AND_REVIEWER`: the role switches each test starts with.
- `issue(number, facts)` and `issues`: the issues #1 to #3 of `o/app` that
  the service sees.
- `events(pairId)` and `followed(target, cache)`: a team's log read as the
  app's follower would, before each run of the reconciler.
- `typed`, `resumed` and `trialMerges`: what the fake typer typed, the
  sessions resumed, and the trial merges asked for (#218).
- Above `describe('PairService: the review')`, the builders: `report`,
  `openPullRequest`, `greenChecks`, `failingChecks` and `inReview`.

## How it works

- A test starts with a team of a worker and a reviewer: `settings.rolesOn`
  is `WORKER_AND_REVIEWER`, with the taskmaster, the planner and the
  librarian off ([[settings-roles]]). A test switches the roles it tests
  on or off over it, such as
  `settings.rolesOn = { ...WORKER_AND_REVIEWER, reviewer: false }` for the
  worker alone.
- `followed` wraps the service's `reconcile`, so each run first reads every
  team's log into `eventCache` with `events(pairId)`, with the record's
  tokens and each agent's step, as the app's follower does ([[event-log]]).
  A test calls `service.reconcile('p')` for one run.
- `report(agentId, type, fields)` appends an agent's report to `pair-1`'s
  log with that agent's token, as the report command would
  ([[report-command]]), and steps `clock` by a second. It throws when
  `pair-1`'s record has no agent of that id. How `clock` sorts against the
  app's own lines is on [[testing]].
- `openPullRequest(branch, head = 'aaa1111')`: pull request #12 open on
  `o/app` for the branch, at `head`, not a draft and with no conflicts. It
  replaces the list of `o/app`'s pull requests. A test whose team committed
  in its checkout passes that commit, `git(checkout, 'rev-parse', 'HEAD')`,
  as the after-merge tests do.
- `greenChecks()`: the one required check on `o/app#12`, `Checks`, passed,
  and main's latest run passed at `bbb`.
- `failingChecks()`: the one required check on `o/app#12`, `e2e`, failed.
  It leaves main's run as it is.
- `inReview()`: starts `o/app#3`, opens pull request #12 on its branch at
  `aaa1111`, reports `pr-opened` from `worker-1` and runs the reconciler
  once, which starts the reviewer ([[team-agent-starts]]). It returns the
  sessions of the worker and the reviewer as `{ worker, reviewer }`.
- Main's run is read only when the gates are gathered for a reported pull
  request (`gatherGates` in `src/main/pairs/service.ts`) and when the
  default branch is watched after a merge (`watchDefaultBranches`), so a
  test may set it before the start or after it ([[merge-gates]],
  [[merging]]).
- Checks with other data stay inline in their tests, as they are not copies
  of the builders: the `running` checks of the merge gates test and of #88,
  and #88's passed `e2e` check next to a failed main.
- A test makes an agent's start fail with `runner.untrusted.add(repo.path)`:
  every agent of a team starts in the project's base folder
  ([[agent-start]]), which is `repo.path` here, so the next start throws
  `WorkspaceNotTrustedError`. `runner.untrusted.clear()` lets the start
  after it go through. The tests of a failed start that is tried again
  after a minute do this ([[team-agent-starts]]). It holds because the
  file's `serviceOptions` have no `trust`: the service then fails the start
  with the runner's own text.
- The block "PairService: a base folder Claude Code does not trust (#618)"
  reaches the trust terminal instead ([[untrusted-folder]]). Its
  `beforeEach` builds a real `AgentService` on `fakePtySpawner` and a
  `TerminalManager`, sharing the test's `FakeSessionRunner`, and passes it
  as `trust` to a `PairService` of its own. The terminal's `exit` goes to
  the `AgentService`'s `terminalExited` through a holder, since the two are
  built one after the other. Then Start, Clarify and a start from the queue
  ask to trust the folder: the fake pty's `started` holds the interactive
  `claude`, and its `exit` is "you answered the prompt", after a
  `runner.untrusted.clear()` for Yes or without it for No.

## Decisions

- 2026-12-17 (#364): a team in review, green checks, failed checks and pull
  request #12 at a head are each set up in one place, at the top of the
  file next to `report()`, so a new field of `ChecksSummary` or
  `PullRequestInfo`, or a change to what a team in review is, is made once.
  Before, four `describe` blocks kept their own `inReview()`, #197 kept
  `passing()` and `failing()`, the after step kept `greenChecks()`, and
  about a dozen tests wrote the same blocks out. `greenChecks()` keeps the
  after step's meaning, main's run passed too, and the two places that set
  only the checks call it: main's run was already passed there, or set
  again right after. `failingChecks()` sets only the checks, as its three
  callers keep main's run their own way. Ruled out: a separate checks-only
  green helper, a second "green" for two callers that do not need it; and
  changing the test bodies that take `inReview()`'s steps inline, which
  #364 did not list (#426 did, see below).
- 2026-12-19 (#426): the eight test bodies that took `inReview()`'s four
  steps inline now call it, so "a team in review" is written once. Set-up a
  test needs before the team starts (settings, `there`, `greenChecks()`)
  stays before the call, and a test that read the worker's session
  afterwards takes it from what `inReview()` returns. Ruled out: calling
  `inReview()` in the tests that do something between the four steps (a
  `runner.untrusted.add`, a settings change, `greenChecks()` or
  `failingChecks()`, a second report before the reconcile) or that skip the
  reconcile: they are different set-ups, not copies, and stay inline.

## Gotchas

- `greenChecks()` sets main's run too. A test that needs main red sets
  `forge.pipelines` after it, as the Blockers and Main healthy test of #197
  does.
- The builders work on the first team: `inReview()` on `o/app#3`, and
  `report()` on `pair-1`'s log.

## Known debt

- 2026-12-17 (#427): `inReview()` puts the reviewer's session in `''` when
  the reviewer is off, in the worker-alone tests of #197 and #198. Nothing
  reads it there today.
- 2026-12-19 (#487): `approvedPair()` in `PairService: auto-merge` calls
  `greenChecks()` between `openPullRequest` and the `pr-opened` report. If
  it called `greenChecks()` first, it could probably use `inReview()` too,
  as `approved()` in the after step does. #426 did not list it.
