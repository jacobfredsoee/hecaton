---
title: Team records
summary: What the app keeps about a team, its assignment with the taskmaster's choice and pick, where a new team record is built, and what a queued team, a pair and a team that clarifies each add.
updated: 2026-12-23
---

## What it does

The app keeps one team record per team: what the team works on, what it is
made of, and where it stands. The records of a project are one file,
`pairs/<project-id>.json` in the app's data folder ([[data-on-disk]]), so
the teams and the queue survive a restart.

A record holds the issue, the repo, the assignment, the slot, the branch, the
list of agents (role, model, effort, session, report token, the key of
its name file and the name it gave itself, #532, and for a question
librarian the file that holds its question, #220), the auto-merge
switch, the status, an error and what needs you, and when it was created and
ended.

- A queued team is a record too (#100): status `queued`, the time it was
  queued and whether with **Start anyway**, with no slot, branch or agents
  until it starts. So the queue survives a restart in the same order.
- `autoQueued` says auto queue queued or started the team, not you (#430,
  [[auto-queue]]). A queued team keeps it when it starts.
- A team waiting for its blockers (#117) is a queued record with the open
  blockers it waits for, `waitsFor`, so it is still waiting after a restart.
  How the queue uses them is on [[queue]].
- A team that clarifies its issue (#206) is a record with one agent, at the
  before step, and checkout `none`: no slot and no branch.
- A led team (#211) is a record whose first agent is at the lead step, the
  taskmaster. Its agents at build, review and after are in the record from
  Start, with no session until their step starts them. A question librarian
  the taskmaster asks (#220) is added to it later, with `question` set, and
  stays in it once stopped ([[question-librarian]]).
- **The assignment** lists each role with its model and effort, and the
  kind of checkout (decision 23). A role's entry has `chosen` when the
  taskmaster chose a model, an effort or both for it (#432): left out when
  it chose nothing. The choice counts from the first start of the role's
  agent at its step ([[lead-choice]]). A choice for a role the assignment
  does not list yet, such as the planner of a led team, adds its entry. An
  entry has `picked: true` when the taskmaster picked its role for its step
  (#222): it took the place of every entry at that step, and keeps the
  `chosen` that was there; left out for every other role
  ([[lead-pick]]).

## Where the code is

- `src/main/pairs/record.ts`: the record's zod schema and its type
  `PairRecord`; `newTeamRecord`, the fields every new record shares;
  `isClarify`; `agentStep`, an agent's step on the path,
  none for a question librarian ([[question-librarian]]); `toPairView`, the record
  as the window shows it; and `PairStore`, the file of one project.
- `src/main/pairs/service.ts`: the three places a new record is built, each
  in `PairService`:
  - `queuePair`: a queued team, status `queued`.
  - `startPair`: a pair, status `starting`, started at once or when a queued
    team's turn comes.
  - `startClarify`: a team that clarifies, one planner from **Clarify**,
    status `starting`.
- `src/shared/pairs.ts`: `PairStatus`, `isActive`, the one rule for a team
  at work on its issue, starting or running (#397), and `statusRuns`, the one
  rule for a team not yet cleaned up, starting, running or merged (#470). The
  reconciler (`decide`), the event follower, `PairService`, `projectActivity`
  and the issue list (`groupIssues`, `clarifyAction`) ask `isActive`; the
  cap rule (`holdsAPlace`), the event follower and the status file ask
  `statusRuns`.
- `src/main/pairs/service.ts`: `PairIssue`, the issue as `PairService` is
  given it, built by `src/main/index.ts` from the issue list.
- Tests: `src/main/pairs/record.test.ts`.

## How it works

- **Every new record starts from `newTeamRecord({ id, issue, repo, createdAt })`.**
  It is pure and gives the fields that are the same for every new team: the
  issue's key, number, title and url; the repo's owner, name, path and
  default branch; the id and the creation time; and the empty fields of a
  team that has not run yet (`slot`, `branch`, `error`, `attention`,
  `mergedHead` and `endedAt`, all `null`).
- Each of the three callers spreads it and sets only what makes its kind of
  team different:

  | | `queuePair` | `startPair` | `startClarify` |
  | --- | --- | --- | --- |
  | `assignment` | the project's, worked out again when it starts | the project's, as it is now | the planner alone, checkout `none` |
  | `agents` | none | one per role of the assignment | `planner-1` |
  | `autoMerge` | the project's setting | the project's setting | `false`: it never merges |
  | `status` | `queued` | `starting` | `starting` |
  | `queuedAt` | now | the queued team's, or `null` | `null` |
  | `startAnyway` | from **Start anyway** | the queued team's, or `false` | `false` |
  | `waitsFor` | its open blockers, from **Start when unblocked**, or `null` | `null` | `null` |
  | `autoQueued` | whether auto queue asked for it (#430) | the queued team's, or whether auto queue asked | `false` |

- **Who is in the team is read from the assignment only at Start.**
  `startPair` works out `startingRoles`, `reviewed` and the lead's role from
  it once, as it builds the agents. Later its roles are read only by
  `startsOn`, for a choice, and by `teamStepRole`, for the role picked at a
  step, and its checkout by `isClarify`. So an entry added afterwards, such
  as the planner's for a choice (#432), adds no agent and changes no rule.
  An agent added later is made from `roleAssignment`, of the role
  `teamStepRole` gives ([[new-team-agent]]). A pick is the one change after
  Start to an agent already in the record: `keepPick` puts an agent of the
  picked role in the place of the unstarted one at its step
  ([[lead-pick]]).
- **The order of the agents** is the order of `TEAM_STEPS` in
  `src/main/pairs/assignment.ts`: lead, build, review, after (#211), as
  `teamRoles` lists the roles. An agent that joins later, such as a planner
  brought in by a request or at the round limit, is added at the end. The
  agents pane lists them in path order instead (`inPathOrder` in
  `src/main/sessions/agents.ts`), so a planner shows above the worker.
- Every new agent in a record is made by `newTeamAgent`: see
  [[new-team-agent]]. Its `sessionId` and `startedAt` are `null` until its
  session starts. How they are saved on the record then is in [[agent-start]].
- A queued team that starts keeps its id, and `startPair` builds its record
  again from `newTeamRecord`, so `createdAt` becomes the time it started. Its
  `queuedAt`, `startAnyway` and `autoQueued` are carried over.
- The builder copies the four repo fields one by one, so a `Repo`'s `folder`
  never reaches the record.
- Its return type is an explicit `Pick<PairRecord, ...>` of the fields it
  sets. A caller's record literal is typed `PairRecord`, so a new required
  field on the record fails to compile in each caller until it is set there.
- `PairStore.put` writes the whole file atomically, readable by you only
  (`0600`). A record
  put with status `starting` or `queued` replaces the earlier failed or
  stopped records of its issue. A done or merged one stays, so Done keeps it.
- The store reads the file with zod, so the order of a record's keys in the
  file means nothing.

## Decisions

- 2026-12-18 (#397): "a team at work on its issue, starting or running" has
  one definition, `isActive` in `src/shared/pairs.ts` next to `PairStatus`,
  so a new status between starting and running changes one place. 
  `record.ts` does not re-export it, so there is one way to reach it. The
  two rules in `decide.ts` built on it (a team that holds a place under the
  cap, a team that works on its issue) are predicates on top of `isActive`,
  not status lists. `statusRuns` stays apart: it adds `merged`, a different
  rule (see the next entry). Ruled out: a re-export from `record.ts`, which
  would leave two ways to reach it.
- 2026-12-19 (#470): "a team until it is cleaned up after its merge,
  starting, running or merged" has one definition, `statusRuns(status)` in
  `src/shared/pairs.ts` next to `isActive` and built on it (`isActive` or
  `merged`). It was written three times: the status file's
  staleness check, the queue's cap rule and the event follower. It takes a
  status, not a pair. It lives in `shared/pairs.ts` and not in
  `shared/team-status.ts`, so the cap rule and the event follower do not
  import from the status file's module; the status command still bundles it,
  since `shared/team-status.ts` imports it. The list in `src/main/index.ts`
  that adds `done` (the Agents pane) is a different rule and stays apart.
  Ruled out: leaving it in `team-status.ts` and importing it from there.
- 2026-12-15 (#251): one builder, `newTeamRecord`, gives every new record
  the fields it shares with the others, so one more fact about the issue or
  the repo on a record is added in one place, not three. It takes no flags:
  what differs between a queued team, a pair and a team that clarifies stays
  with each caller. Ruled out: the three record literals of about 30 lines it
  replaced, which had to change together.
- 2026-12-15 (#251): the builder takes the issue as
  `{ key, number, title, url }` and the repo as
  `Pick<Repo, 'owner' | 'name' | 'path' | 'defaultBranch'>`. A `PairIssue`
  and a `Repo` fit them, so the callers pass theirs as they are. Ruled out:
  importing `PairIssue` (see Gotchas), and moving it out of `service.ts`,
  which was outside the issue.

## Gotchas

- `PairIssue` is declared in `src/main/pairs/service.ts`, which imports
  `record.ts`. Code in `record.ts` cannot import it back without a circular
  import, so it takes the fields it needs as a plain type.
- A new field on `PairRecord` that every new team has the same way goes in
  `newTeamRecord` and its return type. One that differs by kind of team goes
  in each of the three callers.
- The schema gives some fields a default (`attention`, `mergedHead`,
  `queuedAt`, `startAnyway`, `waitsFor`, `autoQueued`, and an agent's
  `effort` and `startedAt`), so a file written before they were kept still
  reads. The type still requires them on a record the app builds.
- The code and the file say "pair" for any team, a team that clarifies too;
  the window says "team" (see [[glossary]]).
- A team's record is written only inside its project's run in
  `PairService` ([[reconciler]]). A run loads the records, and saves its own
  copy of each it changes, so a write from outside the run, between the two,
  is lost. That is why the names a team's agents give themselves come in as
  a `'names'` request (#532, [[chat-names]]).
- An agent's `nameKey` and `ownName` are optional, not nullable with a
  default: an agent from before #532 has neither, gets no naming part, and
  keeps its role as its name.
- The first agent of a record, or of a team's view, is not the agent that
  does the work: in a led team it is the taskmaster, and in the pane a
  planner can come before the worker. Code that means the worker finds the
  agent at build by its step, as `workSession` in
  `src/main/notifications/needs.ts` does (#211), never `agents[0]`.

## Known debt

- 2026-12-15 (#319): two places still take the first agent (see Gotchas).
  The Done list's tie-break name, in `AgentService` in
  `src/main/sessions/agents.ts`, is `pair.agents[0]`, the taskmaster's
  session name for a led team; it only orders two teams that ended at the
  same moment. The "a hand-off is waiting" item of `listNeeds` in
  `src/main/notifications/needs.ts` opens the first stopped agent in record
  order, so with the lead and the agent the hand-off waits for both stopped
  it opens the taskmaster's terminal.
- 2026-12-15 (#286): two test builders still write a whole `PairRecord` by
  hand: `queued()` in `src/main/pairs/record.test.ts` and `record()` in
  `src/main/pairs/events.test.ts`. Either could spread `newTeamRecord`.
  Two copies, so it was let go.
- 2026-12-15 (#286): the return type of `newTeamRecord`
  (`src/main/pairs/record.ts`) lists its 13 keys a second time, next to
  the body. It buys the compiler's check, so this is taste.
