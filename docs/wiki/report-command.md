---
title: The report command
summary: How an agent runs the report command, `hecaton-report`, from the command line its brief gives, what the command checks before it appends a report to the team's event log, and what it leaves to the app.
updated: 2026-12-28
---

## What it does

An agent of a team records what it is doing by running the report command
(decision 8, see [[decisions]]): one event type, the type's flags, and the
four flags that say who it is. The command checks the arguments, appends one
line to the team's event log ([[event-log]]) and exits. On a mistake it says
what to fix and writes nothing, so the agent can correct itself.

Its brief gives the exact command line, with the log, the agent, the role and
the token filled in ([[team-brief-values]]); the agent adds the type and its
flags. The session starts with an allow rule for it, so a report never stops
on a permission prompt ([[sessions]], [[claude-code-permissions]]). The
opening it shares with the other agent commands is on [[agent-commands]],
and how they are built and shipped on [[building-agent-commands]]. The event
types and who reports which are on [[event-log]].

## Where the code is

- `src/cli/report.ts`: `main`, which makes the line and appends it with
  `appendLine` from `src/cli/command.ts` ([[agent-commands]]).
- `src/cli/report-args.ts`: `USAGE` and `parseReportArgs`, and `checkIdentity`,
  which the request command shares ([[request-command]]). It reads its flags
  with `readFlags` from `src/cli/command.ts` ([[agent-commands]]).
- `src/shared/events.ts`: `AGENT_EVENT_TYPES`, `REQUIRED_FIELDS`,
  `MAX_LINE_TEXT` and `NAME`.
- `src/main/events/command.ts`: `ReportRuntime`, `reportCommandLine`,
  `reportProgram`, `reportAllowRule` and `quote`.
- `src/main/index.ts`: where the app finds `out/cli/report.cjs`, and which
  `ReportRuntime` runs it.
- `src/main/events/tokens.ts`: `newToken`, an agent's token.
- `electron-builder.yml`: `asarUnpack` keeps `out/cli/**` as real files.
- Tests: `src/cli/report-args.test.ts`, `src/main/events/command.test.ts`,
  and `test/report-cli.test.ts`, which builds the command and runs it, also
  through a shell as a brief gives it.

## How it works

```
hecaton-report <type> [--pr <n>] [--sha <sha>] [--verdict approve|request-changes]
               [--question "<one line>"] [--reason "<one line>"]
               --log <path> --agent <id> --role <role> --token <token>
```

**How it is run.** It is built to `out/cli/report.cjs`. An agent runs it; the
app only writes its command line into the brief, the way `ReportRuntime`
says: `node <script>` in development, and in a packaged app
`ELECTRON_RUN_AS_NODE=1 <the app's binary> <script>`, the app's own binary in
Node mode. That needs a real file, so `out/cli/` is unpacked from the app's
archive. `reportCommandLine` quotes each value for a shell when it needs it,
since the data folder's path has a space in it on macOS. The agent adds the
type and its flags anywhere after the script, such as
`<command> pr-opened --pr 12 --sha abc1234`.

**What it checks.** The first mistake is printed as
`hecaton-report: <what to fix>` with the usage, and the command exits 2 and
writes nothing ([[agent-commands]]):

- the flags: only the nine above, each with a value, none twice, as
  `--flag value` or `--flag=value`;
- one event type of `AGENT_EVENT_TYPES`. Two words are told to put text in
  quotes;
- `--log`, `--agent`, `--role` and `--token`, all four. `--log` is a full
  path by the system's rule, from `/` on macOS and Linux and from a drive on
  Windows ([[full-paths]], #563); `--agent` and `--role` are lower-case
  letters, digits and dashes (`NAME`); the token is 8 to 128 letters,
  digits, `_` or `-`, else "Copy it exactly from your brief.";
- the type's flags from `REQUIRED_FIELDS`: each it needs and no other, such
  as "waiting does not take --pr.";
- `--pr` a number from 1, `--sha` 7 to 40 lower-case hex characters,
  `--verdict` `approve` or `request-changes`;
- `--question` and `--reason`: one line, not empty, at most 300 characters
  (`MAX_LINE_TEXT`), kept trimmed.

Then the log's folder must exist. If it does not, the command says so with
"Check --log against your brief." and exits 1.

**What it writes.** One line: `time`, stamped now, then `agent`, `role`,
`type`, the type's fields and `token` last. It appends the line with
`appendLine` ([[agent-commands]]): in one write, so reports written at the
same moment stay whole lines, to a log created readable by you only when it
is not there. It never creates folders. It prints nothing and exits 0 once
the line is written; a write that fails is printed as
`hecaton-report: could not write to <log>: <error>`, and it exits 1.

**What it leaves to the app.** The command checks only the shape of a
report. It accepts any role name and any agent, and does not know the
tokens: the app checks the token, the role and who may report what when it
reads the line ([[event-log]]). So a report the command accepted can still
be rejected, and count for nothing.

## Decisions

Nothing yet. The report command is decision 8, and the approval its
token-bound report gives is decision 13 ([[decisions]]).

## Gotchas

- An agent's token is not a secret: it is in its brief and its team's
  record ([[team-records]]). It guards against mistakes, such as a worker
  that reports a verdict, and is no security boundary, since everything runs
  as one user.
- A report needs no running app: it is a line in a file, which the app reads
  when it starts.
- `--question` and `--reason` are text from an agent, which the app reads
  as data and shows as text ([[security]]).

## Known debt

Nothing yet.
