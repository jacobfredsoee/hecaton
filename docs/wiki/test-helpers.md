---
title: Test helpers
summary: The helpers tests share in test/helpers/, the one build of the agent commands, the one reader of a parse result and the one parsed role file, the builders that stay in their test file and when a copy becomes an issue, why a window test cannot import a helper, how a test reaches the fakes' files and calls only through FakeScenario, and how it keeps a fake's rules when it changes them.
updated: 2026-12-29
---

## What it does

Tests build their data, and read the Markdown the app ships, with small
helpers. What more than one test file uses is in `test/helpers/`, one file
per kind. A builder that one file uses stays in that file. The builders of
a team's data, the agents pane's view and the service, team source and team
agent of `agents.test.ts`, are on [[team-test-builders]], and those of a
team's log on [[team-log-builders]].
The builders at the top of `src/main/pairs/service.test.ts`, such as a team
in review and green checks, are on [[pair-service-tests]]. How a test reads
a shipped skill with `shippedSkill`, or one step of a brief with `stepOf`,
is on [[skill-and-brief-tests]]. The kinds of tests, the fake
programs and the pre-PR checks are in [[testing]], and the helpers only the
end-to-end specs share, in `e2e/`, are on [[end-to-end-helpers]], and the
builders of what the fake `gh` prints, such as `pullRequest` and `ghIssue`,
on [[fake-gh-helpers]].

## Where the code is

- `test/helpers/`: what more than one test file uses, one file per kind:
  - `fakes.ts`: the fake programs in `test/fakes/` ([[testing]]).
    `FAKES_BIN`, `FAKE_LOGIN_SHELL`, `createFakeScenario` (a scenario folder
    that says what the fake `claude` and `gh` answer, and an `env` that puts
    the fakes first on the `PATH`, and on Windows names them as test
    programs, and names the fake's `claude-home` in
    `HECATON_E2E_CLAUDE_DIR`), `fakeProgramsEnv()`, the variables that name
    Node with each fake's script ([[checks-on-windows]]), `createFakeShell`,
    `isRunning`, and two free functions: `jsonLines(file)`, the one reader
    of the fakes' JSON Lines files, and `flagValue(args, flag)`, the value
    after a flag in a call's arguments. The `FakeScenario` it returns
    changes what the fakes answer with `setRules`, `untrust`,
    `attachPrints`, `attachReportsSize`, `statusLine`, `updateSession`,
    `removeSession`, `converse`, which gives a fake session a transcript,
    as its first message does, so a restart on another model resumes it
    (#573, [[restart-on-model]]), and `failSession`, which lists a session
    as failed with its reason in its job state (#574,
    [[claude-code-failed-sessions]]), runs
    a command under the scenario's environment with `run`, and reads what
    they hold and did with `rules`, `calls`, `starts`, `typed`, `briefs`,
    `sessions` and `caffeinates`. Its `claudeDir` is the fake's
    `claude-home`, which a test gives the runner as its `claudeDir`.
  - `modes.ts`: `expectMode(path, mode)`, a file's permission bits, which
    checks nothing on Windows ([[checks-on-windows]]).
  - `fake-forge.ts`: `FakeForge`, an in-memory `Forge`.
  - `fake-runner.ts`: `FakeSessionRunner`, an in-memory `SessionRunner`,
    whose `start` throws `WorkspaceNotTrustedError` for a folder in its
    `untrusted` set, and whose `logs` returns what its `output` map holds
    for a session, an empty string when it holds nothing, and throws for a
    session not listed (#305). Its `conversationToResume` answers what its
    `conversations` map holds for a session, by id: the session id to
    resume, null for none, or an error it throws; a session not there has
    its own conversation (#573).
  - `fake-pty.ts`: `FakePty` and `fakePtySpawner`, an in-memory
    pseudo-terminal.
  - `git.ts`: temporary folders and git repositories, with `git`,
    `tempFolder`, `createRepo`, `createRepoWithOrigin`, `useGitHubOrigin`
    and `withoutGitRepo` ([[test-repos]]).
  - `skills.ts`: `shippedSkill(name)`, a shipped skill read for the tests that
    check it, and `appProtocolIn(text)`, the app's commands, placeholders and
    markers found in it ([[skill-and-brief-tests]]).
  - `issues.ts`: `rowPair(fields)`, the row's view of a pair
    (`IssueRow['pair']`) for the issue list's tests ([[issue-list]]).
  - `agents.ts`: `pairView`, `pairDescription` and `teamQuestion`, the
    agents pane's view of a team ([[team-test-builders]]).
  - `events.ts`: `agentEvent` and `appEvent`, a line of a team's log,
    `askedLibrarian`, the lead's question to a librarian and the app's start
    of `librarian-q1` for it, and `ledApproval`, a led team's log as far as
    its approval ([[team-log-builders]]).
  - `roles.ts`: `roleFile(text, file)`, a role file's text parsed
    ([[role-files]]): it returns the `RoleFile` or throws the parser's
    reason, since the role files the tests write and the app ships are always
    valid. `agents.test.ts`, `bar-brief.test.ts` and `builtInSkills` in
    `e2e/pair-setup.ts` use it. `format.test.ts` calls `parseRoleFile`
    itself, because it tests the parser and its errors.
  - `cli.ts`: the agent commands ([[agent-commands]]) for the tests.
    `buildCommands()` builds them with Vite, as `vite.cli.config.mts` says,
    into a temporary folder and returns it (`path`, `cleanup()`), for the
    four tests of the built commands ([[building-agent-commands]]). `parsed(result)` returns what a parser in
    `src/cli/*-args.ts` returned when it had to succeed, and throws its
    `error` when it did not; `parseError(result)` returns the message of
    what it refused, and throws when it accepted.

## How it works

- A test builder lives in the test file that uses it, such as `issue()` and
  `pairOf()` in `issue-list.test.ts`. A builder only the end-to-end specs use,
  of what the fake `gh` prints, is in `e2e/fix-setup.ts`
  ([[fake-gh-helpers]]). What several files share goes in
  `test/helpers/`, such as `rowPair()`, which `issue-list.test.ts` and
  `label-filter.test.ts` both use. Each file there opens with a one-line
  comment that says what it holds, and finds the folders it needs from its
  own `__dirname`, as `fakes.ts` and `skills.ts` do. Tests import it by
  relative path, such as
  `import { shippedSkill } from '../../../test/helpers/skills'`. A window
  test, in `src/renderer/`, cannot (see Gotchas).
- A builder takes a `Partial` of its type, spread last over its defaults,
  whether it is in `test/helpers/`, as `rowPair()` and the builders in
  `agents.ts` are, or stays in its test file, as `setup()`, `pairSource()` and
  `pairAgent()` in `agents.test.ts` do. Its defaults are one ordinary case. A test file
  whose tests pick the same fields again and again keeps a thin wrapper
  that sets only those, as the four files that use `agents.ts` do
  ([[team-test-builders]]). Other tests call the builder directly, as the
  tests of `rowPair()` do, such as `rowPair({ status })`.
- Two copies of a builder in two test files are fine, such as `repo(name)` in
  `issue-list.test.ts` and `projectBoxText.test.ts`. A third copy is filed as
  an issue labelled `tech-debt`, by the rule of three (decision 38, see
  [[decisions]]), such as #281, which made three copies of the row's view of
  a pair one `rowPair()`, and #360, which made the builders of a team's log
  event in eleven test files `agentEvent` and `appEvent`, and #480, which
  made four hand copies of the lead asking a librarian `askedLibrarian`. The
  rule holds inside one file too: #364 made four `inReview()`s and about a dozen inline
  blocks in `service.test.ts` the builders at its top
  ([[pair-service-tests]]).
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
  returns `[]` before any rules were set.
- The four `src/cli/*-args.test.ts` files keep `ok` and `error` as one-line
  wrappers over their own parser, such as
  `const ok = (argv: string[]) => parsed(parseReportArgs(argv))`, so their
  call sites read the same. A test that has a result in hand calls `parsed`
  itself. The contract they read is `T | { error: string }`, the one
  `parseOrExit` in `src/cli/command.ts` reads ([[agent-commands]]). Since
  #378, no test outside `test/helpers/cli.ts` writes `'error' in result`, and
  none calls Vite's `build` except through `buildCommands`.
- A test reaches the fakes' state through `FakeScenario`. Since #358 and
  #368 it names none of `<program>.json`, `calls.jsonl`,
  `claude-typed.jsonl` or `claude-statusline.json`, and does not write the
  `run` wrapper itself. Other files of the fake are still named in
  `e2e/fix-setup.ts`, a shared helper, and in one test (see Known debt). `scenario.run` is a function over the
  scenario's own `env`, so `new GhCliForge(scenario.run)` works unbound.
  `scenario.starts()` is the arguments of each `claude --bg` call, in
  order, and `flagValue(start, '--model')` reads a flag from one. A test
  that needs more of the call, such as its `cwd`, reads `calls()`
  (`pairs.spec.ts`), and one that checks where a flag sits among the
  arguments keeps `indexOf` (`claude.test.ts`, `--settings` before the
  prompt). `scenario.statusLine(canned)` writes what Claude Code pipes to
  the status line, for the fake to print.
- The fakes' JSON Lines files (`calls`, `typed`, and `requests` in
  `e2e/fix-setup.ts`) are read with `jsonLines`, which reads a file that is
  not there yet as no lines and throws on any other error, as
  `readSessions` does.

## Decisions

- 2026-12-19 (#422): a parsed role file is made in one place, `roleFile` in
  `test/helpers/roles.ts`, so a change to what `parseRoleFile` returns is one
  edit in the tests. It takes the file name as an argument, so
  `bar-brief.test.ts`, which used to fix `role.md` inside its own copy,
  passes `'role.md'` at each call. Ruled out: moving it into `cli.ts` beside
  `parsed`, which reads the agent commands' `T | { error }` contract, not the
  role parser's `{ ok }` one; and having `format.test.ts` use it, since that
  test reads the error case.

- 2026-12-17 (#378): the build of the agent commands for the tests, and the
  reading of a parser's result, are each in one place, `test/helpers/cli.ts`,
  so a change to how the commands are built or to the parse contract is one
  edit in the tests. The folder comes from `tempFolder`, not a new recipe.
  `parseError` takes `object` so it needs no type parameter, and `parsed`
  keeps one so the caller gets the parser's own success type. Ruled out:
  removing `ok` and `error` from the argument tests, which would change
  about fifty call sites for no gain; and moving `exec = promisify(execFile)`
  into the helper, which each test's own run helper uses and the build does
  not.
- 2026-12-17 (#358): a fake's current rules are read in one place,
  `rules(program)` on `FakeScenario`, next to `setRules`, which returns
  `[]` when the file is not there yet, as `loadRules` in
  `test/fakes/fake-program.cjs` does. Ruled out: the eleven
  `JSON.parse(readFileSync(join(scenario.dir, 'gh.json'), 'utf8'))` in the
  specs, which each named the fake's file; and `existsSync`, the fake
  program's style, not this file's.
- 2026-12-17 (#368): `FakeScenario` hides the fakes' state from the tests:
  `run`, `starts()` and `statusLine` join `rules`, and `jsonLines` is the one
  reader of the JSON Lines files, so how the app starts a session (`--bg`,
  `--flag value`) and the fakes' file names each change in one place, not in
  about thirty lines of nineteen files. `starts()` returns only the
  arguments, as `flagValue` needs. `jsonLines` throws on any error but
  `ENOENT`, where `calls()` and `typed()` took any error as "nothing yet",
  so a broken file fails the test. Ruled out: a `starts()` that returns the
  whole call, which no test but one needs; and a local `starts()` in each
  spec.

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

- 2026-12-28 (#568): `e2e/answer.spec.ts` checks a mode with an inline
  guard, `if (process.platform !== 'win32')`, a second copy of
  `expectMode` in `test/helpers/modes.ts`, which a spec cannot use since it
  calls Vitest's `expect`. A third copy in a spec would call for a
  Playwright twin of `expectMode`.
- 2026-12-19 (#484): in `src/main/roles/bar-brief.test.ts` the import of
  `../../../test/helpers/roles` sits between the `./bar-brief` and
  `./format` imports, not with the other imports from outside the folder.
  Lint accepts it.
- 2026-12-17 (#443): `buildCommands` in `test/helpers/cli.ts` makes its
  temporary folder before the build and returns it only after, so when the
  build throws, the test's `out` is never set and its `afterAll` leaves the
  folder behind. It only matters when the build fails; a `try`/`catch` that
  calls `cleanup()` and rethrows would close it.
- 2026-12-17 (#433): `seed` in `e2e/agents-scroll.spec.ts` writes
  `claude-sessions.json` itself, the one test that names a fake's file.
  `FakeScenario` has no member that seeds sessions.
- 2026-12-17 (#417, #433): `rules()` and `briefs()` on `FakeScenario` in
  `test/helpers/fakes.ts` take any error reading their file as "nothing
  yet", not only a missing file. `readSessions` and `jsonLines` in the same
  file tell `ENOENT` apart and throw the rest. A reader of one JSON file
  that does the same would settle both.
- 2026-12-17 (#433): the test named "under the caller own" in
  `test/helpers/fakes.test.ts` means the scenario's environment over the
  caller's, but it does not show that this order wins: a caller `PATH` that
  loses to the fakes' would pass too.
