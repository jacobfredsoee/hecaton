---
title: First team
summary: How an end-to-end spec reads the selected project's id and its first team's record from the app's data folder, and runs the real report command as one of the team's agents, with `firstTeam` and `REPORT`, and the reads of the data folder that stay in specs.
updated: 2026-12-17
---

## What it does

Many [[end-to-end-tests]] act as an agent of a team without a script step
for the fake `claude` ([[fake-agents]]): they make the worker or the reviewer
report, such as `needs-you` or `pr-opened`, and check what the window shows.
Others need the selected project's id, to name a session or find a file of
the project, or the team's record, to find an agent's session. A spec does
both with `firstTeam(userDataDir)`, for the selected project's first team,
so no spec knows the data folder's layout ([[data-on-disk]]) or the report
command's flags ([[report-command]]) itself (#356).

## Where the code is

- `e2e/fix-setup.ts`, next to `script`, `requests` and `typedByRole`
  ([[fake-agents]]):
  - `REPORT`: the report command as the build makes it,
    `out/cli/report.cjs` under `PROJECT_ROOT` (`e2e/launch.ts`). No spec
    declares its own; `cleanup` and `strip` import it for the reports they
    run themselves.
  - `firstTeam(userDataDir)`: returns `{ projectId, record, report }`.
- About twenty specs call it, such as `e2e/needs.spec.ts`, which makes the
  worker ask a question, and `e2e/clarify.spec.ts`, which checks the record
  of a team that clarifies its issue.

## How it works

**What it reads.** `projectId` is the `selectedProjectId` of
`projects.json`, read once, when `firstTeam` is called. `record()` reads
`pairs/<project-id>.json` on each call and returns its first team record
([[team-records]]) as it is then. So a spec can call `firstTeam` before the
project has a team, for the project's id alone, and call `record()` once the
team exists:

- `planner` and `librarian` build the session name of an agent from the
  agent bar, such as `hecaton-<project-id>-planner-1`, from `projectId`.
- `chat-name` and `rename` find `agents/<project-id>.json` with it.
- `clarify` matches `record()` against the team that clarifies its issue.

**Reporting as an agent.** `report(agent, ...args)` finds the agent in the
record by its id, such as `worker-1`, and runs `REPORT` with the test's own
`node`: the spec's arguments, then `--log` with the team's event log,
`events/<project-id>/<pair-id>.jsonl`, `--agent`, and `--role` and `--token`
from the record. These are the four flags an agent's brief gives it
([[report-command]]), so the app reads the line as it reads an agent's:

```ts
const { record, report } = firstTeam(userDataDir)
report('worker-1', 'pr-opened', '--pr', '12', '--sha', 'abc1234')
```

**What stays in a spec.** `firstTeam` reads the first team and does nothing
else. A spec that needs more builds its path from `projectId` and
`record().id`:

- More than the first team: `clarify` reads the statuses of two teams, and
  `cleanup` reports for two teams by index. `cleanup` is the one spec that
  still reads `selectedProjectId` itself.
- A write: the second test of `recover` rewrites the record on disk while
  the app is closed.
- A report the app must ignore: `strip` runs `REPORT` with a wrong token.
- The event log: `logTypes` in `flow` and `logLines` in `gate-switches`,
  functions of the data folder built on `firstTeam`, and `answer`'s read of
  the log.
- The team's folder, `teams/<project-id>/<pair-id>/`: `status` for
  `status.json` ([[status-command]]), and `answer` and `ask-librarian` for
  the message files.

## Decisions

- 2026-12-17 (#356): a spec reads the selected project's first team, and
  reports as one of its agents, in one place: `firstTeam` in
  `e2e/fix-setup.ts`, with `REPORT`. It returns
  `{ projectId, record(), report(agent, ...args) }`, the shape the three
  `reporter` copies returned, and takes no option. `report` finds the agent
  by its id, so `needs`, `strip` and `worker-only`, which took a fixed role
  or `agents[0]`, now name `worker-1`: the same agent, with its role from the
  record. As the record is read only when asked, the specs that need only
  the project's id, `chat-name` and `rename` among them, take it from
  `firstTeam` too. Ruled out: the twelve reporters, the inline reports, the
  readers of the record and the fifteen `REPORT` constants, which each knew
  the data folder's layout, where the built command is and the command's
  four flags, and had to change together; a `log()` member for the path of
  the team's event log, as the issue fixed the shape (#413, Known debt); and
  reading more than the first team, or writing, which only a few specs do.

## Gotchas

- `projectId` is the project selected when `firstTeam` is called, read once.
  A spec that selects another project afterwards calls `firstTeam` again.
- `record()` is the first record in `pairs/<project-id>.json`: the oldest
  team record still in the file, of whatever kind, and not always the first
  team started. `PairStore.put` in `src/main/pairs/record.ts` adds a new
  record at the end, but a record also leaves the file. When a team starts
  or is queued, `put` drops a failed or stopped team on the same issue, and
  `PairStore.remove` takes a queued team out of the queue. So in a spec
  whose team fails to start and is started again on the same issue,
  `record()` is the second team. A done team stays: once `clarify` starts a
  worker on its issue, `record()` is still the planner's team that clarified
  it.

## Known debt

- 2026-12-17 (#414): `report(agent: string, ...)` takes any string, where
  several of the old copies took `'worker-1' | 'reviewer-1'`. A typo in an
  agent's id is a runtime `TypeError` from destructuring `undefined`, not a
  compile error. The issue fixed the signature as `string`, and a missing
  agent failed the same way before.
- 2026-12-17 (#414): the paths of the data folder are still built in more
  than one place: the first team's event log in five (`report` in
  `firstTeam`, `logTypes` in `flow`, `logLines` in `gate-switches`, `strip`'s
  report with a wrong token and `answer`'s read of the log), the pairs file
  `pairs/<project-id>.json` in four (`firstTeam`, `recover`, `clarify` and
  `cleanup`) and the team's folder `teams/<project-id>/<pair-id>/` in three
  (`status`, `answer` and `ask-librarian`). Filed as #413, labelled
  `tech-debt`, for `firstTeam` to give them.
- 2026-12-17 (#414): `firstTeam(userDataDir).projectId` in
  `e2e/chat-name.spec.ts` and `e2e/rename.spec.ts` reads a little oddly in
  tests about chats, with no team. Its doc comment says why it works. Taste.
- 2026-12-17 (#414): `e2e/status.spec.ts` keeps `team` and a snapshot
  `record` side by side, where the other specs destructure. Taste.
