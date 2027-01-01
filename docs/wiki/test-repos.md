---
title: Test repositories
summary: The temporary git repositories tests make in `test/helpers/git.ts`, with `git`, `createRepo` and `createRepoWithOrigin`, and how `useGitHubOrigin` gives one a GitHub origin that fetches from a local bare repository, so the app runs real git with no network.
updated: 2027-01-01
---

## What it does

Git behaviour is tested against temporary repositories that the test makes
([[testing]]), never against a real one. `test/helpers/git.ts` makes them:
a plain repo, a repo cloned from a local bare repository that stands in for
GitHub, and, for the end-to-end specs, a clone that names a GitHub URL as
its origin while git fetches from and pushes to that bare repository. The
app then finds a GitHub repo, with its owner and name, and runs real git on
it with no network and no login. The other helpers tests share are on
[[test-helpers]].

## Where the code is

- `test/helpers/git.ts`:
  - `git(cwd, ...args)`: runs git with no user or system config, a fixed
    author and committer, and without the git repository variables
    (`withoutGitRepo`, [[testing]]).
  - `gitFolder(printed)`: a folder git printed, as the system writes it, since
    git prints `/` on Windows too ([[tests-on-windows]]).
  - `tempFolder(prefix)`: a temporary folder and its `cleanup()`, the way
    any test makes one, with a `hecaton-` prefix ([[test-folders]]).
  - `GIT_REPO_VARIABLES` and `withoutGitRepo(env)`, an environment without
    them, which keep `git` and `launchApp` off the repository a run started
    by git was started in ([[testing]]).
  - `createRepo(path, options)`: a repo at `path`, on `main`, with the
    `RepoOptions` `origin`, `originHead`, `remoteBranches` and `commit`.
    It and the clone below set `core.autocrlf=false`: Git for Windows turns
    it on for the whole system, and the app's own git calls would then give a
    test CRLF (#582).
  - `createRepoWithOrigin(base)`: a bare repository `origin.git`, a `seed`
    repo whose first commit on `main` ignores `*.log` and is pushed there,
    and `work`, a clone of it. It returns `RepoWithOrigin`: `work`, `origin`
    (the bare repository's path) and `pushToOrigin(file, content)`, which
    pushes a commit to `main` as another person would.
  - `useGitHubOrigin(work, bare, url)`: makes the clone `work` name the
    GitHub URL `url` as its origin while git fetches and pushes to `bare`.
- `test/helpers/git.test.ts`: checks that `createRepo` and
  `createRepoWithOrigin` make repositories of their own in a run with
  `GIT_DIR` set. `useGitHubOrigin` has no test of its own: the specs that
  call it are its test.
- The callers of `useGitHubOrigin`: `setup` in `e2e/pair-setup.ts`, for
  `fredsoe-io/app` ([[end-to-end-setup]]); `setup()` in `e2e/flow.spec.ts`,
  for `fredsoe-io/app` and `fredsoe-io/lib`; and the README's picture in
  `e2e/window.screenshot.ts`, for `example/bookshelf` ([[screenshots]]).
  The unit tests of `slots.test.ts`, `trial-merge.test.ts` and
  `service.test.ts` use `createRepoWithOrigin` without it.

## How it works

- **A GitHub origin with no network.** `useGitHubOrigin` makes two git
  calls: `git remote set-url origin <url>`, so the clone's origin is the
  GitHub URL, then `git config url.<bare>.insteadOf <url>`, so git rewrites
  that URL to the bare repository whenever it fetches or pushes. The app
  reads a repo's origin with `git config --get remote.origin.url`, the URL
  as configured, before any `insteadOf` rewriting ([[projects-and-repos]]),
  so it sees `https://github.com/<owner>/<name>.git` and takes the owner and
  name from it. The fake `gh` answers for that owner and name
  ([[testing]]), and every fetch and push in the repo, such as the fetch that
  prepares a checkout slot ([[checkout-slots]]), reaches the bare
  repository.
- **It only re-points a clone.** Each caller makes its clone its own way:
  `setup` uses `createRepoWithOrigin`'s `work` as it is, the flow spec
  clones the bare repository into its project folder, and the README's
  picture moves `work` into place with `renameSync`. Each then calls
  `useGitHubOrigin` on the clone with the bare repository's path.

## Decisions

- 2026-12-28 (#559): the origin-and-`insteadOf` trick is in one helper,
  `useGitHubOrigin(work, bare, url)` next to `createRepoWithOrigin`, whose
  comment gives once why the app still sees the GitHub URL. It was written
  out in three places, which had to change together, so the rule of three
  made it one (decision 38, see [[decisions]]). The helper takes an existing
  clone and only re-points it. Ruled out: folding it into
  `createRepoWithOrigin` as an option, which would need a branch for each
  caller, since the three get their clone in different ways.

## Gotchas

- **The trick rests on how the app reads the origin.** `git config --get
  remote.origin.url` returns the URL as configured, but `git remote get-url
  origin` applies `insteadOf` and returns the bare repository's path
  (checked with git 2.50.1, 2026-12-28). `readRepo` in
  `src/main/projects/discovery.ts` reads the configured URL first and only
  falls back to `get-url` when that is not a GitHub URL. A change that read
  the origin with `get-url` first would make every repo made with
  `useGitHubOrigin` a folder that cannot be used, "Not a git remote URL:
  <path>", and fail the specs that use it.

## Known debt

Nothing yet.
