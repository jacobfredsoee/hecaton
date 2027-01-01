---
title: Hand checks
summary: How a check against the real Claude Code is set up and read in this repo: a trusted folder that no test run empties, the session markers taken out, attaching from an agent's shell on macOS and Windows, a probe with a long conversation, timings on a quiet PC, the probe's transcript and job state, and a probe started with the arguments the app itself builds.
updated: 2027-01-01
---

## What it does

Some issues ask for a hand check of real Claude Code behaviour. The rules
for one are in `CLAUDE.md`, under "Checking against the real Claude Code":
throwaway `hecaton-probe-` sessions with a prompt that touches no files,
stopped and removed afterwards, never the installed app or its data folder.
This page is how such a check is set up and read. What the checks found is
on the seven `claude-code-*` pages, listed on [[claude-code-sessions]].

## Where the code is

A probe that should start as the app does imports these:

- `src/main/sessions/claude.ts`: `startArgs`, the command line of a start.
- `src/main/roles/skills.ts`: `roleStartOptions`, and
  `writeRepoSkillsPlugin` for a project role's repo skills ([[skills]]).
- `src/main/roles/project-roles.ts`: `roleSkillsRepo`.
- `src/main/sessions/runner.ts`: `sessionEnv`, the session markers to take
  out of a probe's environment ([[sessions]]).
- `src/main/sessions/claude.ts`: `transcriptFile`, which a probe can import
  too, to find its transcript (#573).

## How it works

- **A trusted folder.** A probe needs one, and accepting the trust prompt
  writes to `~/.claude.json`. A folder that is not a git repo, inside a
  trusted checkout of this repo, such as one in its git-ignored
  `test-results/`, is trusted already; a folder under a job's temp folder
  was not (#533). A git repo inside it is not trusted
  ([[claude-code-sessions]]).
- **Started as the app starts a session:** with `--bg` and the session
  markers removed. An agent's own shell has them, so run each `claude` of
  the check with `env -u <name>` for every variable whose name
  `isSessionMarker` matches (#574).
- **Attaching from an agent's shell.** `claude attach` needs a
  pseudo-terminal, which an agent's shell is not. On macOS,
  `script -q <file> claude attach <id> < /dev/null` gives it one and keeps
  what it printed in `<file>` (#574). On Windows, a Node script that starts
  `claude attach <id>` through the repo's own `node-pty` does (#586).
- **A probe with a long, real conversation** is a copy of a session that has
  one: `claude --bg --name hecaton-probe-<name> --resume <sessionId>
  --fork-session`, run from the folder that session was started in. The
  source's transcript stays unchanged. (2.1.358, 2027-01-01, #586)
- **Timings** need a PC where no other checkout runs its tests: their load
  changed the numbers of #586 a lot ([[claude-code-terminal]]). Write down
  whether anything else ran.
- **With the app's own arguments.** A small TypeScript script that imports
  the functions above and prints or runs their arguments runs with
  `node_modules/.bin/jiti <script>.ts` (#538). `jiti` comes with ESLint and
  Vite, not as a dependency of the repo's own.
- **Reading what it did.** Which skills a probe was offered, which it
  called and what each tool answered are in its transcript,
  `~/.claude/projects/<folder>/<sessionId>.jsonl`. [[claude-code-sessions]]
  says how `<folder>` is named, and that a probe started with no prompt has
  no transcript until its first message. `claude logs` does not show them
  whole. Why a start failed, and which session a copy came from, are in its
  job state, `~/.claude/jobs/<id>/state.json`
  ([[claude-code-models-and-effort]]).
- **Recorded** on the `claude-code-*` page it belongs to, each fact with
  the Claude Code version, the date and the issue.

## Decisions

Nothing yet. How a check's facts are recorded is decided on
[[claude-code-sessions]].

## Gotchas

- Playwright empties `test-results/` at the start of every run,
  `npm run e2e` included. A probe folder there is gone after any end-to-end
  run, and a probe started after it runs on an empty folder, with no error
  (#538). Set the folder up again after such a run.

## Known debt

Nothing yet.
