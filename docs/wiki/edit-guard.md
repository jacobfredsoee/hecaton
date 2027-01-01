---
title: The edit guard
summary: How a team's agents are kept in their checkout: the hook Claude Code runs before each Edit, Write and NotebookEdit, what it allows and refuses, what the agent and the timeline see, how it fails, and what it does not guard.
updated: 2027-01-01
---

## What it does

A team's agents start in the project's base folder ([[agent-start]]), which
holds your own working copies of the repos. While the project's setting
**Keep agents in their checkout** is on (`keepInCheckout`, on by default,
[[project-settings]]), every start of a team's agent gives its session the
edit guard (#300): a Claude Code `PreToolUse` hook on Edit, Write and
NotebookEdit. Claude Code runs it before each such edit, and it:

- allows an edit inside the team's checkout ([[checkout-slots]]), in the
  temp folders (`os.tmpdir()` as the session has it, and `/tmp`) and in
  Claude Code's own folder, `~/.claude`, where its memory is, each compared
  after `..` and links are resolved;
- refuses any other edit with a reason the agent reads, never with a
  permission prompt, so the team does not stop to wait for you;
- writes each refusal to the team's event log, so the timeline shows
  "Blocked an edit outside the checkout: <path>" under the agent.

An allowed edit gets no answer at all: it goes on through your permission
mode, as it would with no guard (decision 17, see [[decisions]]). The guard
only refuses; it never allows.

A team with no checkout, a planner that clarifies its issue (#206), may edit
only in the temp folders and `~/.claude`.

Not guarded: shell commands, reading files, and chats, talks and agents
started from the agent bar. The guard keeps a slip out of your working
copies. It is no wall against an agent that means to get out, which can
write with a shell command ([[security]]).

## Where the code is

- `src/cli/guard.ts`: `hecaton-guard`, built to `out/cli/guard.cjs`, the
  fifth agent command ([[agent-commands]]). `main` reads the tool call on
  standard input, decides and answers; `blocked` appends the `edit-blocked`
  line with `appendLine` from `src/cli/command.ts`.
- `src/cli/guard-decision.ts`: the decision, pure, with links resolved by
  the function it is given (`RealPath`). `editOf`, the edited file from the
  hook's JSON; `guardDecision`, with `resolvedPath` ([[guard-paths]]); and
  `refusal`, the agent's text.
- `src/cli/guard-args.ts`: `parseGuardArgs` and `GUARD_USAGE`, for `--log`,
  `--agent` and `--checkout`, which a team with no checkout leaves out.
- `src/main/events/command.ts`: `guardCommandLine`, the hook's command line,
  with its paths quoted by `quote`.
- `src/main/pairs/agent-start.ts`: `TeamAgentStarts.startSession` gives
  `editGuard` while `project.settings.keepInCheckout` is on, with the team's
  event log, the agent's id and `record.slot?.path`.
- `src/main/sessions/runner.ts`: `StartOptions.editGuard`.
  `src/main/sessions/claude.ts`: `startArgs` puts it in the `--settings`
  JSON as a `PreToolUse` hook whose matcher is `EDIT_TOOLS`,
  `Edit|Write|NotebookEdit`.
- `src/main/pairs/describe.ts`: `appText` gives `edit-blocked` its words,
  and `describePair` shows it under its `agent`.
- `src/shared/events.ts`: `edit-blocked` in `APP_EVENT_TYPES`.
- Tests: `src/cli/guard-decision.test.ts`, every case of the decision, on
  macOS and Linux and on Windows ([[guard-paths]]);
  `src/cli/guard-args.test.ts`; `test/guard-cli.test.ts`, the built command
  against real folders and a real link; `src/main/sessions/claude.test.ts`,
  `src/main/events/command.test.ts`, `src/main/pairs/service.test.ts`,
  `src/main/pairs/describe.test.ts`, `src/main/projects/store.test.ts`,
  `src/main/ipc/handlers.test.ts` and `e2e/keep-in-checkout.spec.ts`.

## How it works

**The hook.** `startArgs` gives a guarded session its settings as one JSON on
the command line, `--settings`, so your own settings files are not touched
([[sessions]]). Next to the status line, it holds `hooks.PreToolUse`: one
entry with the matcher `Edit|Write|NotebookEdit` and one hook of `type`
`command`, the guard's command line:
`<program> --log <team's event log> --agent <agent id> --checkout <team's checkout>`,
where the program runs `guard.cjs` as every script next to `report.cjs` is
run ([[building-agent-commands]]). Claude Code runs it
through a shell, not the agent, so it needs no allow rule and no token. With
the setting off there is no hook, and the settings hold the status line
alone, as before #300.

**Who gets it.** Every start of a team's agent goes through `startSession`:
Start, Clarify, each step of the path, a planner at a planning round, a
question librarian, a brought-back step, Restart of a removed session and a
restart on another model (`--resume`) ([[team-agent-starts]]). The setting is
read at each start, so a change counts from an agent's next start, and a
running session keeps what it started with. Restart of a stopped session
attaches to it, and the session keeps the hook it started with
([[claude-code-permissions]]). Chats, talks and agents from the agent bar
start through `AgentService` and get none.

**The checkout** is `record.slot.path`, which Start saves on the team's
record before its first agent starts ([[checkout-slots]]). A team that
clarifies has no slot, so its command line has no `--checkout`.

**The decision.** `editOf` takes `tool_input.file_path`, or
`tool_input.notebook_path`, and `cwd` from the JSON Claude Code passes.
`guardDecision` resolves the path and each allowed folder as the system
would, from `/` on macOS and Linux and from a drive on Windows, with links
and `..` resolved, and allows the edit when the path is inside one of them
([[guard-paths]]). So a link out of the checkout counts where it leads, and a
sibling whose name starts with the checkout's is outside.

**A refusal** is the hook's JSON answer on standard output, on exit 0:
`hookSpecificOutput` with `hookEventName` `PreToolUse`,
`permissionDecision` `deny` and `permissionDecisionReason`, the reason. The
reason is `refusal`'s: "Hecaton keeps this team's agents in their
checkout. <path> is outside <checkout>. Edit only inside <checkout>, or ask
a question if the change belongs elsewhere." With no checkout: "Hecaton
keeps this team's agents from editing files: this team has no checkout." The
path is the resolved one, so a link out of the checkout says where it leads;
the checkout is shown as the brief gives it. The agent gets the reason as
the tool's error, after Claude Code's "PreToolUse:Write hook error:", and
carries on.

**The timeline.** The guard appends one app line to the team's log, with
`agent`, the resolved `path`, `time`, `"by": "app"` and `type`
`edit-blocked`, with `appendLine`, as the report and request commands
append theirs ([[agent-commands]], [[event-log]]). `describePair` shows it
under its agent: "Worker Blocked an edit outside the checkout: <path>". No
badge, question or gate reads it.

**When it cannot tell, it refuses.** Input that is not JSON, or a tool call
with no path or no absolute `cwd`, exits 2 with the message on standard
error, which blocks the edit. A mistake in its flags exits 2 as well
(`parseOrExit`). A log it cannot write still refuses the edit: only the
timeline line is lost.

## Decisions

The decision to guard, and what is left out, is on [[security]].

- 2026-12-21 (#300): the guard is a `PreToolUse` hook that answers `deny`
  with a reason, as the issue suggested. The hand check showed that the
  refusal never becomes a prompt in `auto` or `manual` mode, wins over an
  `--allowed-tools` allow rule, reaches the agent, and stays with a session
  resumed by `claude attach` ([[claude-code-permissions]]). So no other way
  was tried. An allowed edit gets no answer. Ruled out: answering `allow`,
  which would skip your permission mode, against decision 17.
- 2026-12-21 (#300): the timeline line is the app's (`"by": "app"`, no
  token), not the agent's. `latestLine` for the silent lead, `openQuestion`,
  the badges in `describePair` and the gate inputs read an agent's latest
  line as its latest report, and an app type is read by type only, so it
  changes nothing but the timeline. `describePair` shows this one app type
  under its `agent`. Ruled out: an agent line with the agent's token, as the
  report command writes, which needed an exception in each of those readers.
- 2026-12-21 (#300): the path is resolved part by part from the root, and
  the resolved path is the one shown ([[guard-paths]]).
- 2026-12-21 (#300): it refuses when it cannot tell: input it cannot read
  exits 2. A log it cannot write does not let the edit through.
- 2026-12-21 (#300): the temp folders are read in the guard's own process,
  so they are the session's: `os.tmpdir()` and `/tmp`, as the issue's comment
  settled. `~/.claude` is `os.homedir()/.claude`. Ruled out: reading
  `CLAUDE_CONFIG_DIR`, as the issue names `~/.claude`.
- 2026-12-21 (#300): `startSession` takes the team's record (`id` and
  `slot`) in place of the pair id, so the guard gets `record.slot?.path`.
- 2026-12-21 (#300): `e2e/keep-in-checkout.spec.ts` reads the hook from the
  fake `claude`'s record of `claude --bg` and runs its command itself through
  `/bin/sh` with a Write call, as Claude Code does, then checks the timeline
  in the window. Ruled out: making the fake `claude` run hooks, more code for
  the same check.
- 2027-01-01 (#616): the spec's refused Write goes to a file in the home
  folder, not to the test's project with a `TMPDIR` of its own for the hook,
  which failed on Linux, where the project was under `/tmp`. The guard was
  right to allow that edit and stays as it is. Ruled out: changing the
  guard; and setting `TMPDIR` to `$RUNNER_TEMP` in `ci.yml`, which would fix
  the CI run only, not a Linux machine with no `TMPDIR`.

## Gotchas

- **Claude Code blocks an edit only on exit 2 or a JSON `deny`.** Any other
  failure of the hook is a non-blocking error, and the edit goes on: a guard
  that cannot start (exit 127) or throws (exit 1) lets it through
  ([[claude-code-permissions]], and Known debt).
- **A test's project is in the temp folder**, which the guard allows
  ([[test-folders]]). Giving the guard a `TMPDIR` of its own does not keep it
  out: where the run had no `TMPDIR`, as on the CI workflow's Linux runner,
  the project is under `/tmp`, which the guard always allows
  ([[checks-on-linux]]). So a test that should see a refusal edits a path
  outside the checkout and every temp folder: `e2e/keep-in-checkout.spec.ts`
  writes to `~/hecaton-outside-the-checkout/README.md`. The guard only
  decides and writes no file, so nothing is made there (#616).
- **A hand check of the guard** needs scratch folders outside `~/.claude`,
  where a Claude Code job keeps its own temp folder
  ([[claude-code-permissions]]).
- **The guard reads no role fact.** A role with `edits-files: false` is kept
  in its checkout like any other, not kept from editing ([[role-files]]).
- **Shell commands are not guarded:** a redirect in Bash writes anywhere it
  can.
- **How a path is read has gotchas of its own,** on Windows above all
  ([[guard-paths]]).

## Known debt

The gaps in how a path is read are on [[guard-paths]].

- 2026-12-21 (#514): the guard lets an edit through when its program cannot
  start (exit 127) or throws (exit 1), since Claude Code blocks only on exit
  2. `|| exit 2` at the end of the command line `guardCommandLine` writes
  would make every failure refuse the edit.
- 2027-01-01 (#617): `e2e/keep-in-checkout.spec.ts` counts on the home
  folder being outside `/tmp`, `os.tmpdir()` and the checkout. That holds on
  the Mac and on the CI runner, but where `HOME` is under `/tmp`, as in some
  containers, the guard would allow the edit and the spec fail again.
- 2026-12-21 (#514): `EDIT_TOOLS` is exported from
  `src/main/sessions/claude.ts` but read only there, and `claude.test.ts`
  writes the string out again.
