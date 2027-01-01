---
title: Forge
summary: The `Forge` interface, the app's one way to GitHub: each method with what it answers, the `gh` call and the fields it asks for, who calls it, how a failed call becomes a `ForgeError`, an issue's author and `canPush`, and `FakeForge`.
updated: 2027-01-01
---

## What it does

`Forge` is the one interface through which the app reads and changes GitHub:
issues, pull requests, checks, reviews, the default branch's latest run, a
login's permission on a repo, and merging. `GhCliForge` implements it with
the `gh` command, and tests use `FakeForge` or the fake `gh`. Code outside
`src/main/forge/` never calls `gh` (`CLAUDE.md`, [[architecture]]); why the
app keeps one interface is on [[goals-and-limits]].

## Where the code is

- `src/main/forge/forge.ts`: `Forge`, `RepoRef`, `ForgeIssue`,
  `ForgePullRequest`, `PullRequestInfo`, `ChecksSummary`, `CheckRun`,
  `Review`, `Pipeline`, `OPEN_ISSUE_LIMIT` and `ForgeError`.
- `src/main/forge/gh.ts`: `GhCliForge`, the zod schemas of what `gh`
  prints, `mapIssue`, `summarizeChecks`, `pipelineStatus` and
  `toForgeError`. `ForgeErrorKind` is in `src/shared/issues.ts`, since the
  window explains each kind.
- `src/main/forge/auth.ts`: `ghSignedIn`, whether `gh` is signed in to
  github.com, for the environment check ([[environment-check]]). It runs
  `gh` itself, outside the interface, and takes its sentence for a missing
  `gh` from `notInstalled` in `platform`.
- `test/helpers/fake-forge.ts`: `FakeForge`, the in-memory `Forge`
  ([[test-helpers]]).
- Tests: `src/main/forge/gh.test.ts` and `gh-pull-requests.test.ts`, which
  run `GhCliForge` against the fake `gh` ([[testing]]).

## How it works

**The methods.** Every one takes the repo as a `RepoRef`, `owner` and
`name`, but `getIssueState`, which takes an issue key. The `--json` column
is every field the method asks `gh` for, and no more: the forge asks for no
field that nothing in the app reads (#598).

| Method | What it answers | The `gh` call | `--json` | Called by |
| --- | --- | --- | --- | --- |
| `listOpenIssues` | The repo's open issues, at most `OPEN_ISSUE_LIMIT` (500), with their author | `issue list --state open` | `number,title,body,labels,url,author` | `IssueListService` ([[issue-list]]) |
| `getIssueState` | `open` or `closed`, for any repo you can read | `issue view` | `state` | `IssueListService`, for a blocker outside the project's repos ([[blocked-by]]) |
| `canPush` | Whether a login can push to the repo (#430) | `api repos/<owner>/<name>/collaborators/<login>/permission` | none: `gh api` prints JSON | `AutoQueue` ([[auto-queue]]) |
| `listOpenPullRequests` | The open pull requests, at most 200, with the issues each closes | `pr list --state open` | `number,url,closingIssuesReferences` | `IssueListService` |
| `findPullRequest` | The pull request from a branch: an open one if there is one, else the newest | `pr list --head <branch> --state all` | `PR_FIELDS` | `PairService`, when a team waits for GitHub to show its reported pull request ([[reconciler]]) |
| `getPullRequest` | One pull request: state, head branch and commit, draft, whether it conflicts | `pr view` | `PR_FIELDS`: `number,state,headRefName,headRefOid,isDraft,mergeable,url` | `PairService`, for the merge gates ([[merge-gates]]) |
| `getChecks` | Its checks, summed up, each a `CheckRun` of `name` and `bucket`: the required ones when the repo has any, else all | `pr checks --required`, then `pr checks` | `name,bucket` | `PairService` ([[merge-gates]]) |
| `listReviews` | Its reviews, each with author, state, commit and time | `pr view` | `reviews` | `PairService` ([[approval]]) |
| `getDefaultBranchPipeline` | The latest run on the default branch: its status and URL | `run list --branch <default> --limit 1` | `status,conclusion,url` | `PairService`, for the Main healthy gate and the watch after a merge ([[merging]]) |
| `merge` | Merges and deletes the branch; GitHub refuses when the head is no longer the one given | `pr merge --<method> --delete-branch --match-head-commit <sha>` | none: it prints nothing to read | `PairService` ([[merging]]) |

**How `GhCliForge` calls `gh`.** Through `run` in the platform module, with
an argument array, never a shell string ([[running-commands]],
[[security]]). Every call that reads adds `--json` with the fields it
wants and checks the output with a zod schema, but `canPush`, whose
`gh api` prints JSON by itself, and `merge`, since `gh pr merge` prints
nothing to read. `merge` runs in the system's temp folder, since inside a
checkout `--delete-branch` would also switch and delete local branches, and
refuses a head that is not a commit hash.

**A failed call** becomes a `ForgeError` with a kind the window can explain
(`toForgeError`): `not-installed`, `not-signed-in`, `no-access`,
`rate-limited`, `network` or `unknown`, read from the command's failure and
`gh`'s standard error. Output that is not JSON, or does not fit its schema,
is `unknown`. `PairService` catches a failure and reads it as no answer;
for `findPullRequest` it keeps the last answer, so an alert does not come
and go with a short outage.

**An issue's author (#430).** `listOpenIssues` asks for `author`, and
`mapIssue` keeps its login, or an empty string when GitHub gives none, as
for a deleted account. It reaches the issue list's rows as `author`
([[issue-list]]), where auto queue reads it.

**`canPush` (#430).** It first checks the login against GitHub's rule for a
login: a letter or digit, then letters, digits and single dashes, at most
39 characters (`LOGIN`). Anything else, such as a bot's `app/dependabot`, a
deleted account's empty author, or a login with a slash, is a no without a
call, so text from GitHub never shapes an API path. Otherwise it asks
GitHub for the login's permission on the repo and says yes for `admin` and
`write`. GitHub's older word for `maintain` is `write`, and for `triage`
`read`, so `maintain` passes and `triage` does not. A login GitHub does
not know is an error (404), not a no.

**`FakeForge`** answers each method from maps and sets a test fills in:
`issues`, `pullRequestInfo`, `checks`, `pipelines`, `closed` and, for
`canPush`, `pushers`, a set of `owner/name login`. `listOpenPullRequests`
and `listReviews` always answer `[]`, since no test needed more (#598). It
records each call in `calls`, can hold every call on a `gate`, and throws a
repo's error from `failures`.

## Decisions

- 2027-01-01 (#598): the forge asks `gh` only for the fields the app
  reads, and the `Forge` types hold only those. An issue's `updatedAt`, a
  listed pull request's head branch, a check's `state`, `workflow` and link,
  and the default branch run's `headSha` went: nothing outside the forge's
  own tests read them ([[needless-tests]]). `PullRequestInfo.headBranch` and
  `.headSha` stay, since `findPullRequest`, `FakeForge` and `merge` use
  them. The tests that checked the fields stay, with those checks taken
  out. Ruled out: trimming the fake `gh`'s answers in `e2e/` too, since a
  zod schema drops the keys it does not name, so an extra key there does no
  harm (Known debt on [[fake-gh-helpers]]).
- 2026-12-20 (#430): whether an author can push is one `Forge` method,
  `canPush`, asked with `gh api` and the collaborators' permission endpoint.
  A login that does not fit GitHub's rule is a no without asking, so an
  issue's author, text from GitHub, never goes into an API path. Ruled out:
  letting every author through, which would run agents on a stranger's
  issue with nobody reading it first.

## Gotchas

- A new method on `Forge` must be added to `FakeForge` too. `PairService`
  and `AutoQueue` take only a `Pick` of `Forge` (their options' `forge`),
  so a new caller there adds the method to its `Pick`.
  `IssueListService` takes the whole interface.
- A field the app starts reading from `gh` goes in three places: the
  method's `--json` field list, its zod schema and its mapping to the
  `Forge` type, such as `mapIssue` or `summarizeChecks`. One read from
  `gh issue list` also goes in `GhIssue` in `e2e/fix-setup.ts`, the shape
  of an issue the fake `gh` lists ([[fake-gh-helpers]]). The tests that
  check the `--json` arguments exactly, in `gh.test.ts` and
  `gh-pull-requests.test.ts`, change with the list.
- The fake `gh` answers a `gh api` call only from a rule whose `args` are
  the call's arguments exactly, or whose `argsPrefix` they start with
  ([[testing]]). A spec that lists issues with authors needs a rule for
  each author's permission, as `e2e/auto-queue.spec.ts` has.

## Known debt

Nothing yet.
