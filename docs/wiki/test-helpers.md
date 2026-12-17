---
title: Test helpers
summary: The helpers tests share in test/helpers/, the builders that stay in their test file and when a copy becomes an issue, how a test builds a team's log, how a test keeps a fake's rules when it changes them, and how a test makes an agent's start fail.
updated: 2026-12-17
---

## What it does

Tests build their data with small helpers. What more than one test file
uses is in `test/helpers/`, one file per kind. A builder that one file uses
stays in that file. How a test reads a shipped skill or one step of a brief
is on [[skill-and-brief-tests]]. The kinds of tests, the fake programs and
the pre-PR checks are in [[testing]], and the helpers only the end-to-end
specs share, in `e2e/`, are on [[end-to-end-helpers]].

## Where the code is

- `test/helpers/`: what more than one test file uses, one file per kind:
  - `fakes.ts`: the fake programs in `test/fakes/` ([[testing]]).
    `FAKES_BIN`, `FAKE_LOGIN_SHELL`, `createFakeScenario` (a scenario folder
    that says what the fake `claude` and `gh` answer), `createFakeShell` and
    `isRunning`. The `FakeScenario` it returns changes what the fakes
    answer with `setRules`, `untrust`, `attachPrints`, `updateSession` and
    `removeSession`, and reads what they hold and did with `rules`,
    `calls`, `typed`, `briefs`, `sessions` and `caffeinates`.
  - `fake-forge.ts`: `FakeForge`, an in-memory `Forge`.
  - `fake-runner.ts`: `FakeSessionRunner`, an in-memory `SessionRunner`,
    whose `start` throws `WorkspaceNotTrustedError` for a folder in its
    `untrusted` set.
  - `fake-pty.ts`: `FakePty` and `fakePtySpawner`, an in-memory
    pseudo-terminal.
  - `git.ts`: `git`, `tempFolder`, `createRepo` and `createRepoWithOrigin`,
    for temporary git repositories. `tempFolder(prefix)` is also how any
    test makes a temporary folder, with a `hecaton-` prefix, and removes it
    with its `cleanup()` ([[test-folders]]).
  - `skills.ts`: `shippedSkill(name)`, a shipped skill read for the tests that
    check it ([[skill-and-brief-tests]]).
  - `issues.ts`: `rowPair(fields)`, the row's view of a pair
    (`IssueRow['pair']`) for the issue list's tests ([[issue-list]]).
  - `events.ts`: `agentEvent(time, agent, type, fields, rejected)` and
    `appEvent(time, type, fields)`, a line of a team's log as the reader
    gives it (`TeamEvent`, [[event-log]]), for the tests of the team's
    decisions.

## How it works

- A test builder lives in the test file that uses it, such as `issue()` and
  `pairOf()` in `issue-list.test.ts`. What several files share goes in
  `test/helpers/`, such as `rowPair()`, which `issue-list.test.ts` and
  `label-filter.test.ts` both use. Each file there opens with a one-line
  comment that says what it holds, and finds the folders it needs from its
  own `__dirname`, as `fakes.ts` and `skills.ts` do. Tests import it by
  relative path, such as
  `import { shippedSkill } from '../../../test/helpers/skills'`.
- Two copies of a builder in two test files are fine, such as `repo(name)` in
  `issue-list.test.ts` and `projectBoxText.test.ts`. A third copy is filed as
  an issue labelled `tech-debt`, by the rule of three (decision 38, see
  [[decisions]]), such as #281, which made three copies of the row's view of
  a pair one `rowPair()`, and #360, which made the builders of a team's log
  event in eleven test files `agentEvent` and `appEvent`.
- A copy counts only when it would change with the others. Three builders
  write a role's `title` from its name with the same expression as
  `capitalized` ([[architecture]]): the `roleEmblem (#200)` test in
  `src/shared/emblems.test.ts`, `agent()` in `src/main/pairs/requests.test.ts`
  and `role()` in `src/main/projects/roles.test.ts`. They make fixture data
  whose title each test picks, not text the app shows, so they would not
  change with the display rule and do not call the helper (#325).
- The tests of a team's decisions, such as `team.test.ts`,
  `requests.test.ts` and `hold.test.ts` in `src/main/pairs/` and
  `agents.test.ts` in `src/main/sessions/`, feed them a team's log built
  with `agentEvent` and `appEvent`. `agentEvent` gives an agent the role of
  its id up to the first dash, `worker` for `worker-1`. Each file passes the
  time its own way, and wraps the helpers in short builders, such as
  `report(agent, type, fields, rejected)` and `app(type, fields)`:
  - `team`, `describe`, `questions`, `librarian`, `requests`, `lead` and
    `hold` step an `at()` clock. All but `requests` and `hold` set it back
    with `clock = 0` in their tests.
  - `gates.test.ts` steps its clock inside `verdict()`, with no `at()`.
  - `clarify.test.ts` and `messages.test.ts` use fixed times.
  - The two `line()` builders in `src/main/sessions/agents.test.ts` take
    the second as an argument.
- A test that changes a fake's rules mid-test and keeps the old ones reads
  them with `scenario.rules(program)` and passes them after its new ones
  to `setRules`: the first rule that matches wins ([[testing]]). It
  returns `[]` before any rules were set. No test names the fake's
  `<program>.json` itself (#358).
- A test of `PairService` makes an agent's start fail with
  `runner.untrusted.add(repo.path)` on its `FakeSessionRunner`: every agent
  of a team starts in the project's base folder ([[agent-start]]), which is
  `repo.path` in `src/main/pairs/service.test.ts`, so the next start throws
  `WorkspaceNotTrustedError`. `runner.untrusted.clear()` lets the start after
  it go through. The tests of a failed start that is tried again after a
  minute do this ([[team-agent-starts]]).

## Decisions

- 2026-12-17 (#358): a fake's current rules are read in one place,
  `rules(program)` on `FakeScenario`, next to `setRules`, which returns
  `[]` when the file is not there yet, as `loadRules` in
  `test/fakes/fake-program.cjs` does, with the `try`/`catch` of `calls()`
  and `typed()` in the same file. Ruled out: the eleven
  `JSON.parse(readFileSync(join(scenario.dir, 'gh.json'), 'utf8'))` in the
  specs, which each named the fake's file; and `existsSync`, the fake
  program's style, not this file's.
- 2026-12-17 (#360): a team's log event is built for the tests in one
  place, `test/helpers/events.ts`, so a change to `TeamEvent` or to the rule
  that gives an agent its role is made once, not in eleven files. The helpers
  take the time and own no clock. They return the narrow variant
  (`Extract<TeamEvent, { kind: 'agent' }>`, or `'app'`), so a builder that
  needs an agent's line gets it with no cast, and take `rejected` as
  `RejectReason | null`, not a `string` cast `as never`. Ruled out: a shared
  clock, which would tie the files' times together; and moving the
  `{ kind: 'agent' | 'app' }` literals in `src/main/events/log.test.ts`,
  `src/main/pairs/events.test.ts` and `src/main/pairs/service.test.ts`,
  which are mostly what a test expects the reader to give back, not input.

## Gotchas

- A wrapper of `agentEvent` or `appEvent` whose events go into one array
  with the other kind is annotated `: TeamEvent`. Without it, an array of
  `report()`s is inferred as agent lines only, and pushing an `app()` onto
  it fails to typecheck, as it did in `team.test.ts` (#360).

## Known debt

- 2026-12-17 (#420): `agentEvent` and `appEvent` in `test/helpers/events.ts`
  cast `line` `as never`, so a misspelt event `type` or field in a test
  still compiles, as it did in each copy before. A typed `type` would cost
  the wrappers their plain `string`.
- 2026-12-17 (#420): the `inTimeOrder (#261)` tests in
  `src/main/events/log.test.ts` keep their own `report(time, type)` and
  `app(time, type)` builders of a team's log. Let go: they are typed exactly,
  with `AgentEventType` and `AppEventType` and no cast, so they break at
  compile time on a change to `TeamEvent`, which the helpers' cast would
  hide.
- 2026-12-17 (#417): `rules()`, `calls()` and `typed()` on `FakeScenario`
  in `test/helpers/fakes.ts` take any error reading their file as "nothing
  yet", not only a missing file. `readSessions` in the same file tells
  `ENOENT` apart and throws the rest.
- 2026-12-15 (#295): a pair as the agents pane shows it, `PairAgentsView`,
  has a test builder in three files that would change together when it gains a
  field, as `clarify` did: `pair()` in
  `src/renderer/src/agents/PairStrip.test.tsx`, `view()` in
  `src/main/pairs/team-status.test.ts` and `pair()` in
  `src/main/projects/activity.test.ts`, plus literals written out in
  `src/main/sessions/agents.test.ts`. Not filed: it is for the #237 sweep.
