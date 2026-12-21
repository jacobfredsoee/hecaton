---
title: Team log builders
summary: How the main-process tests build a team's log in test/helpers/events.ts: agentEvent and appEvent, a line of it, askedLibrarian, the lead asking a librarian, and ledApproval, a led team's log up to its approval, and the wrappers and clocks each test file keeps.
updated: 2026-12-21
---

## What it does

The tests of a team's decisions feed them a team's log, built with the
helpers in `test/helpers/events.ts`: one line of the log, and two runs of
lines that several files need, the lead asking a librarian and a led team up
to its approval. The other builders of a team's data, the agents pane's view
and the fixtures of `team.test.ts` and `agents.test.ts`, are on
[[team-test-builders]]. Where a builder goes and when a copy becomes an
issue are on [[test-helpers]].

## Where the code is

- `test/helpers/events.ts`:
  - `agentEvent(time, agent, type, fields, rejected)` and
    `appEvent(time, type, fields)`, a line of a team's log as the reader
    gives it (`TeamEvent`, [[event-log]]).
  - `askedLibrarian(time, text, message)`, the lead's question to a
    librarian: its `ask-librarian` request and the app's `request-done` that
    started `librarian-q1` for it ([[asking-a-librarian]]).
  - `ledApproval(time)`, a led team's log as far as its approval (#507).

## How it works

- The tests of a team's decisions, such as `team.test.ts`,
  `describe.test.ts`, `requests.test.ts` and `hold.test.ts` in
  `src/main/pairs/` and `agents.test.ts` in `src/main/sessions/`, feed them
  a log built with `agentEvent` and `appEvent`. `agentEvent` gives an agent
  the role of its id up to the first dash, `worker` for `worker-1`. Each
  file passes the time its own way, and wraps the helpers in short builders,
  such as `report(agent, type, fields, rejected)` and `app(type, fields)`:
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
- `ledApproval(time)` returns seven lines, all at the one `time`:
  `taskmaster-1`'s `skip-step` request for the before step and the app's
  `request-done` that skipped it, `worker-1`'s `pr-opened` for PR #12 on
  `aaa1111` and its `waiting`, `reviewer-1`'s approving `verdict` on
  `aaa1111` and its `waiting`, and the `handoff-delivered` of that verdict
  to `worker-1`. The log reads in a stable time order (`inTimeOrder`,
  [[event-log]]), so a line a test adds after them, at that time or later,
  keeps its place, such as the lead's `needs-you`. The #507 tests of `describe.test.ts`,
  `automerge.test.ts` and `team-status.test.ts` call it, the last two with
  their own three idle agents, `taskmaster-1` at `lead`, `worker-1` at
  `build` and `reviewer-1` at `review`.

## Decisions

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
- 2026-12-21 (#507): a led team's log up to its approval is `ledApproval` in
  `test/helpers/events.ts` from the start, modelled on `askedLibrarian`,
  since three test files use it. `automerge.test.ts` and
  `team-status.test.ts` give `decideAutoMerge` and `teamStatus` a
  description that `describePair` built from it, so they test the rule of
  which question holds the team ([[questions]]). Ruled out: a hand-built
  description with `holds: false`, which would not have shown the rule.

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
- 2026-12-18 (#478): `askLibrarian()` in `src/main/pairs/questions.test.ts`
  has the name of `askLibrarian` in `PairService` (see
  [[asking-a-librarian]]), yet it only calls `askedLibrarian` for the lead's
  question and the app's start of `librarian-q1`. #480 moved the four hand
  copies of that pair into the builder, but this wrapper kept its name.
- 2026-12-19 (#489): `src/main/pairs/messages.test.ts` still builds an
  `asked-librarian` `request-done` by hand, with `text: 'asked'` and a fixed
  `request` string. It is a single line with no request before it, not the
  pair `askedLibrarian` makes, so it was let go.
- 2026-12-21 (#509): the #507 tests in `src/main/pairs/automerge.test.ts`
  ("merges a led team past its before step whose only open question is its
  lead's own...") and `src/main/pairs/team-status.test.ts` ("says a led
  team past its before step is approved...") each build the same three idle
  led agents and call `describePair` with `ledApproval` and the lead's
  `needs-you`. Two copies are fine; a third should share a builder next to
  `ledApproval`.
