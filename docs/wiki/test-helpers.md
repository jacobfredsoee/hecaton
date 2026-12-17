---
title: Test helpers
summary: The helpers tests share in test/helpers/, the builders of the agents pane's view of a team, the builders that stay in their test file, such as the service, team source and role file of agents.test.ts, and when a copy becomes an issue, why a window test cannot import a helper, how a test keeps a fake's rules when it changes them, and how a test makes an agent's start fail.
updated: 2026-12-17
---

## What it does

Tests build their data, and read the Markdown the app ships, with small
helpers. What more than one test file uses is in `test/helpers/`, one file
per kind. A builder that one file uses stays in that file. How a test reads
a shipped skill with `shippedSkill`, or one step of a brief with `stepOf`,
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
  - `agents.ts`: the agents pane's view of a team ([[agents-pane]]), for
    the main-process tests: `pairView(change)`, a `PairAgentsView`, built on
    `pairDescription(change)`, its `PairDescription`, and
    `teamQuestion(change)`, a `TeamQuestion` ([[questions]]). The tests of
    `team-status`, `activity`, `needs` and `automerge` build through them.
- `src/renderer/src/agents/PairStrip.test.tsx`: `pair()` and `asked()`, the
  window's own copy of `pairView()` and `teamQuestion()` (see Gotchas).
- `src/main/sessions/agents.test.ts`: `setup(change)`, every `AgentService`
  of the file; `pairSource(change)`, every team's source for the agents pane
  (a `PairAgentsSource`, [[agents-pane]]); and `roleFile(text, file)`, a
  parsed role file ([[role-files]]).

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
  that sets only those, as the
  four files that use `agents.ts` do: `activity.test.ts` maps its states to
  `description.agents`, `team-status.test.ts` adds its agents, timeline and
  merge, and `automerge.test.ts` calls
  `pairDescription({ phase, label: phase })`. Other tests call the builder
  directly, as the tests of `rowPair()` do, such as `rowPair({ status })`.
- `pairView()` and `pairDescription()` default to a running team in review,
  with pull request 12, round 1 of 3, no merge, `approver: 'team'`, and no
  agents, questions or timeline. `teamQuestion()`'s default is the worker's
  open question with the taskmaster.
- `pairView()`'s `change.description` replaces the whole description, so a
  wrapper that sets a part of it passes `pairDescription({ ... })`, as
  `activity.test.ts` does. A test that needs no pull request sets
  `pullRequest: null`, as `needs.test.ts` does, since `listNeeds` falls back
  to the description's number for its "ready to merge" text when there is no
  merge ([[notifications]]).
- `setup(change)` in `agents.test.ts` builds a service on a new
  `FakeSessionRunner` and `fakePtySpawner()` for the projects `app` and
  `web`. Its terminals call `terminalExited` when they exit, and its
  `checkEnvironment`, a `vi.fn()` like `onChange`, reports "gh is not signed
  in", which only the environment test reads. A test passes what it needs
  in `change`, such as its own `project` lookup or `pairAgents`.
  `pairSource()` defaults to a running team `pair-1` on `o/app#3` with no
  agents, events or merge. `roleFile(text, file)` returns a `RoleFile`, as
  `roleFile(text)` in `bar-brief.test.ts` does; a test adds `source` and
  `file` for a `LoadedRole`.
- A test that adds sessions before the service exists takes `runner` from
  `setup({ pairAgents: () => [source] })` and declares `source` below, as
  the gates (#89), emblems (#200) and taskmaster (#211) tests do: the
  constructor never calls `pairAgents`, so it is first read by a method the
  test calls once `source` exists, such as `selectProject`, `refresh` or
  `view`. A service made again on the same sessions passes the first
  one's `runner` in `change`, as `doneSetup` and the #144 talk test do, and
  `talkSetup`'s `make` its `terminals` too, so only the first hears exits.
- Two copies of a builder in two test files are fine, such as `repo(name)` in
  `issue-list.test.ts` and `projectBoxText.test.ts`. A third copy is filed as
  an issue labelled `tech-debt`, by the rule of three (decision 38, see
  [[decisions]]), such as #281, which made three copies of the row's view of
  a pair one `rowPair()`.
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
- 2026-12-17 (#359): the agents pane's view of a team, its description and a
  question in it are built for the main-process tests in one place,
  `test/helpers/agents.ts`, and each test file keeps a thin wrapper, so the
  next field the view or a question gains is added once. The defaults are
  those of `PairStrip`'s and `team-status`'s builders, a team in review with
  pull request 12. Three of the five copies used pull request 12, so with
  these defaults `automerge`'s wrapper passes only `phase` and `label`, as
  the issue asked. The gain is the one place: the net is about 13
  lines, not the 130 the issue estimated, as the wrappers keep their own
  agents and timelines. Ruled out: the five builders that changed together
  with `clarify`, `approver`, `autoMerge`, `lead` and `note`; and widening
  `tsconfig.web.json` to `test/` for `PairStrip.test.tsx`, which was not
  part of the issue (see Gotchas).
- 2026-12-17 (#361): every `AgentService` in `agents.test.ts` is built with
  `setup(change)` and every team's source with `pairSource(change)`, kept in
  that file since only it uses them, so a new option or field is added
  once. The other 14 services, most with quiet options before, now take
  `setup()`'s defaults for what they do not pass. Ruled out: an empty
  default environment check, which would change the environment test;
  `checkEnvironment: async () => []` in each place, a copied line no
  assertion reads; and a `setup()` that returns the runner it was given,
  more code than its three callers need.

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
- 2026-12-17 (#419): `pair()` and `asked()` in
  `src/renderer/src/agents/PairStrip.test.tsx` are a second copy of
  `pairView()` and `teamQuestion()`, with the description written out. Two
  copies, so they were let go. A third in a window test is filed as
  `tech-debt`, and its fix is to let the window's tests reach `test/helpers/`
  (see Gotchas), not a third builder.
- 2026-12-17 (#419): `teamQuestion()`'s default `time` in
  `test/helpers/agents.ts` is `2026-12-15T10:05:00Z`, without milliseconds,
  while the tests around it write `.000Z`. No test reads the default.
- 2026-12-17 (#421): `setup(change)` in `agents.test.ts` returns its own
  `runner`, `pty`, `terminals`, `onChange` and `checkEnvironment` even when
  `change` replaces them, and still makes ones nothing uses:
  `setup({ runner }).runner` is not the `runner` passed in. No caller reads
  a replaced one. Its `exits` no test reads; #406 drops it.
- 2026-12-17 (#421): the gates (#89) and emblems (#200) tests in
  `agents.test.ts` use `source` in a closure above its `const` line. Their
  sources do not need the runner, so they could be declared first.
- 2026-12-17 (#421): a team's agent in `agents.test.ts` is written out in
  five literals and two `agent()` builders; `pairAgent(change)` is #423.
  `roleFile` is the third parse-and-unwrap of a role file, with
  `bar-brief.test.ts` and `e2e/pair-setup.ts`; #422 moves it to
  `test/helpers/roles.ts`.
