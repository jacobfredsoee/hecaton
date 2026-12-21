---
title: Fake gh helpers
summary: How an end-to-end spec shows pull request #12 on the fake `gh` with `pullRequest` and `shownRules`, takes it to a merge with `mergeableRules` and reads the merges with `merges`, lists an issue with `ghIssue` and `ghLabels`, and the `github` rules for issue #3, `SHA1`, `SHA2` and `wikiConflict`, all in `e2e/fix-setup.ts`.
updated: 2026-12-21
---

## What it does

An end-to-end spec that takes a team to a pull request, or lists issues,
gives the fake `gh` rules for what it prints ([[testing]]). The builders of
those rules, and of the pull request and the issues they print, are in
`e2e/fix-setup.ts`, so a field the app starts reading from `gh`, or a new
call on the merge path, is one change. The other helpers of `e2e/` are on
[[end-to-end-helpers]], and those of the same file for the fake `claude` and
the first team on [[fake-agents]] and [[first-team]].

## Where the code is

- `e2e/fix-setup.ts`: a pair whose pull request #12 is on GitHub as the fake
  `gh` shows it (#88).
  - `pullRequest(branch, head)`: that pull request's object, open and
    mergeable on `head`, with every field of `PR_FIELDS` in
    `src/main/forge/gh.ts`.
  - `shownRules(shown)`: takes a pull request object and gives the two rules
    by which the fake `gh` shows it, as the app asks
    (`src/main/forge/gh.ts`): `pr list -R fredsoe-io/app --head <its
    branch>` answering a list of it, and `pr view <its number> -R
    fredsoe-io/app` answering it (#418).
  - `mergeableRules(branch, head, checks)`: the fake `gh`'s rules for a
    merge of it: `shownRules` of it, `pr checks 12` with these checks, a
    green latest run on main and a `pr merge 12` that goes through.
  - `merges(scenario)`: every `gh pr merge` the fake received, in order
    (#358).
  - `ghIssue(number, title, fields)`: an issue as `gh issue list --json`
    prints it, of type `GhIssue`, which lists the fields `issuesSchema` in
    `src/main/forge/gh.ts` reads. `ghLabels(names)` is labels as it prints
    them (#370).
  - `github`: the fake `gh`'s rules for issue #3 and pull request #12 from
    the head, the checks, a conflict and the default branch's latest run,
    which the test sets, with `SHA1` and `SHA2` for heads and `RUN_URL` for
    that run.
  - `wikiConflict`: makes a commit that conflicts with `main` in one wiki
    page alone (#218).

## How it works

- **A spec that takes a team to an open, green, mergeable pull request**
  gives the fake `gh` `mergeableRules(record().branch, HEAD, checks)` with
  `setRules`, and after them the rules it had, read with
  `scenario.rules('gh')` ([[test-helpers]]). The first rule that matches
  wins ([[testing]]), so a rule a spec puts before `mergeableRules`
  answers first, as `activity`'s two rules for its second repo do, and
  the rules it had answer only what `mergeableRules` does not. `gates`
  reads the rules once, before it sets its pending and then its passed
  checks. A spec that only shows the pull request, or needs rules of its
  own around it, spreads `shownRules(pullRequest(branch, head))` and writes
  only its other rules (#418): `flow`, whose list is like `github`'s,
  `cleanup`, whose `run list` rule changes mid-test and which shows a
  second pull request, #13, with a second `shownRules` of a spread of
  `pullRequest`, and `more-skills`, `recover`, `review` and `sign-off`. No
  spec writes a `pr list --head` or a `pr view` rule by hand. The `pr list`
  rules that remain answer `[]`, as a catch-all, and show no pull request.
  A spec reads the merges the app made with `merges(scenario)`.
- **A spec that lists an issue in the fake `gh`** builds it with
  `ghIssue(number, title, fields)`, and its labels with `ghLabels(names)`.
  The defaults are issue `number` of `fredsoe-io/app`: body `''`, no labels,
  its `url` and `updatedAt` `2026-12-11T1${number}:00:00Z`. `fields` is a
  `Partial<GhIssue>` spread last, so a spec sets only what it picks, such as
  `body`, `labels` or, for an issue of another repo, that repo's `url`. No
  spec writes the object out. `GhIssue`'s `author` is optional (#430): left
  out, as in most specs, the issue has no author, so auto queue never takes
  it. `auto-queue.spec.ts` passes `author: { login }`, with a fake `gh`
  rule for each login's permission ([[forge]]). `rules()` in
  `issue-view.spec.ts` stays its own, typed with `GhIssue`.

## Decisions

- 2026-12-19 (#418): the fake `gh` shows a pull request through one
  `shownRules(shown)` in `e2e/fix-setup.ts`, next to `pullRequest`, so a
  change in how the app finds or reads a pull request is one change. It
  takes no flag: `review`, `sign-off` and `more-skills` needed only the list
  rule and now get both, and `cleanup` gets an unused `pr list --head other`
  rule for #13. Both are harmless, and a variant would need a flag. The
  `--head` rule always ends with the branch, as four of the eight copies
  did, so it matches only the pair's own branch. In `github` the `pr view`
  rule moved before the catch-all `pr list`; the two never match one call.
  Ruled out: a flag for a list-only rule; and touching the catch-all
  `pr list` rules answering `[]`, which show no pull request.
- 2026-12-17 (#358): pull request #12 on the fake `gh` is one
  `pullRequest(branch, head)`, and the rules for a merge of it one
  `mergeableRules(branch, head, checks)`, so a field the app adds to
  `PR_FIELDS`, or a new call on the merge path, is one change. Neither
  takes a flag: `github` spreads `pullRequest` and sets `mergeable` for its
  conflicting case, and a second pull request is a spread with its own
  `number` and `url`. `mergeableRules` works out the exit code of
  `pr checks` from the buckets, as `github` does ([[testing]]), which kept
  `gates`' exit code 8 for its pending check. Ruled out: a flag for the
  exit code, or `gates` patching the rule afterwards; keeping `automerge`'s
  `githubRules` as a wrapper, so every spec reads the same way; and
  `github`'s own list calling `mergeableRules`, since it differs in its
  issues, its catch-all `pr list` and its check's name.
- 2026-12-17 (#370): an issue the fake `gh` lists is one
  `ghIssue(number, title, fields)`, so a field `issuesSchema` gains is one
  change, not eleven. It lives in `e2e/fix-setup.ts` with `pullRequest`, as
  the builders of what the fake `gh` prints do, not in `test/helpers/`: it
  is e2e-only. `pair-setup.ts` imports it from there, and `fix-setup.ts`
  does not import `pair-setup.ts` back. It takes no `repo` argument: a spec
  that lists an issue of another repo passes that repo's `url`, as callers
  of `rowPair` pass what they pick. A spec that used another `updatedAt`
  takes the default, since the app only passes it on and never sorts by it
  or shows it. Ruled out: a `repo` argument for the few specs that need
  another repo; and a copy in `test/helpers/issues.ts`, which holds the unit
  tests' `rowPair`.

## Gotchas

- A rule for `gh pr checks` gives the exit code gh would give for its
  checks ([[testing]]). `mergeableRules` and `github` work it out from the
  buckets; a rule written by hand sets it itself.

## Known debt

- 2026-12-19 (#418): `fredsoe-io/app` is written out in `shownRules`,
  `mergeableRules` and `github`, all in `e2e/fix-setup.ts` and all meaning
  the fake repo. It was let go.
- 2026-12-17 (#417): the green check
  `{ name: 'Checks', bucket: 'pass', state: 'SUCCESS' }` is written six
  times as an argument of `mergeableRules` (`activity`, `automerge` twice,
  `gate-switches`, `merge`, `worker-only`), and the pending one twice. It
  is data passed to one helper, not logic, so it was let go.
- 2026-12-17 (#417): in the second test of `gate-switches` and in
  `worker-only`, the second `setRules` spreads `scenario.rules('gh')`,
  which by then holds the first `mergeableRules` list, so old rules pile up
  behind the new ones. The first match wins, so they never answer.
- 2026-12-17 (#417): seven specs still declare their own
  `const HEAD = 'abc1234567890abcdef1234567890abcdef12345'`.
- 2026-12-17 (#370): the default `updatedAt` of `ghIssue`,
  `2026-12-11T1${number}:00:00Z`, is not a valid time for an issue number of
  10 or more: `e2e/issues.spec.ts` lists #12 and #13 and gets
  `2026-12-11T112:00:00Z`. Harmless while nothing parses `updatedAt`; if
  anything sorts by it, change the default, for example to
  `2026-12-11T10:${number}:00Z` or a fixed time.
- 2026-12-17 (#370): `e2e/clarify.spec.ts` and `e2e/flow.spec.ts` import
  from `./fix-setup` in two lines, where `ghIssue` could join the existing
  import. #418 grew the import of `flow.spec.ts` and left the second line.
- 2026-12-16 (#350): `e2e/flow.spec.ts` declares its own `SHA1` and `SHA2`,
  with the values `e2e/fix-setup.ts` exports, and
  `src/main/pairs/team.test.ts` declares `SHA1` in eight `describe` blocks
  and `SHA2` in five of them. They are
  arbitrary fake heads that need not change together, as `flow.spec.ts`
  builds its own `gh` rules, not copied logic, so they were let go.
