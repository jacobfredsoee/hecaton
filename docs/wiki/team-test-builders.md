---
title: Team test builders
summary: How the main-process tests build a team's data: the agents pane's view of a team and a question in it, a line of a team's log, the facts and pull request head of team.test.ts, and the service, team source and team agent of agents.test.ts, with their defaults.
updated: 2026-12-19
---

## What it does

The tests of the main process build a team's data with builders: the agents
pane's view of a team and a question in it, and a line of a team's log, in
`test/helpers/`, and the service, a team's source and a team's agent in
`agents.test.ts`, the one file that uses them. The builders of a
`PairService` test, a team in review, its checks and its pull request, are
on [[pair-service-tests]]. Where a builder goes, how it takes its changes,
and when a copy becomes an issue are on [[test-helpers]].

## Where the code is

- `test/helpers/agents.ts`: the agents pane's view of a team
  ([[agents-pane]]), for the main-process tests: `pairView(change)`, a
  `PairAgentsView`, built on `pairDescription(change)`, its
  `PairDescription`, and `teamQuestion(change)`, a `TeamQuestion`
  ([[questions]]). The tests of `team-status`, `activity`, `needs` and
  `automerge` build through them.
- `test/helpers/events.ts`: `agentEvent(time, agent, type, fields,
  rejected)` and `appEvent(time, type, fields)`, a line of a team's log as
  the reader gives it (`TeamEvent`, [[event-log]]), for the tests of the
  team's decisions; and `askedLibrarian(time, text, message)`, the lead's
  question to a librarian: its `ask-librarian` request and the app's
  `request-done` that started `librarian-q1` for it ([[asking-a-librarian]]).
- `src/renderer/src/agents/PairStrip.test.tsx`: `pair()` and `asked()`, the
  window's own copy of `pairView()` and `teamQuestion()` (see Known debt).
- `src/main/sessions/agents.test.ts`: `setup(change)`, every `AgentService`
  of the file; `pairSource(change)`, every team's source for the agents pane
  (a `PairAgentsSource`, [[agents-pane]]); and `pairAgent(change)`, every
  agent of such a team (`PairAgentsSource['agents'][number]`). Its role files come from
  `roleFile` in `test/helpers/roles.ts` ([[test-helpers]]).
- `src/main/pairs/team.test.ts`: the fixtures at the top of the file, beside
  `worker()` and `reviewer()`: `head(change)`, a `PullRequestHead`;
  `lead(change)` and `planner(change)`, the `TeamAgentFacts` of those two
  roles; `otter`, `owl` and `heron(change)`, the made-up roles of the
  after-step tests; `signedOff()`, a team's log up to the worker's sign-off;
  and the `HEAD` constant they default to.

## How it works

- The four files that use `agents.ts` each keep a thin wrapper:
  `activity.test.ts` maps its states to `description.agents`,
  `team-status.test.ts` adds its agents, timeline and merge, and
  `automerge.test.ts` calls `pairDescription({ phase, label: phase })`.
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
- `askedLibrarian(time, text, message)` returns the two lines as the tuple
  `[request, done]`, so `const [, done] = ...` keeps its types with no cast.
  Both carry the one `time` the caller gives, and `message` defaults to
  `001-taskmaster-1-to-librarian-q1.md`. The app line's `text` is the app's
  own wording, `asked librarian-q1 the question in <message>.`.
  `librarian.test.ts` (`ask`), `questions.test.ts` (`askLibrarian`, with its
  `002-...` file), `requests.test.ts` (`started`) and `describe.test.ts` call
  it. `requests.test.ts` keeps its own `ask()` for the tests that need the
  request alone.
- `setup(change)` in `agents.test.ts` builds a service on a new
  `FakeSessionRunner` and `fakePtySpawner()` for the projects `app` and
  `web`. Its terminals call `terminalExited` when they exit, and its
  `checkEnvironment`, a `vi.fn()` like `onChange`, reports "gh is not signed
  in", which only the environment test reads. A test passes what it needs
  in `change`, such as its own `project` lookup or `pairAgents`.
  `pairSource()` defaults to a running team `pair-1` on `o/app#3` with no
  agents, events or merge. `pairAgent()` defaults to the worker `worker-1`
  on session `bbbbbbb1`, `startedAt: 1`, `step: 'build'`, `model: null` and
  `effort: null`, and a test passes only what differs, such as
  `pairAgent({ model: 'sonnet' })`. The `agent(id, sessionId)` builders of
  three tests keep their own rules, the role from the id and the step from
  the role, and build through `pairAgent({ id, role, sessionId, step })`.
  A test builds a role with `roleFile(text, file)`
  from `test/helpers/roles.ts`, which returns a `RoleFile`, and adds
  `source` and `file` for a `LoadedRole`.
- A test that adds sessions before the service exists takes `runner` from
  `setup({ pairAgents: () => [source] })` and declares `source` below, as
  the gates (#89), emblems (#200) and taskmaster (#211) tests do: the
  constructor never calls `pairAgents`, so it is first read by a method the
  test calls once `source` exists, such as `selectProject`, `refresh` or
  `view`. A service made again on the same sessions passes the first
  one's `runner` in `change`, as `doneSetup` and the #144 talk test do, and
  `talkSetup`'s `make` its `terminals` too, so only the first hears exits.

- `team.test.ts` declares each fixture once, at the top, with defaults, and a
  `describe` or test passes only the fields it is about. The defaults:
  - `head()`: pull request 12, open, on `HEAD`, checks passing, no conflict.
    A test that reads a head several times keeps it in a local constant,
    such as `failing = head({ checksFailed: true })`, since a local `head`
    would shadow the shared builder. The conflict `describe` has a one-line
    `conflicting(change)` over `head({ sha: SHA2, conflicting: true, ... })`.
  - `lead()`: `taskmaster-1`, step `lead`, started at `T0`, idle.
  - `planner()`: `planner-1`, step `before`, started at `T0 + 50_000`, idle.
    The `#211` describe passes `startedAt: T0 + 2000` and `session: busy`.
  - `otter` is a `worker()`, `owl` a started `reviewer()`, both idle;
    `heron()` is a reviewer at step `after` whose approval does not count.
  - `signedOff()` resets the clock, and its verdict carries the 7-character
    form of `HEAD`. `sameCommit` (`src/main/pairs/gates.ts`) matches a
    reported sha by a prefix of at least 7 characters, so the full form
    passes too, as the `#219` describe's copy used.
  - `SHA1` to `SHA4` stay in their `describe` blocks (#350, see
    [[end-to-end-helpers]]); `HEAD` has the value of `SHA1` only so that
    `head()` and `signedOff()` have a default.

## Decisions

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
  part of the issue (see [[test-helpers]]).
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
- 2026-12-19 (#480): "the lead asked a librarian" is built for the tests in
  one place, `askedLibrarian` in `test/helpers/events.ts`, so a change to
  what the app writes when it asks a librarian is made once, not in four
  files. Both lines carry the one `time`, where the old helpers spent two
  clock ticks; the only assertion that read the gap, `askedLine`'s expected
  request time in `librarian.test.ts`, now expects the request's own time.
  The app line's `text` is the app's real wording everywhere, as two old
  copies wrote `'asked'` and no test read it. Ruled out: the lone
  `asked-librarian` `request-done` in `messages.test.ts`, which has no request
  before it and is not this pair (see Known debt).
- 2026-12-17 (#361): every `AgentService` in `agents.test.ts` is built with
  `setup(change)` and every team's source with `pairSource(change)`, kept in
  that file since only it uses them, so a new option or field is added
  once. The other 14 services, most with quiet options before, now take
  `setup()`'s defaults for what they do not pass. Ruled out: an empty
  default environment check, which would change the environment test;
  `checkEnvironment: async () => []` in each place, a copied line no
  assertion reads; and a `setup()` that returns the runner it was given,
  more code than its three callers need.

- 2026-12-19 (#423): every agent of a team in `agents.test.ts` is built with
  `pairAgent(change)`, beside `pairSource(change)` and kept in that file,
  since only it uses it, so the next field of a team's agent (as `model` in
  #39 and `effort` in #103 were) is added once and typed on
  `PairAgentsSource['agents'][number]`. Five seven-field literals and three
  `agent(id, sessionId)` builders now pass only what differs; the third
  builder, in the Restart test ("offers Restart on the agent of a running
  team whose session is stopped"), was not named in the issue but had the
  same literal. The builders keep their role and step rules, which belong to
  the tests that use them. Ruled out: moving those rules into `pairAgent()`,
  which would have needed flags; and the talk records of `store.addTalk` in
  the file, which look alike but are not a team's agents.

- 2026-12-17 (#369): the pull request head, the lead, the planner, the
  after-step team and its signed-off log are declared once at the top of
  `team.test.ts`, so a new field of `PullRequestHead` or `TeamAgentFacts` is
  added once, not in each `describe`. Same tests, same assertions; no
  `PullRequestHead` literal with every field written out is left in the
  file. The `lead()` copies built on `worker()` were dropped: `worker()`
  already defaults to `approvalCounts: false` and `startedAt: T0`. Ruled out:
  moving `SHA1` and `SHA2` up (#350 let them go); and sharing the verdict and
  conflict `describe`s' heron with `heron()`, as it differs in its session
  fields.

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
- 2026-12-17 (#419): `pair()` and `asked()` in
  `src/renderer/src/agents/PairStrip.test.tsx` are a second copy of
  `pairView()` and `teamQuestion()`, with the description written out. Two
  copies, so they were let go. A third in a window test is filed as
  `tech-debt`, and its fix is to let the window's tests reach `test/helpers/`
  (see [[test-helpers]]), not a third builder.
- 2026-12-17 (#419): `teamQuestion()`'s default `time` in
  `test/helpers/agents.ts` is `2026-12-15T10:05:00Z`, without milliseconds,
  while the tests around it write `.000Z`. No test reads the default.
- 2026-12-17 (#421): `setup(change)` in `agents.test.ts` returns its own
  `runner`, `pty`, `terminals`, `onChange` and `checkEnvironment` even when
  `change` replaces them, and still makes ones nothing uses:
  `setup({ runner }).runner` is not the `runner` passed in. No caller reads
  a replaced one.
- 2026-12-17 (#421): the gates (#89) and emblems (#200) tests in
  `agents.test.ts` use `source` in a closure above its `const` line. Their
  sources do not need the runner, so they could be declared first.
- 2026-12-19 (#423): the two `agent(id, sessionId)` builders of the #200 emblems
  test and the Restart test in `agents.test.ts` are still the same four
  lines twice. Two
  copies are fine; a third earns a file-level builder.
- 2026-12-17 (#434): the round-limit tests in `team.test.ts` still declare a
  local `const head = failing('bbb2222')`, which shadows the shared `head()`
  builder. It was there before #369 and is harmless.
- 2026-12-17 (#434): `conflicting({ sha: SHA3, conflicting: false })` in the
  conflict `describe` of `team.test.ts` reads oddly: `head({ sha: SHA3 })`
  says it more plainly.
- 2026-12-17 (#434): the verdict and conflict `describe`s of `team.test.ts`
  each declare their own `heron` const, which shadows the top-level
  `heron()`.
- 2026-12-18 (#478): `askLibrarian()` in `src/main/pairs/questions.test.ts`
  has the name of `askLibrarian` in `PairService` (see
  [[asking-a-librarian]]), yet it only calls `askedLibrarian` for the lead's
  question and the app's start of `librarian-q1`. #480 moved the four hand
  copies of that pair into the builder, but this wrapper kept its name.
- 2026-12-19 (#489): `src/main/pairs/messages.test.ts` still builds an
  `asked-librarian` `request-done` by hand, with `text: 'asked'` and a fixed
  `request` string. It is a single line with no request before it, not the
  pair `askedLibrarian` makes, so it was let go.
