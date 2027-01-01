---
title: Needless tests
summary: Which tests the project takes out, one of something the app no longer has or one that repeats another, what is not a repeat, how a repeat goes, what made a test a repeat in #594, how code only tests reach goes with its test, why an "as before" test is often one, and why the typecheck misses a removed field in test data with no declared type.
updated: 2027-01-01
---

## What it does

A test the project no longer needs is taken out, so there is less to read
and to run. #590 swept every test once, as of `ecb7f4a`, and filed one
`tech-debt` issue per group of findings, #593 to #598: 41 of the 3353 unit
tests and 5 of the 151 end-to-end tests in all. Each group goes in a pull
request of its own, as #594 took out 17 unit tests of sessions, projects,
roles and appearance, and #595 12 pairs unit tests. #598 took out no test:
it took out what only the tests kept alive, the fields the forge asked
`gh` for that nothing read ([[forge]]), a flag and a filter of the fake
`claude`
([[claude-code-sessions]]) and two maps of `FakeForge`, and trimmed the
tests' checks of them. #237 swept the code the same way ([[worker]], the
rule of three).

## Where the code is

- The tests themselves: `src/**/*.test.ts(x)`, `test/*.test.ts` and
  `e2e/*.spec.ts`, with what each kind covers on [[testing]].
- #590's summary comment lists every issue it filed, and what it looked at
  and left, and why.

## How it works

**What counts as needless (#590):**

- A test of something the app no longer has: code that only tests reach, a
  behaviour a later decision replaced, a fake rule, fake path or builder
  that no test uses, or an obsolete snapshot.
- **Overlap**, a repeated test ([[glossary]]): it feeds the same function
  the same input as another test in its file, or a subset of another test's
  input and checks, and checks nothing of its own, so taking it out loses
  no check. An end-to-end test repeats when it checks nothing a unit test
  does not, and no wiring of its own. #594 and #595 used this rule.

**What is not:**

- Tests that look alike on purpose, one case each (#237), such as a retry
  test per step in `service.test.ts`, a hand-off test per source in
  `team.test.ts`, or the rows of an `it.each` that reach one branch with
  different inputs.
- A unit test and an end-to-end test of the same behaviour, when the
  end-to-end test checks the wiring: the IPC, the window, the report
  command or the fakes through the real app.
- Tests that skip on one system and run on the other ([[tests-on-windows]]).
- A slow test that is the only check of what it checks.
- A rule a test states on its own, even where a full-text test covers it
  today: it survives a change of wording that rewrites the other.
- A pure helper's test next to its caller's: they test different
  functions.
- A behaviour that several tests cover only together, not one of them
  alone.
- Old data a user may still have on disk, such as records, logs, settings
  and session names from before a change, and its migrations: live, not
  dead.

**How a repeat goes.** The issue names, for each test, the test that
already checks the same. The worker checks each pair before it deletes,
takes out exactly the issue's list, and takes out the imports only those
tests used, which lint would flag. The test that stays takes any check only
the other made, so it checks at least as much as both did:

- #594 moved "a chat read from a file from before chat names has no name"
  (`chatName` is null) into "reads a file from before models and efforts as
  agents on your default (#39, #103)" in
  `src/main/sessions/role-agents.test.ts`.
- #595 moved the after step's `deliver` into "starts the agent at after
  once the pull request is approved and signed off" in `team.test.ts`,
  which now checks `decideTeam(...)` whole with `toEqual`; the round
  limit's label into "shows the round limit once changes were requested
  maxRounds times" in `describe.test.ts`; and that no planner is added or
  started into "marks the pair at the round limit and hands nothing more
  off" in `service.test.ts`.

Where a repeat was there only because a field was optional though every
caller passes it, the field becomes required, as `StuckInput.hold` did
([[stuck]]). Neither unit tests nor types are in the build, so such a
change cannot make an end-to-end test fail ([[failing-checks]]). The
reviewer checks that every test named as the one that stays is untouched
and still checks the same, and that the unit count fell by the number taken
out: 3353 less 17 is 3336 in #594.

**What made a test a repeat in #594:**

- **The function reads less than the test gives it.** `agentGroup` in
  `src/main/sessions/agents.ts` takes `Pick<SessionInfo, 'status'>`, so a
  failed session with no status is the `[null, 'done']` row of its
  `it.each`. `projectRoles` in `src/main/projects/roles.ts` reads a role's
  facts, never its name, so built-in roles under other names are the same
  case.
- **One `toEqual` of the whole result holds a one-field check.** "loads a
  project saved before the role switches with every role at its default
  (#195)" in `src/main/projects/store.test.ts` compares the whole settings,
  so it checks every default the one-field loads of #197, #214, #430 and
  #432 checked.
- **A `beforeEach` already checks it.** `src/main/roles/builtin.test.ts`
  loads the built-in roles with the app's skills folder and expects no
  invalid role, and `loadRoles` makes a role that names a `hecaton:` skill
  the app does not ship invalid ([[skills]]).
- **Another test checks the whole of it**, such as the whole order of a
  list sorted the same way, or the whole role `parseRoleFile` gives for the
  same file.

**How code only tests reach goes (#597).** The code goes with its test,
and a test at the setting the app uses keeps what it checked:

- An option only a test passes goes. The poller's `failuresBeforeError`
  brought back the message on the first failed listing that #110 ruled out;
  the test of three in a row in `poller.test.ts` still shows the error
  reaching `onError` ([[sessions]]).
- A parameter that takes a case no caller has narrows. `agentGroup` no
  longer takes a missing session, since its one caller passes only
  sessions Claude Code listed, and returns a group, never `null`
  ([[chats-and-talks]]).
- A request or event that nothing in the window or the preload names goes
  from `Requests` or `Events` in `src/shared/ipc.ts`, with its handler and
  the line that sends it, as `pairs.list` and `pairs.changed` did. What it
  returned stays when something else reads it: `PairService.view` still
  gives the agents pane its teams, through `pairsOf` in `src/main/index.ts`
  ([[agents-pane]]).

## Decisions

- 2027-01-01 (#590): the tests were swept once for ones the project no
  longer needs, as Jacob asked ("do we really need all those test? ...
  Some things they test for might not even exists anymore"). The sweep
  changed nothing. It filed related findings as one `tech-debt` issue each,
  to be taken out one pull request per issue when Jacob starts it. Ruled
  out: one issue per finding, which Jacob corrected during the sweep, and
  taking tests out in the sweep itself.
- 2027-01-01 (#594): of the loads of a project saved before a later field,
  the #195 load stays as the check of every default, since it compares the
  whole settings with `toEqual`, and the #300 load as the one check that
  loading leaves the file as it was. Ruled out: the four loads with one
  field each, #197, #214, #430 and #432, which checked nothing those two do
  not.

## Gotchas

- **An "as before" test is often a repeat.** When #197 (a switch per
  gate), #207 (a planning round at the round limit) and #219 (the
  taskmaster at the after step) added a path, a test beside it showed that
  the old path was as it was, such as "keeps all four gates, as before,
  with every switch on" or "shows the round limit with the planner off, as
  before". Each repeated the old path's test, whose defaults already had
  every switch on, the planner off or no lead, and #595 took them out.
  When a change adds a path, look at the defaults of the old path's test
  first, and give that test the check instead.
- **Read a test's input, not its title.** "gives a new time when it stops
  again after running" in `src/main/sessions/done.test.ts` called
  `stopTimes` with an empty map of known times, so it tested no "again": it
  was the first call of "keeps the time it first saw a running session
  listed as stopped", with one session fewer (#594).
- **A brief's text is tested beside its snapshot.** 49 tests in
  `src/main/roles/builtin.test.ts` check text of a brief that the snapshots
  in `src/main/roles/__snapshots__/` hold whole. #590 left them for Jacob
  to decide: taking them out loses no check today, but each names one
  issue's rule, and `vitest -u` rewrites a snapshot wholesale, so a broken
  rule could slip past it.
- **The typecheck finds a removed field only where the data has its
  type.** TypeScript flags an object literal that still sets a field a type
  lost only where the literal is checked against that type. A helper with
  no declared return type builds the old shape unnoticed: `run` in the
  `checksFailedOnHead` tests of `team.test.ts` still set a check's `state`,
  `workflow` and `url` after #598's typecheck passed, and review found it.
  It now returns a `CheckRun`. After taking a field out, search the tests
  for it by name as well.

## Known debt

Nothing yet.
