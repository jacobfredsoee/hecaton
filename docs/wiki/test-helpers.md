---
title: Test helpers
summary: The helpers tests share in test/helpers/, the builders that stay in their test file and when a copy becomes an issue, why a window test cannot import a helper, how a test keeps a fake's rules when it changes them, and how a test makes an agent's start fail.
updated: 2026-12-17
---

## What it does

Tests build their data, and read the Markdown the app ships, with small
helpers. What more than one test file uses is in `test/helpers/`, one file
per kind. A builder that one file uses stays in that file. The builders of
a team's data, the agents pane's view, a team's log and the service, team
source and role file of `agents.test.ts`, are on [[team-test-builders]].
How a test reads a shipped skill with `shippedSkill`, or one step of a brief
with `stepOf`, is on [[skill-and-brief-tests]]. The kinds of tests, the fake
programs and the pre-PR checks are in [[testing]], and the helpers only the
end-to-end specs share, in `e2e/`, are on [[end-to-end-helpers]].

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
  - `agents.ts`: `pairView`, `pairDescription` and `teamQuestion`, the
    agents pane's view of a team ([[team-test-builders]]).
  - `events.ts`: `agentEvent` and `appEvent`, a line of a team's log
    ([[team-test-builders]]).

## How it works

- A test builder lives in the test file that uses it, such as `issue()` and
  `pairOf()` in `issue-list.test.ts`. What several files share goes in
  `test/helpers/`, such as `rowPair()`, which `issue-list.test.ts` and
  `label-filter.test.ts` both use. Each file there opens with a one-line
  comment that says what it holds, and finds the folders it needs from its
  own `__dirname`, as `fakes.ts` and `skills.ts` do. Tests import it by
  relative path, such as
  `import { shippedSkill } from '../../../test/helpers/skills'`. A window
  test, in `src/renderer/`, cannot (see Gotchas).
- A builder takes a `Partial` of its type, spread last over its defaults,
  whether it is in `test/helpers/`, as `rowPair()` and the builders in
  `agents.ts` are, or stays in its test file, as `setup()` and `pairSource()`
  in `agents.test.ts` do. Its defaults are one ordinary case. A test file
  whose tests pick the same fields again and again keeps a thin wrapper
  that sets only those, as the four files that use `agents.ts` do
  ([[team-test-builders]]). Other tests call the builder directly, as the
  tests of `rowPair()` do, such as `rowPair({ status })`.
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

## Gotchas

- **A window test cannot import from `test/helpers/`.** `tsconfig.web.json`
  is `composite` and includes only `src/renderer/src/**`, `src/shared/**`
  and `src/preload/*.d.ts`, so `tsc -p tsconfig.web.json`, and an editor
  that uses that project, fails on the import with TS6307 ("is not listed
  within the file list of project"). `npm run typecheck` does not show it,
  because it passes `--composite false` ([[testing]]). So a test in
  `src/renderer/` keeps its own builders, as `PairStrip.test.tsx` does
  (#359). The tests of the main process, `e2e/` and `test/` are in
  `tsconfig.node.json`, which includes `test/**`, and import the helpers.

## Known debt

- 2026-12-17 (#417): `rules()`, `calls()` and `typed()` on `FakeScenario`
  in `test/helpers/fakes.ts` take any error reading their file as "nothing
  yet", not only a missing file. `readSessions` in the same file tells
  `ENOENT` apart and throws the rest.
