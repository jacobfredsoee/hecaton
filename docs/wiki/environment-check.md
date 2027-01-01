---
title: Environment check
summary: The check, when a project is first selected, that `claude`, `gh` and `git` are found, can run and give a version, and that `gh` is signed in; the one sentence for a missing tool; and the missing tools message it makes.
updated: 2027-01-01
---

## What it does

When a project is first selected, the environment check ([[glossary]]) says
which of `claude`, `gh` and `git` it cannot find or run, and whether `gh` is
signed in to github.com. What fails becomes the missing tools message at the
top of the agents pane ([[agents-pane]]). How the tools are found, on macOS
and on Windows, is on [[finding-programs]].

## Where the code is

- `src/main/platform/tools.ts`: `versions`, which finds each of
  `REQUIRED_TOOLS` and asks it for its version (`toolVersion`,
  `parseVersion`), with a `ToolVersion` for each; `INSTALL_HINTS`; and
  `notInstalled`, the one sentence for a missing tool.
- `src/main/forge/auth.ts`: `ghSignedIn`, whether `gh` is signed in
  ([[forge]]). It takes its sentence for a missing `gh` from
  `notInstalled`.
- `src/main/sessions/checks.ts`: `environmentProblems`, which turns the
  `ToolVersion`s and the answer of `ghSignedIn` into the list of problems.
- `src/main/index.ts` runs it as `checkEnvironment`, with `versions` and
  `ghSignedIn`, and `AgentService.selectProject` in
  `src/main/sessions/agents.ts` runs that once per project.
- Tests: `versions` and `notInstalled` in `src/main/platform/tools.test.ts`,
  `src/main/sessions/checks.test.ts`, and the missing `claude` in
  `e2e/agents.spec.ts`.

## How it works

**What it finds of each tool.** `versions` looks up `claude`, `gh` and `git`
with `findProgram` ([[finding-programs]]), and runs each one it found by its
path with `--version`. For each it gives a `ToolVersion`, a union on `path`:

- **Found:** `path` is where it runs from, and `version` the number it
  reports, or null when it could not be read, with an `error` that says
  why. That `error` is optional in the type.
- **Missing:** not found, or found only as a file the app cannot run.
  `path` and `version` are null, and `error` is always there, a sentence to
  show as it is. The compiler rejects a missing tool without one.

**The lines it shows.** `environmentProblems` makes one line per problem:

- Not found: `<tool> is not installed or not on the PATH.`, from
  `notInstalled`.
- Found only as a file the app cannot run, on Windows: why, and how to
  install one it can. "claude is installed as claude.cmd, which Hecaton
  cannot run. Install Claude Code with the native installer." `gh` says
  "Install GitHub CLI with its installer for Windows." and `git` "Install
  Git for Windows." (`INSTALL_HINTS`).
- Found, with no version: `<tool> does not work: <error>`, with
  `no version` when there is no error.
- A `gh` that `versions` found but that is not signed in: the reason
  `ghSignedIn` gives, "gh is not signed in. Run gh auth login in a
  terminal.", or `notInstalled('gh')` when `gh auth status` finds no `gh`.

For a missing tool the line is its `error`, as `toolVersion` wrote it:
`environmentProblems` has no wording of its own for one.

**One sentence for a missing tool.** `notInstalled` is the only place that
writes `<tool> is not installed or not on the PATH.`; `toolVersion` and
`ghSignedIn` call it. Two sentences that look like it are not the tool
check's, and stay apart: the `ForgeError` of kind `not-installed` that a
forge call raises, "The GitHub CLI gh is not installed or not on the PATH.",
in `src/main/forge/gh.ts` ([[forge]]), and `CommandError.notFound`, the
wording of a command `run` could not find ([[running-commands]]).

In a test, a tool that `HECATON_E2E_PROGRAMS` names runs as its test
program, with no lookup ([[checks-on-windows]]).

## Decisions

- 2026-12-28 (#459): the environment check shows a missing tool's `error`
  from `toolVersion`, so the reason a script cannot run reaches the window.
  The not-installed `error` gained the final period the window already
  showed, so the window's text did not change.
- 2026-12-28 (#564): the sentence for a missing tool is written once, in
  `notInstalled` in `src/main/platform/tools.ts`, next to `INSTALL_HINTS`,
  where the rest of the tool check's wording is. It was written in
  `toolVersion`, as a fallback in `environmentProblems` and in `ghSignedIn`,
  which all feed the one missing tools message, so a change of wording had
  to find all three. `forge/auth.ts` imports it from `platform`. Ruled out:
  folding in the `ForgeError` in `forge/gh.ts` and `CommandError.notFound`,
  other sentences that change for other reasons.
- 2026-12-28 (#564): that a missing tool has its reason is made in the
  type: `ToolVersion` is a union in which `path: null` comes with
  `error: string`, so `environmentProblems` reads `error` with no fallback.
  Ruled out: a fallback at run time in `environmentProblems`, which nothing
  the app builds reached, and which the type makes dead code.

## Gotchas

- **The check does not say whether `git` can push.** It asks only for `git`'s
  version and whether `gh` is signed in. On a Windows PC with `gh` signed in,
  `git push` still failed, as git had no saved GitHub login, until
  `gh auth setup-git` made git use `gh`'s (#572, 2027-01-01). The README's
  Windows steps say to run it.
- The tests write the sentence out in full, such as
  `claude is not installed or not on the PATH.`, and build it with
  `notInstalled` only where they make a missing tool as input. A test that
  spells out the wording is what catches a change to it, so keep it spelled
  out (#564).

## Known debt

- 2026-12-28 (#570): `notInstalled(name: string)` in
  `src/main/platform/tools.ts` could take a `ToolName`, since every caller
  passes one.
- 2026-12-28 (#570): the reason `ghSignedIn` gives for a missing `gh`
  reaches the window only when `versions` found `gh` and `gh auth status`
  then did not, since `environmentProblems` in `src/main/sessions/checks.ts`
  drops `gh.reason` when `gh` is missing. It was so before #564, and does no
  harm.
