# CLAUDE.md

Hecaton is a desktop app (Electron, TypeScript) that runs worker and reviewer
Claude Code sessions on GitHub issues, from start to merge, and shows every
session in a terminal inside the app.

**Read [`docs/wiki/index.md`](docs/wiki/index.md) before working on any
issue.** The design is being moved into the wiki (#221): what has not moved yet
is in [`docs/design.md`](docs/design.md), whose top says where each section is.
If an issue and the wiki or the design disagree, say so on the issue instead of
guessing. If your change alters a decision, update its wiki page, or the design
section if it has not moved yet, in the same pull request.

## Layout

| Path | What |
| --- | --- |
| `docs/wiki/` | The wiki: how the app works and why, where it is, what to watch out for, its words and its numbered decisions. Start at `index.md` |
| `docs/design.md` | The design, being moved into the wiki (#221): what has not moved yet |
| `src/main/` | Main process. One folder per module: `platform`, `projects`, `forge`, `sessions`, `checkouts`, `events`, `roles`, `pairs`, `ipc` |
| `src/preload/` | The small typed API exposed to the window |
| `src/renderer/` | The window: React |
| `src/shared/` | Types shared by main process and window |
| `src/cli/` | The report command that agents run |
| `resources/roles/` | Built-in role files |
| `resources/skills/` | Skills that ship with the app: one Claude Code plugin, loaded into sessions with a role |
| `scripts/` | Scripts you run by hand, such as `install-mac.sh` |
| `test/fakes/bin/` | Fake `claude` and `gh` programs for tests |
| `e2e/` | Playwright tests that launch the real app |

This layout is created by the first issues. Keep to it.

## Pre-PR checks

There is no CI on GitHub (#158), so these checks are the only gate. The worker
runs them before every push:

```sh
npm ci
npm run typecheck && npm run lint && npm run format:check && npm run test && npm run e2e
```

If `format:check` fails, run `npm run format` and check again. The scripts are
created by the scaffold issue; keep this section exact when they change.

Who runs them (#311):

- **The worker**, before every push: it writes the code. Its pull request
  body, and its reply after each later push, name the checks and say that they
  passed, on which head commit.
- **Not the reviewer, the librarian or the planner:** they change no code. The
  reviewer checks that the worker's latest word says the checks passed on the
  head it reviews, and requests changes when it does not.
- **A push that changes only files in `docs/`, `README.md` or `CLAUDE.md`
  needs no checks:** no check reads them, and Prettier skips Markdown. The
  Markdown in `resources/` is code: the tests read it. A push that merges
  `main` into a pull request brings code with it, so it needs the checks, also
  when the librarian makes it.

## Conventions

- **One issue, one pull request.** Branch off `main`.
- **Conventional Commits with a scope** naming the module: `feat(forge): ...`,
  `fix(pairs): ...`, `feat(ui): ...`, `chore(ci): ...`. Put the issue in the
  subject `(#NN)` and `Closes #NN` in the pull request body.
- **Waiting on another issue:** say so in a `Blocked by #NN` line in the issue
  body. The app reads that line, not a label, so no `blocked` label needs
  adding or removing.
- **Labels:** `needs:jacob` means waiting on Jacob; do not pick those up.
- **App text is English.** No em-dashes in text the user sees.
- **Small modules with plain data.** Decisions (gates, the reconciler, parsers)
  are pure functions that take data and return data, so they can be unit tested
  without Electron.

## Rules that protect the design

- **Only `src/main/platform/` spawns processes** or contains OS-specific code.
  Everything else goes through it.
- **Commands are run with an argument array**, never a shell string. Text from
  GitHub (titles, branch names, bodies) must never reach a shell.
- **`Forge` and `SessionRunner` are interfaces.** Code outside `forge/` and
  `sessions/` never calls `gh` or `claude` directly.
- **The window holds no truth.** It renders what the main process sends over the
  typed IPC contract and sends user actions back.
- **Window security settings stay on:** `contextIsolation: true`,
  `nodeIntegration: false`, `sandbox: true`, no remote content, links open in
  the system browser. The app never opens a network port.
- **The app types into a session only when that session is `idle`.** Never when
  it is `waiting`: a carriage return would answer its permission prompt.
- **No tokens in the repo, the app's data or its logs.**

## Testing

- Unit and integration tests: Vitest. End-to-end: Playwright launching the app.
- **No test calls the real `claude` or `gh`.** Use the fakes in
  `test/fakes/bin/` or the in-memory fakes of the interfaces. Tests must pass
  with no login and no network.
- Git behaviour is tested against temporary repositories created in the test.
- End-to-end tests launch the app through `e2e/launch.ts`, which sets
  `HECATON_E2E=1`: the window is never shown, so test runs don't take the
  keyboard and your typing can't reach the app under test. Don't call
  `show()` or `focus()` on it in a test.
- `e2e/flow.spec.ts` is the safety net for the whole pair flow, from adding a
  project to a cleaned-up merge. Run it alone with
  `npm run build && npx playwright test e2e/flow.spec.ts`.

## Checking against the real Claude Code

Some issues ask for a hand check of real Claude Code behaviour.

- Use a throwaway background session whose name starts with `hecaton-probe-`,
  with a prompt that touches no files.
- Stop and remove it afterwards (`claude stop <id>`, `claude rm <id>`).
- Never type into, stop or remove a session you did not start for the check.
- Record what you found on the `claude-code-*` page of the wiki it belongs to,
  such as `docs/wiki/claude-code-sessions.md`, with the Claude Code version and
  the date.
- Jacob runs the installed Hecaton to build this repo. Never start
  `/Applications/Hecaton.app` for a check, and never point a run at its data
  folder, `~/Library/Application Support/Hecaton/`. A run from the source folder
  uses `Hecaton Dev` on its own, and a check can pass its own `--user-data-dir`.

## Guardrails

- Never `git push` to `main`. Push a branch and open a pull request.
- Do not bypass hooks (`--no-verify`) or skip the pre-PR checks before a push
  that needs them.
