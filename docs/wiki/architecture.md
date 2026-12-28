---
title: Architecture
summary: The main process and the window, the modules of the main process, how the window follows a view the main process keeps, the code they and the agent commands share, and the rules between them.
updated: 2026-12-28
---

## What it does

Hecaton is an Electron app with two sides. The **main process** does all the
work: it keeps the projects, asks GitHub through `gh`, starts and watches
Claude Code sessions through `claude`, runs git, keeps the event logs and the
terminals, and decides each team's next step. The **window** (the renderer)
only draws what the main process sends, and sends your actions back over one
typed contract.

```
+---------------------- main process ----------------------+
|  projects   forge(gh)   sessions(claude)   checkouts(git)|
|      \          |             |                 /        |
|       +------ pairs: reconciler + gates -------+         |
|                      |            |                      |
|                 event log      terminals (pty)           |
+----------------------|-- typed IPC --|-------------------+
                       |               |
+---------------------- window ----------------------------+
|  project tabs | agents | terminal + strip | issues       |
+----------------------------------------------------------+
```

## Where the code is

- `src/main/index.ts`: starts the app and wires the modules together.
  `src/main/window.ts`: the one window and its security settings
  ([[security]]).
- `src/main/<module>/`: one folder per module of the main process:

| Module | What it holds |
| --- | --- |
| `platform` | The only place with OS-specific code: running commands, pseudo-terminals, the paths of the data folder, private files and the check that a path is there, a platform's path rules, what a full path is, the path delimiter and the POSIX form ([[full-paths]]), the Review token file's check, the login-shell environment, finding tools, watching a folder ([[watching-a-folder]]), keeping the computer awake ([[keep-awake]]), system notifications and the Dock badge, showing a folder, and the menu bar's shape on each system. |
| `projects` | The project registry in `projects.json`, repo discovery, the settings and `checkSettings` ([[project-settings]]), which roles a project has on, the agent bar's choices, and what runs in each project for its tab. |
| `forge` | The interface `Forge` for issues, pull requests, checks, reviews, a login's permission and merging, with one implementation, `GhCliForge` ([[forge]]). Also "Blocked by" lines, and the issue list and its label filter. |
| `sessions` | The interface `SessionRunner` to start, list, attach to, stop and remove sessions, with one implementation, `ClaudeBackgroundRunner`. Also the agents of the selected project, the terminals and their output ([[restart-and-reload]]), chats, chat names, talks and explainers. |
| `checkouts` | Checkout slots: created, prepared for an issue and released. Also branch names and the trial merge that finds conflicting files. |
| `events` | The event log: reading, following and writing it, and the command lines a brief gives an agent. The commands themselves are in `src/cli/`. |
| `roles` | The role library ([[roles]]): loading the built-in roles and yours ([[role-files]]), filling in briefs ([[briefs]], [[brief-values]]), skills ([[skills]]), sign-offs and the wiki folder. |
| `pairs` | Team records, the reconciler and its executor, gates, hand-offs, requests and answers, merge, cleanup, each team's status file ([[status-command]]), and auto queue ([[auto-queue]]). |
| `keep-awake` | The keep-awake toggle: whether the computer is kept awake, and `keep-awake.json` ([[keep-awake]]). |
| `appearance` | Light or dark: the one choice that View > Appearance and the appearance switch set, kept in `appearance.json`, and the app's menu. |
| `layout` | The window's layout in `layout.json` ([[kept-layout]]): the pane widths, the strip's height ([[pane-sizes]]) and the project box. |
| `notifications` | What needs you across all projects, and what of it becomes a system notification and the Dock badge's count. |
| `usage` | The usage bars, from the rate limit snapshots the status line command writes. |
| `ipc` | The handlers of the typed contract between main process and window, and the registry that checks the sender and every argument first ([[security]]). |

- `src/main/platform/index.ts`: what `src/main/index.ts` takes from
  `platform`, and nothing more: `userDataPaths`, the data paths under
  Electron's user data folder, and the re-exports of `environmentStatus`,
  `startResolvingEnvironment`, `ensurePrivateDir` and `versions`. Every other
  module, and every test, imports the platform file it needs directly, such
  as `platform/exec.ts` for `run`. So a re-export added here for anyone but
  `src/main/index.ts` is used by no one (#357).
- `src/shared/`: types and pure functions that the main process, the window
  and the agent commands use. The contract itself is `src/shared/ipc.ts`:
  every request and event is declared there, and a missing handler is a type
  error.
- `src/main/ipc/handlers.ts`: `createHandlers`, one handler per request with
  the zod schema of its argument. A request that takes only a project's id
  uses `projectIdArg`, one that takes a team `pairArg` (a project's id and a
  team's id, the rule for which, `/^pair-\d{1,9}$/`, is written once there),
  and one that takes a session `sessionArg`, all three declared at the top of
  `createHandlers`. A request built on `pairArg` or `sessionArg` with a field
  of its own spreads its `.shape` into its own `z.strictObject`, as
  `pairs.restartAgent` and `pairs.setAutoMerge` do with `pairArg` and
  `agents.changeModel` and `agents.rename` with `sessionArg` (#388). A
  request with a project and a field of its own still writes `projectId:
  projectArg.shape.id`; see Known debt below. The `projects.*` requests take
  `id: projectArg.shape.id`. A change to a team's id changes `pairArg` only.
- `src/shared/agents.ts`: the small text helpers all three share:
  `firstCharacters`, the first characters of a text as you see them;
  `chatName`, a name a chat is given or a session gives itself, as the app
  keeps it; and `capitalized`, a role name or a label with its first letter
  capitalised where it starts a line
  you read (#325); and `noteText`, the line under a question for a note, "Role:
  text" or the text alone when the note has no role (#396). A new helper
  about an agent's own text, as `chatName` and `noteText` are, goes here; one
  for how the app words anything else goes in `src/shared/words.ts`.
- `src/shared/words.ts`: the helpers for how the app words things, which the
  main process, the window and the status command share (#498). Its one
  helper is `counted(count, singular, plural = singular + 's')`, a count and
  its noun, singular for one and plural otherwise: `1 team`, `2 teams`,
  `0 teams`, and `3 children` when the plural is given. Every text that says
  a count and its noun calls it: `activityLabel` ([[project-activity]]),
  `DivergedBranchError` ([[checkout-slots]]), `planningKickoff` and
  `planningLine` ([[round-limit]]), `projectBoxToggleTitle` and
  `projectBoxNote` ([[projects-and-repos]]), and `ago` in
  `src/shared/team-status.ts` ([[status-command]]), through which the status
  command bundles it into `status.cjs`. Texts that choose their words by a
  count in another way keep their own: those that pick a verb by the count
  (`DivergedBranchError`, `startsAfter`, `whenUnblockedRefusal` in
  `decide.ts`, `shippedSkillProblem` in `skills.ts`, `PairStrip` and
  `StartConfirm` in `IssueParts.tsx`), `ActiveLabelFilter`'s `no issues` for zero, and the
  checks gate's `The one check` or `All N checks` in `gates.ts`.
- `src/shared/pairs.ts`: beside the pair types, `joinAnd(names)` and
  `joinOr(words)`, the two ways to say a list of words in a message: `a, b and
  c` and `a, b or c`, and the one word alone or nothing for a list of one or
  none (#398). A message that lists words calls one of them. `joinAnd` is
  called by the pair description's badge text (`stateLabel` in
  `src/main/pairs/describe.ts`), `startsAfter` in `src/shared/pairs.ts`, and
  the blocker reasons of `whenUnblockedRefusal` and `waitingFate` in
  `src/main/pairs/decide.ts`. `joinOr` is called by the role file errors
  for `step` and `effort` (`parseRoleFile` in `src/main/roles/format.ts`) and
  by the step list of the request command's usage (`src/cli/request-args.ts`).
  The `' and '` joins of role names in `team.ts` and `gates.ts` are not
  these: they say "a and b and c" and stay.
- `src/shared/errors.ts`: `errorMessage(error: unknown)`, the one way to turn
  a thrown value into text: an `Error`'s message, or `String(error)` for
  anything else (#387). Every `catch` in the main process that needs the text
  calls it, and so do the `.catch` callbacks, as in `PairService` and
  `AgentService`. Three places keep their own rule, each a different rule and
  not a copy: the IPC registry in `src/main/ipc/registry.ts` gives the window a
  fixed `'Unexpected error'` for a value that is not an `Error`;
  `src/main/platform/tools.ts` takes the message only of a `CommandError` and
  `String(error)` of anything else; and `src/main/projects/store.ts` logs
  `String(error)` alone, which keeps the `Error: ` prefix.
- `src/shared/issues.ts`: beside the issue's types, `pullRequestUrl(repo,
  number)` and `issueUrl(repo, number)`, the one place that writes GitHub's
  host and its pages for a pull request and an issue (#390). `repo` is one
  `owner/name` string. `PairStrip.tsx`, `IssueView.tsx`, `issue-list.ts`,
  `team-status.ts` and `PairService` call them, and so does any code that
  needs such a link. A caller that holds a parsed key or a repo object joins
  `owner/name` itself.
- `src/preload/index.ts`: the small typed API the window gets, as
  `window.hecaton`.
- `src/renderer/`: the window, in React.
  `src/renderer/src/useMainView.ts`: `useMainView(event, request)`, the one
  hook with which the window follows a view the main process keeps, and
  `ViewRequest`, which types the pair (#365). Needs, activity, projects,
  usage, keep awake and appearance are followed with it, by `useNeeds`,
  `useActivity`, `useProjects`, `UsageBar`, `useKeepAwake` and
  `useAppearance`. `useIssues` and `useAgents` keep their own copy of the
  effect, since they follow the selected project only. `useOneAtATime.ts`
  beside it is the guard against a double click ([[window]]).
- `src/cli/`: the programs agents and sessions run: the report, request,
  status and chat-name commands, the edit guard ([[edit-guard]]), and the
  status line command. See [[agent-commands]].
- `eslint.config.mjs`: only `src/main/platform/` may import `child_process`,
  `node:child_process` or `node-pty`. `test/lint-rules.test.ts` checks the
  rule.
- `test/helpers/fake-forge.ts`, `fake-runner.ts`, `fake-pty.ts`: the in-memory
  fakes. `test/fakes/bin/`: the fake `claude`, `gh` and `caffeinate`.

## How it works

`CLAUDE.md` states these as rules. Here is why each holds:

- **Interfaces with fakes.** `Forge` and `SessionRunner` are interfaces, and
  tests use `FakeForge` and `FakeSessionRunner`. Of `platform`, what other
  modules are handed is an interface too, such as `PtySpawner` (faked by
  `FakePty`) and `AwakeStarter`. So most logic is tested with no `gh`, no
  `claude` and no network. Commands that do run in a test run against the
  fake programs on `PATH`.
- **Only `platform` spawns a process.** ESLint enforces it. Commands go
  through `run` in `src/main/platform/exec.ts`, which gives them empty
  standard input, terminals through `pty.ts`
  and `caffeinate` through `keep-awake.ts`, all with the command environment:
  on macOS that of your login shell, which an app started from the Dock would
  not have otherwise, and on Windows, which has none, the app's own with one
  `PATH` and the Windows tool folders in front ([[finding-programs]]).
- **Only `platform` tests for an OS.** No code outside `src/main/platform/`
  compares the platform with `'win32'` or `'darwin'`. A function there whose
  answer depends on the system is given the platform, which defaults to
  `process.platform`: as its last parameter, `platform: NodeJS.Platform =
  process.platform`, in `hasAppMenu`, `keepAwakeSupported`,
  `keepAwakeComputer`, `isFullPath`, `pathDelimiter`, `which`,
  `findProgram`, `versions`, `fallbackFolders` and `withFallbackPath`; as its
  first, in `keepAwakeStarter(platform, blocker)`, whose power save blocker
  comes after it ([[keep-awake]]); or in its options, in
  `resolveLoginEnvironment`. A caller outside passes it on with the same
  default. So a test on the Mac passes `'win32'` and checks the Windows rule,
  and the app gets the system it runs on ([[full-paths]],
  [[finding-programs]]). The agent commands do not import `platform/`, so a
  function there is given the path rules from `node:path` instead, `paths`,
  as in `checkIdentity` and `resolvedPath` (#563, [[full-paths]]).
- **One failure type for a command.** `run` rejects with a `CommandError`
  whose `kind` says how it failed, and a command that is missing or could not
  start is worded in one place, with `firstLine` for the output in a message
  ([[running-commands]]).
- **An argument array, never a shell string.** `run` takes an executable and
  its arguments. Text from GitHub, such as a title or a branch name, never
  reaches a shell.
- **The reconciler is idempotent.** Each run looks at the recorded state, the
  event log, the session list and GitHub, and takes the next step. Running it
  twice does nothing extra. That is what makes recovery after a restart work
  ([[restart-and-reload]]). How it runs is on [[reconciler]].
- **The window holds no truth.** It renders what the main process sends and
  sends back what you did, so a reload of the window draws everything again
  from the main process ([[restart-and-reload]]).
- **A view is asked for once, then followed.** `useMainView` subscribes to
  the event and asks with the request once. The view is null until the
  first of them arrives. Every event replaces it, and the answer sets it
  only when no event came first. `ViewRequest` lets in only a request with
  no argument whose result is the event's payload, so a mismatched pair
  fails to compile. An early event is kept over the answer because the
  answer is never newer: every service behind such a view sends the event
  of every change it makes, and never answers its request with state it has
  not sent. `NeedsService`, `ActivityService`, `UsageService`,
  `ProjectStore`, `applyAppearance` in `src/main/index.ts` and
  `KeepAwakeService` all keep that rule. An action on such a view, such as
  `keepAwake.set`, does not write the view from its answer: the change
  arrives as the event.
- **Decisions as pure functions.** Gates, the reconciler's decisions, parsers
  and rules such as `checkSettings` take data and return data, so they are
  unit tested without Electron. The executors around them, such as
  `PairService` in `src/main/pairs/service.ts`, carry the decisions out.

## Decisions

- The app is the controller (decision 6), opens no network port (decision 15)
  and is Electron with TypeScript (decision 16). See [[decisions]].
- 2026-12-16 (#325): a role name or a label is capitalised for display by one
  helper, `capitalized` in `src/shared/agents.ts`, beside `firstCharacters`
  and `chatName`. The pair strip, the status command's line on where the team
  stands, a notification's title and the lead's note in its body, and an
  agent's label in the agents view all call it. So a change to how a role is
  shown, such as a role whose name has a hyphen, is made once, and the text
  shown stayed what it was. Ruled out: a copy in each place (`capitalized` in
  `src/renderer/src/agents/PairStrip.tsx` and in `src/shared/team-status.ts`,
  `role()` in `src/main/notifications/needs.ts`, and an inline one in
  `AgentService` in `src/main/sessions/agents.ts`), four copies across the
  main process, the shared code and the window that had to change together.
- 2026-12-18 (#396): the line under a question for a note is said by one
  helper, `noteText` in `src/shared/agents.ts`, beside `capitalized`. The
  strip's `OpenQuestion` and `QuestionList` (the lead's note, and what a
  librarian found) and the body of a "needs you" notification in
  `src/main/notifications/needs.ts` all call it, so screen and notification
  say a note the same way. It takes `{ role: string | null; text: string }`,
  so a librarian's `lookedUp`, whose role is always set, needs no cast, and it
  returns a plain string, not JSX, so the main process can use it. Ruled out:
  a copy in each place, four of them in two files that had to change
  together.
- 2026-12-17 (#357): nothing in `forge` keeps pull requests fresh. The gates
  read a pull request, its checks and its reviews themselves when they are
  gathered, in `PairService.gatherGates` ([[merge-gates]]).
  `PullRequestWatcher`, which read each watched pull request every 20
  seconds, came with #17 but was never wired in, and was deleted with the
  other code in the main process that nothing used. Ruled out: keeping it
  next to the gates that do its job, which left a reader wondering who calls
  it.
- 2026-12-17 (#365): one hook, `useMainView`, follows a view the main
  process keeps, where six hooks each had a copy of the same effect. An
  event that came before the first answer wins, as `useProjects` already
  did. The other five let the older answer replace it, so the keep-awake
  toggle could show off while `caffeinate` ran ([[keep-awake]]). The hook
  returns the view only, so the view has one writer. Ruled out: returning
  `[view, setView]`, a second writer; a view type the caller names, or a
  map of events to requests, a second registry next to `Requests` and
  `Events` in `src/shared/ipc.ts`; and a project mode for `useIssues` and
  `useAgents`, a flag per caller for two copies.
- 2026-12-17 (#380): a rule the window needs is worked out once, in the main
  process, and sent in the view: `AgentsView.mainFailures` (from the pure
  `mainFailures` in `src/main/sessions/main-failures.ts`, which `listNeeds`
  calls too), `AgentView.canRestart` and `UsageWindowView.short`. The running
  teams are the ones `AgentsView.done` does not name. So the window holds no
  truth, and a notification and the pane cannot say different things
  ([[agents-pane]], [[stuck]], [[usage-bar]]). Ruled out: a copy of each
  rule in the window, which had to change with the main process's.
- 2026-12-17 (#387): the text of a thrown value is made by one function,
  `errorMessage` in `src/shared/errors.ts`, so a change such as adding an
  error's `cause` is made once. It had been written inline 19 times in
  `src/main/` and once more as a private `message` in `AgentService`. It lives
  in `src/shared/` and not in `platform`, since it is a pure function with no
  OS code. Ruled out: leaving the copies, since they had to change together;
  and folding the IPC registry's fixed `'Unexpected error'` into it, since that
  is a different rule. `String(error)` alone, as in `src/cli/` and
  `src/main/projects/store.ts`, and the `CommandError` check in
  `src/main/platform/tools.ts`, are also left: they are other rules.

- 2026-12-18 (#390): the web address of a pull request or an issue is written
  by `pullRequestUrl` and `issueUrl` in `src/shared/issues.ts`, since five
  places in the main process and the window each wrote `https://github.com/...`
  by hand, and another forge (#306) would have to change them all. They live in
  `src/shared/` and not in `forge/`, because the window needs them and cannot
  import from `src/main/`. The team strip's "PR #N" link uses the URL the forge
  reported (`pair.merge?.pullRequest?.url`) and falls back to `pullRequestUrl`,
  so it agrees with the team status file ([[status-command]]). Ruled out: a
  `repoName(parsed)` helper for the callers' join, since they join different
  shapes and are not copies; see Known debt.
- 2026-12-18 (#398): a list of words in a message is said by `joinAnd` or the
  new `joinOr` in `src/shared/pairs.ts`. The role file errors and the request
  command's step list each wrote the `slice(0, -1).join(', ')` and the "or" by
  hand, and `describe.ts` had a private `listed` that copied `joinAnd`; all are
  gone and no message changed. Ruled out: one `join(words, conjunction)`, since
  two small functions are two copies, within the rule of three (see Known
  debt); and giving the `' and '` joins of role names in `team.ts` and
  `gates.ts` to `joinAnd`, since that would change what the app says.
- 2026-12-21 (#498): a count and its noun are said by one helper, `counted`
  in a new `src/shared/words.ts`. Five places in the main process, the window
  and the status command each wrote `${n} ${n === 1 ? 'x' : 'xs'}`, two of
  them through a local `commits` and `times`, so a change to how a count is
  said, such as a thousands separator, had to be made at each. Every text
  stayed the same. It lives in a module of wording helpers that both sides
  import, as the issue suggests, and not in `src/shared/agents.ts`. Ruled
  out: one helper with modes for the texts that pick a verb by the count, say
  `no issues` for zero or say `The one check`, a god function; and moving
  `joinAnd` and `joinOr` into `words.ts` in the same change, not needed.

## Gotchas

- `CLAUDE.md`'s layout table names nine of the modules. `appearance`,
  `keep-awake`, `layout`, `notifications` and `usage` came later, each for
  one part of the window.
- The diagram is a sketch: modules such as `roles`, `keep-awake` and
  `notifications` are left out of it.
- A field made from a constructor parameter, such as a store's `writeFile =
  jsonFileWriter(file)`, is set in the constructor body, as `SlotManager`
  sets `this.git`, never in a field initializer. The build targets ES2023,
  where a field initializer runs before the parameter properties are set,
  so TypeScript refuses it (TS2729, "used before its initialization").
- A new view the window follows uses `useMainView`, and the service behind
  it must keep the rule under How it works: send the event of every change,
  also when saving fails, and never answer with state it has not sent.
  Otherwise an early event can leave the window on an older view.
- TypeScript cannot follow `ViewRequest` inside the generic, so
  `useMainView` types the answer as `IpcResult<unknown>` and casts its value
  once, the same kind of cast as in `src/preload/index.ts`.
- `counted` puts the count first, so a word between the count and the noun is
  part of the noun: `planningLine` says `2 more times` with
  `counted(rounds, 'more time', 'more times')`.

## Known debt

- 2026-12-15 (#321): `bringsInBefore` in `src/main/pairs/rounds.ts` checks
  the same fields of the app's `request-done` answer (the step `before`, the
  outcome `started` or `brought-back`) as `nextBeforeStep` in
  `src/main/pairs/lead.ts`. Two copies are fine; a third goes to a
  `tech-debt` issue.
- 2026-12-15 (#292): the pure decisions in `src/main/pairs/` (`describe.ts`,
  `gates.ts`, `team.ts` and `requests.ts`) import `inTimeOrder` as a value
  from `src/main/events/log.ts`, which also holds the log's file reader and
  writer. So that module mixes pure code and code that reads and writes
  files.
- 2026-12-17 (#452): the import of `../../shared/errors` comes after a module's
  other imports in some files and among them in others, in the modules of
  `src/main/` that call `errorMessage`. Lint passes; it is only a matter of
  order.
- 2026-12-21 (#506): in `src/main/roles/builtin.ts`, the import of
  `../../shared/words` comes after `../platform/files`, where `slots.ts` puts
  the shared import before the platform ones: the same matter of order.
- 2026-12-17 (#453): in `createHandlers` in `src/main/ipc/handlers.ts`,
  `sessionArg` and the seven requests `issues.get`, `issues.setLabel`,
  `agents.newChat`, `agents.talk`, `agents.newRole`, `pairs.start` and
  `pairs.clarify` still write `projectId: projectArg.shape.id` instead of
  spreading `projectIdArg.shape`. Each reads the same project rule, so no rule
  is copied; spreading it would only make them alike.
- 2026-12-18 (#390): `${x.owner}/${x.repo}` (or `.name`) is joined by hand where
  a caller holds a parsed key or a repo object, before it calls `pullRequestUrl`
  or `issueUrl` (`issue-list.ts`, `IssueView.tsx`, `PairService`). Not a copy
  under the rule of three, since the shapes differ; a `repoName(parsed)` would
  shorten them if more callers turn up. The two functions are also tested in one
  `it` in `src/shared/issues.test.ts`; two would name a failure more precisely.
  Taste only.
- 2026-12-18 (#468): `joinAnd` and `joinOr` in `src/shared/pairs.ts` differ only
  in the conjunction. Two copies are fine; a third, such as "a, b, nor c", goes
  to one function that takes the word. Taste only.
- 2026-12-21 (#506): the wording helpers the main process and the window
  share live in three modules: `counted` in `src/shared/words.ts`,
  `firstCharacters` and `capitalized` in `src/shared/agents.ts`, and `joinAnd`
  and `joinOr` in `src/shared/pairs.ts`. Moving them into `words.ts` was left
  out of #498, as the issue allows.
