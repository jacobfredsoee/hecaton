# Hecaton design

This design is being moved into the wiki, [`docs/wiki/`](wiki/index.md), one
part at a time (#221). Start at the wiki's index. What has not moved yet is
still here, and is still the source of truth for what the app does and why.
The map below says where each part of each section goes, and whether it has
moved. A section that has moved keeps its heading here, with one line that
names its pages.

If an issue and the wiki or this document disagree, raise it. If a decision
changes, change its wiki page, or its section here if it has not moved yet, in
the same pull request.

## The map

One row per part of a section: the page in `docs/wiki/` it goes to, and the
issue that moves it. A part is named by the bold words that open its
paragraphs. Part 14 (#276) takes this map out, and leaves each old heading with
its line.

| § | Part | Page in `docs/wiki/` | Status |
| --- | --- | --- | --- |
| Top | What Hecaton is, and its name | [`index.md`](wiki/index.md) | Moved (#263) |
| Top | Contents | This map | Moved (#263) |
| [1](#1-goals-and-limits) | Goals and limits, with the beta target under its Decisions | [`goals-and-limits.md`](wiki/goals-and-limits.md) | Moved (#263) |
| [2](#2-vocabulary) | Vocabulary | [`glossary.md`](wiki/glossary.md) | Moved (#263) |
| [3](#3-decisions) | Decisions, with the note on decision 19 | [`decisions.md`](wiki/decisions.md) | Moved (#263) |
| [4](#4-what-is-verified-about-claude-code) | Starting, listing, attaching, stopping, resuming, names, the trust prompt, the markers, the environment | [`claude-code-sessions.md`](wiki/claude-code-sessions.md) | Moved (#264) |
| 4 | The screen, typing, resizing, scrolling, Shift+Enter, `/theme` and the colour queries | [`claude-code-terminal.md`](wiki/claude-code-terminal.md) | Moved (#264) |
| 4 | `--model`, `/model`, a restart on the same conversation, `--effort` and `CLAUDE_EFFORT` | [`claude-code-models-and-effort.md`](wiki/claude-code-models-and-effort.md) | Moved (#264) |
| 4 | The status line command, its JSON and the rate limits | [`claude-code-status-line.md`](wiki/claude-code-status-line.md) | Moved (#264) |
| 4 | The report command in `auto` mode, `--allowed-tools` in `manual` mode, hand-offs typed by the app, chats naming themselves, a request on standard input, Read rules | [`claude-code-permissions.md`](wiki/claude-code-permissions.md) | Moved (#264) |
| 4 | The app's skills as a plugin folder | [`claude-code-plugins.md`](wiki/claude-code-plugins.md) | Moved (#264) |
| 4 | Not verified | Gotchas on [`claude-code-sessions.md`](wiki/claude-code-sessions.md), where both belong | Moved (#264) |
| [5](#5-architecture) | Modules and rules | [`architecture.md`](wiki/architecture.md) | Moved (#265) |
| 5, 6 | Keep awake, keep awake across a restart | [`keep-awake.md`](wiki/keep-awake.md) | Moved (#265) |
| [6](#6-data-on-disk) | Data folders and files | [`data-on-disk.md`](wiki/data-on-disk.md), and the team records in [`team-records.md`](wiki/team-records.md) | Moved (#265) |
| 6 | After a restart, after a reload | [`restart-and-reload.md`](wiki/restart-and-reload.md) | Moved (#265) |
| 6 | The team's status file | [`status-command.md`](wiki/status-command.md) | Moved (#265) |
| 6 | Per-project settings, the agent bar's choices, the wiki folder | [`project-settings.md`](wiki/project-settings.md) | Moved (#265) |
| [7](#7-projects-and-repos) | All of it, with moving the tabs | [`projects-and-repos.md`](wiki/projects-and-repos.md) | Moved (#266) |
| [8](#8-issues-and-blocked-by) | Groups, Clarify, filtering, selecting | [`issue-list.md`](wiki/issue-list.md), and the filter in [`label-filter.md`](wiki/label-filter.md) | Moved (#266) |
| 8 | "Blocked by" lines, start when unblocked | [`blocked-by.md`](wiki/blocked-by.md) | Moved (#266) |
| [9](#9-sessions) | Starting a session, names, state, terminal, environment | `sessions.md` | Not moved yet (#268) |
| 9 | Stopped chats, chat names, talks | `chats-and-talks.md` | Not moved yet (#268) |
| 9 | Typing into a session, an answer, sent back to you | `typing-into-sessions.md` | Not moved yet (#268) |
| 9 | Models and effort | `models-and-effort.md` | Not moved yet (#268) |
| [10](#10-checkout-slots) | All of it, with the trial merge | [`checkout-slots.md`](wiki/checkout-slots.md) | Moved (#266) |
| [11](#11-pair-lifecycle) | The reconciler, how step 7 runs, how steps 2 to 4 run | `reconciler.md` | Not moved yet (#269) |
| 11 | The queue, waiting for blockers | `queue.md` | Not moved yet (#269) |
| 11 | Built for teams, no reviewer, a team that clarifies | `teams.md` | Not moved yet (#269) |
| 11 | The after step | `path.md` | Not moved yet (#269) |
| 11 | Requests | `requests.md` | Not moved yet (#270) |
| 11 | Answers | `answers.md` | Not moved yet (#270) |
| 11 | Fixes and conflicts | `fixes-and-conflicts.md` | Not moved yet (#270) |
| 11 | A planning round at the round limit, a planning round the taskmaster began | `round-limit.md` | Not moved yet (#270) |
| 11 | Stuck | `stuck.md` | Not moved yet (#270) |
| [12](#12-event-log-and-the-report-command) | The log and its event types | `event-log.md` | Not moved yet (#271) |
| 12 | The report command | `report-command.md` | Not moved yet (#271) |
| 12 | The request command | `requests.md` | Not moved yet (#271) |
| 12 | An answer | `answers.md` | Not moved yet (#271) |
| 12 | The status command | `status-command.md` | Not moved yet (#271) |
| 12 | The chat-name command | `chats-and-talks.md` | Not moved yet (#271) |
| [13](#13-roles) | Role files, built-in roles, your own roles, switches, started from the agent bar, the roles folder | `roles.md` | Not moved yet (#272) |
| 13 | Briefs, their values, the wiki paragraph | `briefs.md` | Not moved yet (#272) |
| 13 | Skills | `skills.md` | Not moved yet (#272) |
| 13 | Who runs the pre-PR checks, rules for both roles, worker | `worker.md` | Not moved yet (#273) |
| 13 | Reviewer | `reviewer.md` | Not moved yet (#273) |
| 13 | The planner | `planner.md` | Not moved yet (#273) |
| 13 | The librarian | `librarian.md` | Not moved yet (#273) |
| 13 | Sign-off | `sign-off.md` | Not moved yet (#273) |
| 13 | The taskmaster, from #211 to #220 | `taskmaster.md` | Not moved yet (#273) |
| [14](#14-whose-approval-counts) | All of it, with who approves | [`approval.md`](wiki/approval.md) | Moved (#266) |
| [15](#15-merging) | Gates, a gate switched off, the after step holds the merge | [`merge-gates.md`](wiki/merge-gates.md) | Moved (#266) |
| 15 | Merge, the Merge button, after a merge, auto-merge | [`merging.md`](wiki/merging.md) | Moved (#266) |
| [16](#16-the-window) | The drawing, project tabs, status bar | `window.md` | Not moved yet (#274) |
| 16 | The agent bar | `agent-bar.md` | Not moved yet (#274) |
| 16 | Icons and emblems | `icons-and-emblems.md` | Not moved yet (#274) |
| 16 | Keep awake | `keep-awake.md` | Not moved yet (#274) |
| 16 | Contrast, light mode, label colours | `colours-and-themes.md` | Not moved yet (#274) |
| 16 | The agents pane, what runs where | `agents-pane.md` | Not moved yet (#275) |
| 16 | Badges | `badges.md` | Not moved yet (#275) |
| 16 | The issue view | `issue-view.md` | Not moved yet (#275) |
| 16 | The terminal pane, pane widths, Shift+Enter | `terminal-pane.md` | Not moved yet (#275) |
| 16 | The right pane, when the list is fetched | `issue-list.md` | Not moved yet (#275) |
| 16 | The usage bar | `usage-bar.md` | Not moved yet (#275) |
| [17](#17-notifications) | All of it | `notifications.md` | Not moved yet (#275) |
| [18](#18-security) | All of it | [`security.md`](wiki/security.md) | Moved (#267) |
| [19](#19-testing) | All of it | [`testing.md`](wiki/testing.md), its helpers in [`test-helpers.md`](wiki/test-helpers.md), and the end-to-end tests in [`end-to-end-tests.md`](wiki/end-to-end-tests.md), with how they measure the window in [`measuring-the-window.md`](wiki/measuring-the-window.md) | Moved (#267) |
| [20](#20-stack-and-tooling) | All of it | [`stack-and-tooling.md`](wiki/stack-and-tooling.md) | Moved (#267) |
| [21](#21-after-the-beta) | All of it | Not the wiki: each item not built is an issue labelled `idea` | Moved (#267) |
| [22](#22-the-roles-round) | The five roles, the path | `path.md` | Not moved yet (#276) |
| 22 | The taskmaster | `taskmaster.md` | Not moved yet (#276) |
| 22 | Questions | `questions.md` | Not moved yet (#276) |
| 22 | The wiki | `wiki.md` | Not moved yet (#276) |
| 22 | The rest | The pages above, less what they already say; the build order is dropped | Not moved yet (#276) |

## 1. Goals and limits

Moved to [`docs/wiki/goals-and-limits.md`](wiki/goals-and-limits.md).

## 2. Vocabulary

Moved to [`docs/wiki/glossary.md`](wiki/glossary.md).

## 3. Decisions

Moved to [`docs/wiki/decisions.md`](wiki/decisions.md), with the note on
decision 19. The decisions keep their numbers.

## 4. What is verified about Claude Code

Moved to six pages of the wiki:
[`claude-code-sessions.md`](wiki/claude-code-sessions.md),
[`claude-code-terminal.md`](wiki/claude-code-terminal.md),
[`claude-code-models-and-effort.md`](wiki/claude-code-models-and-effort.md),
[`claude-code-status-line.md`](wiki/claude-code-status-line.md),
[`claude-code-permissions.md`](wiki/claude-code-permissions.md) and
[`claude-code-plugins.md`](wiki/claude-code-plugins.md).

## 5. Architecture

Moved to two pages of the wiki: [`architecture.md`](wiki/architecture.md) and
[`keep-awake.md`](wiki/keep-awake.md).

## 6. Data on disk

Moved to six pages of the wiki: [`data-on-disk.md`](wiki/data-on-disk.md),
[`team-records.md`](wiki/team-records.md),
[`restart-and-reload.md`](wiki/restart-and-reload.md),
[`keep-awake.md`](wiki/keep-awake.md),
[`status-command.md`](wiki/status-command.md) and
[`project-settings.md`](wiki/project-settings.md).

## 7. Projects and repos

Moved to [`docs/wiki/projects-and-repos.md`](wiki/projects-and-repos.md).

## 8. Issues and "Blocked by"

Moved to three pages of the wiki: [`issue-list.md`](wiki/issue-list.md),
[`label-filter.md`](wiki/label-filter.md) and
[`blocked-by.md`](wiki/blocked-by.md).

## 9. Sessions

A session is a Claude Code background session started by the app:

```
claude --bg --name <name> --append-system-prompt-file <brief> --plugin-dir <skills> "<kickoff>"
```

run with the project's base folder as working directory. `--plugin-dir` is
there for a session with a role only (below).

- **Name:** `hecaton-<project>-<number>-<role>` for a pair agent in a project
  with one repo, and `hecaton-<project>-<repo>-<number>-<role>` in a project
  with several, lower case. `hecaton-` marks the app's sessions and
  `<project>` is the project id, so in the Hecaton project a name still reads
  `hecaton-hecaton-131-worker`. The repo part (#140), from the pure `repoPart`:
  none when the project has one repo, since it would only repeat the project;
  with several, the repo's slug with `<project>-` taken off its front when it
  starts with that (`finansberegner-backend` in the project `finansberegner`
  is `backend`). The full slug is kept when what is left would be empty or the
  same as another repo's part, shortened or not, so two repos never get the
  same part. Plain sessions you start yourself: `hecaton-<project>-chat-<n>`.
  An agent started from the agent bar with a role (#201), built-in or yours,
  as one started with your own roles before it:
  `hecaton-<project>-<role>-<n>`, such as `hecaton-memini-worker-2`, or
  `hecaton-memini-planner-1` for a planner (#205). The
  number counts per role and project, from 1, and is never used again while
  an agent with it is listed, stopped or not. The name ends in a number, so
  it is never a pair agent's, which ends in its role, and `chat` is a
  reserved name, so it is never a chat's. Such agents are also recorded in
  `agents/<project>.json`, and the app lists,
  stops, removes or resumes one only when that record names its session, so a
  session that merely has a matching name is never touched. A talk about an
  issue (#123): `hecaton-<project>-<number>-talk`, or
  `hecaton-<project>-<repo>-<number>-talk` with several repos, named as a pair
  agent whose role is `talk`, which is why no role may be named so
  ([section 13](#13-roles)). It ends in a word, so it is never a chat's or the
  name of an agent started from the bar, which end in a number. Talks are
  recorded in `agents/<project>.json` too, and the app touches a talk only
  when that record names its session and the session's name is a talk's, as
  for an agent started from the bar. The pure `talkSessionName` and `isTalkSessionName` decide.
  A planner on an issue (#206) is named as a pair agent whose role is
  `planner`, from `pairSessionName`: `hecaton-<project>-<number>-planner`,
  such as `hecaton-memini-12-planner`, with the repo part when the project
  has several repos. It is a pair agent: its team's record names its session,
  as for a worker. So is the taskmaster that leads a team (#211), named
  `hecaton-<project>-<number>-taskmaster`.
- **Names from before #140 stay.** Until #140 every pair agent and talk had
  the repo part, also in a project with one repo
  (`hecaton-memini-memini-12-worker`). Sessions keep the name they were
  started with: a pair keeps its agents' session names in its record and
  starts and restarts them with those, and `isTalkSessionName` takes a talk
  name with or without the repo part, so a talk started before is still one.
- **Only the app's own sessions are shown.** Sessions whose name does not start
  with `hecaton-` are ignored.
- **State** comes from `claude agents --json --all`, polled every few seconds.
  `--all` keeps stopped sessions in the list, with no `status`, so a stopped
  session (which `claude attach` resumes) is told apart from one that is gone.
- **A failed listing (#110)** keeps the last list and shows nothing at first.
  One slow listing is not worth a message: a listing that runs while the Mac
  sleeps is past its 15 second limit when it wakes. When three listings in a
  row have failed, the selected project's agents pane says "Could not list
  sessions" with the latest reason, and updates it on each further failure, so
  a real problem (Claude Code missing, the daemon down) still shows. The
  message goes as soon as a listing works. Other messages in the pane, such as
  a chat that could not start, are not cleared by a listing.
- **Terminal:** each visible session has a pseudo-terminal running
  `claude attach <id>`, drawn with xterm.js.
- **Untrusted folder:** when the start is refused, the app opens an interactive
  `claude` in a terminal in that folder so you can accept the trust prompt, then
  retries. This holds for a chat, a talk and an agent started from the agent
  bar with a role (#201), whose button in the agents pane then reads
  **Start Worker**, after the role's title.
- **Report command:** a pair's sessions start with `--allowed-tools` set to
  the report command, so reporting never stops on a permission prompt (see
  [`claude-code-permissions.md`](wiki/claude-code-permissions.md)). The prompt goes before that flag. A chat starts the same way
  with the chat-name command (#144). An agent whose role is at step `lead`
  (#208), and a question librarian (#220), gets the request command too,
  `Bash(<request program> *)` next to the report command's rule, at every
  start: the first, after its session was removed, and on another model. No
  other agent gets it
  ([section 12](#12-event-log-and-the-report-command)). Every session of a
  team also gets `Read(//<its team's messages folder>/**)` (#209), the pure
  `folderReadRule`, at every start, so it reads an answer's message file with
  no prompt: the folder is in the app's data folder, outside the base folder,
  and reading there stops on a prompt in `manual` mode
  ([`claude-code-permissions.md`](wiki/claude-code-permissions.md)). An agent of a
  team whose role's brief uses `{{status}}` (#210) gets the status command's
  rule, `Bash(<status program> *)`, the same way, so it reads where its issue
  stands with no permission prompt. A brief without it gets no rule for it.
- **The skills that ship with the app (#202, decision 40):** a session with a
  role, that is a pair's agent and an agent started from the agent bar with a
  role (#201), starts with `--plugin-dir` set to the app's skills folder,
  `resources/skills/` ([section 13](#13-roles)), so it has the app's skills,
  for that session only. Every start of one does: the first, a pair agent
  started again after its session was removed, and a **Model and effort**
  change, since a copy started with `--resume` keeps no plugin
  ([`claude-code-plugins.md`](wiki/claude-code-plugins.md)). A
  Restart that attaches to a stopped session keeps the one it had. A chat and
  a talk have no role and get none, so a chat stays a session with no special
  skills (#113). The folder is an absolute path, one item of the argument
  array, never through a shell, and comes before the prompt: `--plugin-dir`
  takes one value, so it cannot swallow it. A run from the source folder
  points at that checkout's `resources/skills/`. The pure `roleStartOptions`
  turns a role's brief file, the skills folder, its model and its effort into
  start options, and every start of a session with a role goes through it, so
  none leaves the skills out.
- **The taskmaster's session (#211).** In a team led by the taskmaster,
  Start starts its session alone, on the model and effort the project gives
  the role, with its brief ([section 13](#13-roles)) and the fixed first
  prompt, with only the issue's key filled in (`leadKickoff`): "Lead issue
  `<key>`. Read it and decide whether it is planned first. Your brief has the
  steps." It starts with the rules for the report, request and status
  commands and for its team's messages folder, as above. When its session
  was removed, Restart starts it again with a first prompt of its own,
  `leadRestartKickoff`: "You were started again. Run the status command and
  continue from what is there. Your brief has the steps." It has no branch
  or pull request of its own to read again, so it does not get the one the
  other agents get ([section 11](#11-pair-lifecycle)).
- **A question librarian's session (#220).** A librarian the taskmaster asks
  a question ([section 11](#11-pair-lifecycle)) is started in the base
  folder, as every agent of a team is, on the model and effort the project
  gives its role, with its question brief ([section 13](#13-roles)) and the
  fixed first prompt that names the question's file, never its text
  (`questionKickoff`): "Answer the question in `<file>` in your messages
  folder. Your brief says how." Its session is named after the team's, with
  its id at the end: `hecaton-<project>-<number>-librarian-q1`. It starts with
  the rules for the report and request commands and for its team's messages
  folder. When its session was removed, Restart starts it again the same way.
- **Environment:** sessions start without the variables that mark a process as
  running inside another Claude Code session: `CLAUDECODE`, `CLAUDE_PID`,
  `AI_AGENT`, `CLAUDE_JOB_DIR` and every `CLAUDE_CODE_*`, such as
  `CLAUDE_CODE_CHILD_SESSION` and the messaging socket and token. They are
  matched by name, because Claude Code adds new ones
  ([`claude-code-sessions.md`](wiki/claude-code-sessions.md)).
  `CLAUDE_EFFORT`, which a session also sets, is left alone: every session sets
  its own (#99). Only the ones in the app's own environment are
  removed, which it inherits when it is launched from inside a session. A
  setting your shell profile adds, such as `CLAUDE_CODE_USE_BEDROCK`, still
  reaches the sessions of an app started from the Dock. The same applies to
  `claude attach` and to the `claude` that asks you to trust a folder.

**Stopped chats and role agents (#102).** A chat, a talk (#123) or an agent
started from the agent bar with a role (#201) whose session is stopped, by Stop in the app or
in any other way, is listed under **Done** in the agents pane
([section 16](#16-the-window)), not with what runs.

- **Restart** on it attaches, which resumes the session on the same
  conversation ([`claude-code-sessions.md`](wiki/claude-code-sessions.md)). It is back in the top list at once, as "starting"
  while Claude Code still lists it as stopped, for at most 30 seconds. If the
  attach ends before the session runs, it goes back under Done.
- Stop's confirmation says where it goes: "Stop Chat 1? Its conversation is
  kept, and you can restart it from Done."
- A session removed outside the app is gone and listed nowhere, as before.
- `--all` keeps stopped sessions in the list, so after the app restarts the
  same agents are under Done.
- A pure `agentGroup` decides: the session, and whether it is being restarted,
  in; the top list, Done or nowhere out.
- **When it stopped (#150).** Claude Code's listing has no stop time, so the
  app keeps one: the first listing that shows a session stopped that the
  listing before showed running gives it the time of that listing. It is kept
  by session id in `agents/<project>.json`, for every project, so it survives
  a restart of the app. It is forgotten on Remove and on a **Model and
  effort** change (a new session), cleared on Restart, and dropped once the
  session runs again or is no longer listed. A session that stopped while the
  app was closed, or before #150, has none. The pure `stopTimes` decides,
  from the times kept, the listing before and this one.
- A stopped pair still leaves the agents pane. Its agents are restarted from
  the pair ([section 11](#11-pair-lifecycle)).

**Names you give chats (#115).** A chat is "Chat N", from the number in its
session's name, until it names itself (#144, below) or you give it a name of
your own with **Rename** ([section 16](#16-the-window)). The name is one line,
trimmed, at most 60 characters. Saved empty, the chat shows the name it gave
itself again, or "Chat N" if it has none. The app keeps it in
`agents/<project>.json` by session id and shows it wherever the chat's name
shows: the agents pane, the title above the terminal, "... is stopped. Its
conversation is kept." and what needs you. The name stays inside the app. It is
never passed to `claude`, and the session keeps its own name, by which the app
finds the chat; so the list stays sorted by session, and a renamed chat keeps
its place. The name is kept across a restart of the app, a restart from Done
and a **Model and effort** change, which starts a new session and carries the
name over.
Remove forgets it. Chats are renamed with **Rename**, not with Claude Code's
`/rename`: that changes the session's own name
([`claude-code-sessions.md`](wiki/claude-code-sessions.md)), and the chat would
drop out of the app. Agents started from the bar with a role, talks and pair
agents keep the names the app gives them, for now.

**Chats name themselves (#144).** The app cannot take a name from Claude Code,
whose session list has no title ([`claude-code-sessions.md`](wiki/claude-code-sessions.md)), nor from what you type, which it
passes to the terminal key by key; and reading Claude Code's own conversation
files would tie it to an internal format. The chat knows what it is about, so
it names itself, the way pair agents report: by running a command.

- Every new chat, however it is started, gets a random key and a short brief,
  written to `briefs/<project>/<session-name>.md` and passed with
  `--append-system-prompt-file`, so it is not part of the conversation. The
  brief gives it the chat-name command with its own name file,
  `chat-names/<key>.json` ([section 12](#12-event-log-and-the-report-command)),
  and says: as soon as you know what this conversation is about, usually from
  the first request, name it in a few words by running the command; run it
  again only when the conversation moves to a clearly different subject; do
  not mention the name or the command unless asked. The chat starts with
  `--allowed-tools` set to that command, so naming never stops on a
  permission prompt ([`claude-code-permissions.md`](wiki/claude-code-permissions.md)). The key goes in `agents/<project>.json`
  with the chat.
- The app watches `chat-names/`, and reads it every 10 seconds in case the
  file system gives no notice. A name it reads follows the rules for a name
  from **Rename**: one line, trimmed, at most 60 characters. An empty one is
  ignored and the name the chat had stays. It is kept in
  `agents/<project>.json` by session, next to yours but apart from it.
- **A name you give with Rename always wins.** The chat's own name never
  overwrites yours. Save yours empty and the chat's own name shows again, or
  "Chat N" if it has none. The order is: yours, then its own, then
  "Chat N".
- It shows wherever a renamed chat's name shows, and is kept and forgotten
  like one: across a restart of the app, a restart from Done (the same
  session, which keeps its brief) and a **Model and effort** change, which
  passes the brief again, with the same key, and carries the name and key
  over. **Remove** forgets both and deletes the name file.
- A chat started before #144 has no key: it gets no brief on a model change,
  and stays "Chat N" until you rename it. Talks, agents started from the bar
  with a role and pair agents get no chat brief.
- The name is text from an agent. The app shows it as text; it never reaches
  a shell or `claude`, and the session keeps its own name, by which the app
  finds the chat.

**Talks (#123).** **Talk about it** on the issue view
([section 16](#16-the-window)) starts a talk: a chat, a session with no role in
the project's base folder, whose first prompt points it at the issue. It is a
stand-in for the planner of the roles round
([section 22](#22-the-roles-round)). In a project with a role at the before
step on, **Clarify** takes its place and starts that role on the issue
(#206, [section 11](#11-pair-lifecycle)). A talk already started stays in the
agents pane.

- The prompt is fixed app text with only the issue's key filled in, never its
  title or description, and goes to `claude` as one item of the argument
  array: "Read issue `<owner>/<repo>#<n>` on GitHub, with its comments and any
  issues it links to. Then tell me in a few lines what it asks for and what
  looks unclear or missing, and ask what I want to do with it. We may refine
  it, split it, or just talk it through. Do not change the issue or file new
  ones until I say so, and show me the change before you make it. Do not
  change any files." The agent reads the issue itself with `gh`. The pure
  `talkPrompt` refuses anything that is not a key.
- It runs on your Claude Code default model and effort. **Model and effort**
  changes it afterwards, as for any chat; the record follows it to its new
  session.
- One talk per issue. The main process decides: while the record names a
  session that is listed, stopped or not, the button opens that one and starts
  nothing. A talk removed with **Remove** is forgotten, and so is one whose
  session was removed outside the app; the next click starts a new one. Two
  clicks at once start one talk.
- It is listed with the chats as "Talk #12", "Talk app#12" when the project has
  several repos, with the same actions as a chat but **Rename**: **Model and
  effort**, **Stop**, **Remove**, and **Restart** under Done. It survives a
  restart of the app and a model change, like a chat.
- A folder not trusted yet is asked about as for a chat; the button in the
  agents pane then reads **Start talk**, and starts the talk.

**Typing into a session.** The app writes to a session's terminal in exactly two
cases: you typed it, or the app delivers a hand-off line
([section 11](#11-pair-lifecycle)), the answer line (#209) among them. A hand-off is only written when the session
is `idle`. It is never written to a session that is `busy`, and above all never
to one that is `waiting`, because a carriage return would answer its permission
prompt.

The delivery code checks this itself, with a fresh `claude agents` rather than
the last poll, right before it types. It uses the session's attach terminal
when one is open. Otherwise it opens one, waits until the screen has drawn,
looks at the session list again, types, and closes the terminal shortly after.
It types the line, then a carriage return 250 ms later. A line is one line of
plain text.

**An answer (#209).** When the agent that leads the issue has answered
another agent's question ([section 11](#11-pair-lifecycle)), the app tells
that agent with one fixed line, the pure `answerLine`, worded from the role of
the agent that answered:

```
The taskmaster answered your question. Read 001-taskmaster-1-to-worker-1.md in your messages folder and continue.
```

A question librarian's answer to the taskmaster (#220) gets the same line,
worded from its role: "The librarian answered your question. Read
002-librarian-q1-to-taskmaster-1.md in your messages folder and continue."

It names the message file, never its full path: the delivery takes printable
ASCII only, and a home folder can hold other characters. Nothing of the
answer is in it (decisions 19 and 31): the role is a role name, and the
file's name is made by the app from a number and two agent ids. It is a
hand-off like the others, named by the request, so it is typed only when the
session is `idle`, once, with its `handoff-delivered` event, which names the
file as `message`, and never twice after a restart. One waiting on a stopped
or gone session raises the same alert as any hand-off.

**Sent back to you (#208).** When the agent that leads the issue asks the app
to start a step whose agent is idle, stopped or gone, the app brings that
agent back with one fixed line, the pure `sentBackLine`:

```
Issue <owner>/<repo>#<n> was sent back to you. Read it again and continue.
```

It is a hand-off like the others, named by the request (`<agent> request
<time>`), so it is typed by the same delivery, only when the session is
`idle`, once, with its `handoff-delivered` event, and never twice after a
restart. A stopped session is resumed first; one that stays stopped, or is
gone, raises the same alert as any hand-off waiting on it.

**Models (#39).** A session starts with `--model <model>` when one is chosen,
and with no `--model` for your Claude Code default. The model comes from, the
strongest first: the choice made for this one agent (under an icon of the
agent bar (#113), or when it was restarted on another model), the project's
setting for its role
([`project-settings.md`](wiki/project-settings.md)), the role file's `model`
([section 13](#13-roles)), and else your default. The app keeps no list of
model names: it offers Claude Code's aliases and takes a full name as text. A
pair's agents get theirs in the team's assignment, which keeps one model per
role, and each agent in the team record keeps the model it runs on. The
taskmaster does not choose models (decision 35, #211).

**The Model field (#164)** is the same in the agent bar, in **Model and
effort** on a running agent, and for a role in a project's settings: a text
field with an arrow at its right end, and a list of the default and the
aliases, in the ARIA combobox pattern. The Effort field next to it in all
three places looks the same (#179, under Effort below). Empty means the default, which the
placeholder says: "Default model" in the agent bar, "Default" in **Model and
effort**, and "Default" or the role file's model in the settings. The list's
first entry is that default (#169), with the same text as the placeholder, so
there is a way back to it, as the Effort field has with its first choice.
Picking it empties the field, which then shows its placeholder, and an agent
started then gets no `--model`. It looks like the aliases under it, and is the
current entry while the field is empty. Opening the list, by the arrow,
Alt+Down, or Down while it is closed, always offers every entry, whatever the
field holds, with the current one marked and highlighted. Typing narrows it to
the entries whose text contains what was typed, so "def" offers the default,
and clearing the field offers them all again; when what was typed is already
the one alias it matches, the list closes, since it has nothing else to offer.
A full model name is typed as before and checked the same way. Enter or a
click picks the highlighted entry; Escape, Tab and a click outside close the
list and keep what is in the field. The field used a browser datalist before,
which offers only the entries that match what the field holds, so a field
holding `opus` offered nothing else. The list is a popover in the top layer,
placed under the field, or over it when only there it fits, so no bar, dialog
or pane edge cuts it off, and it is drawn in the window's colour variables, in
light and dark mode ([section 16](#16-the-window)). The pure `listEntries`,
`shownEntries`, `listAfter` and `listPlace` decide what it holds, what it
offers, which entry is highlighted, and where it goes.

**Effort (#103).** The same holds for the effort, Claude Code's `--effort`
with its five levels `low`, `medium`, `high`, `xhigh` and `max`. A session
starts with `--effort <level>` when one is chosen, and with no `--effort` for
your Claude Code default. The effort comes from the same sources in the same
order as the model: the choice for this one agent, the project's setting for
its role (`roleEfforts`), the role file's `effort`, and else your default. A
pair's assignment keeps one effort per role next to its model, and each agent
in the team record keeps the effort it runs at. Unlike models, the levels are
a fixed list, so the app offers exactly these and accepts nothing else.
`CLAUDE_EFFORT` in the app's environment does not reach a session
([`claude-code-models-and-effort.md`](wiki/claude-code-models-and-effort.md)), so the app leaves it alone and "default" means your own setting.
The pure `chooseModel` and `chooseEffort` decide the order, and `startArgs` the
command line.

**The Effort field (#179)** is a select, with the default as its first
choice, and it looks like the Model field next to it, in the agent bar, in
**Model and effort** and in the settings. While the default is chosen its
text is muted, as the Model field's placeholder is, and a chosen level such
as "high" is normal text, as a typed model is. It drops the system's look
(`appearance: none`), so its text starts where the Model field's does, at
the form's padding and nothing more: macOS added 4 px of its own before. It
has the Model field's arrow, the same 8 by 5 chevron in the same place,
with the same 18 px kept on the right so the text never runs under it. It is
muted, and normal text while the pointer is on the field. The arrow is only
drawn: a click anywhere on the field, the arrow too, opens the system's list,
whose choices keep the normal text colour.
Disabled, its text is muted, and its focus ring, tooltip and accessible name
are the select's own.

Each agent shows the model and effort it really runs on its model line, from
its status line (`model.display_name` and `effort.level`): "Opus 5.5, high
effort". Until that arrives it shows the ones asked for, "not confirmed yet".
If they differ it shows both: "Sonnet 5.5 (asked for opus)", "Opus 5.5, low
effort (asked for high)". A status line that names no effort shows the effort
asked for, or none for your default. The pure `modelLine` decides.

**Restarting on another model or effort.** Typing `/model` into a session asks
a question on screen ([`claude-code-models-and-effort.md`](wiki/claude-code-models-and-effort.md)), so the app never changes a running session's
model that way. **Model and effort** on a selected agent restarts it instead,
starting from the model and effort it runs on, so changing one keeps the
other. The app stops the session, starts it again under the same name on the
same conversation with `--resume <sessionId>` and the new `--model` and
`--effort` (and a role's brief again), and removes the old session so the
agent is listed once. Its conversation is kept. A restart passes the effort
again, since one without `--effort` runs at your default
([`claude-code-models-and-effort.md`](wiki/claude-code-models-and-effort.md)). It does
this only when the session is `idle` or stopped, by a fresh `claude agents`
right before. While it is `busy` or `waiting` the change shows as pending on
the agent, naming what changes ("Restarts on sonnet when idle", "Restarts on
high effort when idle"), and is made when the agent is next idle; nothing is
typed and nothing is stopped meanwhile. A pending change lasts while the app
runs. The pure `whenToRestart` decides now, pending or gone, and `pendingLine`
says it. A pair's agent is restarted in the pair's own reconciler run, which
records the new session, model and effort on the agent and writes a
`model-changed` event with both. The window keeps showing the agent across the
restart, although its session id is new.

**Known gap:** `claude agents` cannot see text you have typed into a session's
terminal but not sent. A hand-off typed into that terminal is added to your
text and sent with it. Holding hand-offs while such text is waiting is left for
later.

## 10. Checkout slots

Moved to [`docs/wiki/checkout-slots.md`](wiki/checkout-slots.md).

## 11. Pair lifecycle

```
(queued) -> start -> implementing -> in review -> approved -> merged -> cleaned up
                                        ^    |
                                        |    v
                                 changes requested (rounds, max 3)
```

A team with no role at review (#198), such as the worker alone:

```
(queued) -> start -> implementing -> waiting to merge -> ready to merge -> merged -> cleaned up
```

A team with a role at after (#217), such as the librarian: once approved and
signed off, the librarian files what the issue taught. Its push goes back to
review, and is not a round; with nothing to file, the approval there stands.

```
... -> approved -> signed off -> filing -> pushed -> in review -> approved -> merged -> cleaned up
                                        -> nothing to file -----------------> merged -> cleaned up
```

A team led by a taskmaster (#211) decides first whether its issue is planned,
then goes on as any team ("Built for teams" below):

```
(queued) -> start -> deciding -> implementing -> ...
                     deciding -> planning -> implementing -> ...
```

With a librarian on, the taskmaster decides again once the pull request is
approved and signed off: whether the librarian files, or the merge goes on
without it (#219, "Built for teams" below).

Side states, each of which needs you: `needs you` (a question that comes to
you; in a team led by a taskmaster, only one it passed on or could not take,
#213), `permission prompt` (from the session list), `round limit`, `checks
limit`, `stuck`, `failed`, `stopped`. With a role at `before` on, the round limit is a
`planning` round instead (#207), which needs you only when its planner asks.

**What the reconciler does, in order, for each pair**

1. **Start.** On "Start": check the cap, prepare a slot, create the pair record
   with a fresh token per agent, render the briefs of the roles that start
   first and start their sessions: the role at `lead` (the taskmaster) when
   the project has one on (#211), else the role at `build` (the worker). The
   pure `startingRoles` picks them by step.
   When every place under the cap is taken, the issue is queued instead
   (status `queued`) and starts by itself when its turn comes (#100, "The
   queue" below). A blocked issue can instead wait for its blockers, with
   "Start when unblocked" (#117, "Waiting for blockers" below).
2. **Reviewer start.** When the worker reports `pr-opened` and GitHub confirms
   an open pull request from the pair's branch, start the agents at `review`
   (the reviewer) with the reviewer brief. A team with no role at review has
   no review step: nobody is started, and GitHub is not asked for it.
   **After step start (#217):** in a team with a role at `after` (the
   librarian), start it once the pull request is approved and signed off,
   with nothing to fix first ("The after step" below). In a team led by a
   taskmaster, ask the taskmaster instead, and start it only when it does
   not decide (#219, "Built for teams" below); its own request starts it as
   any request does. **Build step start
   (#211):** in a team led by a taskmaster, start the agents at `build` once
   the taskmaster has settled the before step ("Built for teams" below).
3. **Hand-offs.** When one role reports a hand-off event, type one fixed line
   into the other session once it is `idle`:
   - an agent reported `pr-updated`: tell each agent at review, worded from
     the role that pushed, the worker or the librarian (#217)
     `The worker pushed new commits to PR #<n>. Review the new head.`
   - reviewer reported `verdict`: tell the agent that pushed the head it
     reviewed (#216), in a pair the worker
     `The reviewer posted a verdict on PR #<n>. Read it and continue.`
   - the planner reported `planned` at the end of a planning round (#207):
     tell the agent that reported the pull request
     `The planner updated issue <key>. Read it again, then the latest review on PR #<n>, and continue.`
     At the end of a planning round the taskmaster began (#212), below the
     round limit: tell each agent at build started before the round began,
     and each agent whose question the taskmaster sent to planning in the
     round (#213)
     `The planner updated issue <key>. Read it again, and continue.`
   - in a led team, another agent reported `failed` (#212): tell the
     taskmaster, worded from the failed agent's role
     `The worker failed. Run the status command and decide what to do.`
   - in a led team, another agent reported `needs-you` and its question went
     to the taskmaster (#213): tell the taskmaster, once per question, worded
     from the asking agent's role
     `The worker has a question. Run the status command and decide.`
   - in a led team, the after step is due (#219): tell the taskmaster, once
     per pull request, worded from the role at after, and "signed off" alone
     when no agent's approval counts
     `PR #<n> is approved and signed off. Run the status command and decide whether the librarian runs.`

   And when the pull request's head cannot merge (#88), tell the agent that
   reported the pull request, once per head commit:
   - every check that counts has finished and one failed or was cancelled,
     and the project has its Checks gate on (#197):
     `Checks failed on PR #<n>. Read them and fix.`
   - GitHub reports a conflict with the default branch:
     `PR #<n> conflicts with <default branch>. Update your branch and push.`

   Once an agent at the after step has pushed, a conflict goes to whoever
   wrote the conflicting files instead, with one of three lines, and the
   librarian may be handed a fourth after it ("Conflicts" below, #218).

   A `signed-off` report (#215) is no hand-off: it types nothing, and the
   pair stays approved. In a team with a role at `after`, it is what the
   after step waits for (step 2, #217).

   And when a request brings an agent back (#208, "Requests" below), tell it
   `Issue <owner>/<repo>#<n> was sent back to you. Read it again and continue.`
   And when the lead's answer to an agent's question is saved (#209,
   "Answers" below), or a question librarian's answer to the lead (#220, "A
   question for a librarian" below), tell that agent
   `The <role> answered your question. Read <file> in your messages folder and continue.`
4. **Round limit.** When the number of `request-changes` verdicts since the
   start, or since the latest `planned` that ended a round at the round limit
   (#212), reaches `maxRounds`, deliver no
   further hand-off. With a role at `before` on in the project, start a
   planning round (#207, below). Else mark the pair `round limit`: it needs
   you. A team with no review step has no rounds.
5. **Gates.** Compute the merge gates the project has on
   ([`merge-gates.md`](wiki/merge-gates.md)), from its settings as they are now
   (#197).
6. **Merge.** If auto-merge is on for the pair, its approval is not your click
   on Merge ([`approval.md`](wiki/approval.md)), every gate it has on
   is open, and the merge does not wait for the after step (#217,
   [`merge-gates.md`](wiki/merge-gates.md)), merge.
7. **After merge.** Stop the team's sessions, the librarian's too, release
   the slot, mark the pair done, and watch the default branch's pipeline.

**The queue (#100).** A project runs at most `pairsAtOnce` pairs. Pressing
Start when they are all taken queues the issue instead of refusing it.

- Start is still refused when the issue is not in the list, a pair is already
  on it, an open pull request closes it, or it is blocked and neither "Start
  anyway" nor "Start when unblocked" was used. An issue already queued, or
  waiting for its blockers, is refused: "#12 is already queued."
- Each project has its own queue, first in, first out: by the time each was
  queued. A queued pair has a record ([`team-records.md`](wiki/team-records.md))
  but no slot, branch, tokens or
  sessions. Its event log starts when it starts.
- Starting with free places while others are in line queues the issue behind
  them: no one jumps the queue.
- The next queued pair starts as soon as there is a free place: a pair is
  stopped, fails to start, or is merged, or "Teams at once" is raised (as many
  start as now fit). A merged pair keeps its place until it is cleaned up,
  moments later in the next reconciler run, so the next pair never takes a
  checkout that is still being released. If its clean-up fails, it keeps its
  place, and its slot, until the clean-up succeeds; that failure needs you
  already. A running pair that needs you keeps its place. Lowering "Teams at once" stops nothing: the queue waits until
  fewer pairs run than the new cap.
- When its turn comes, the start checks run again: the issue is still in the
  list, has no open pull request, and is not blocked, unless it was queued with
  "Start anyway". If one fails, the pair leaves the queue: it is marked
  `failed` with the reason, shown under Queued in the Agents pane and on the
  issue, and you are notified (section 17). The next one in line goes instead.
  A queued pair whose start then fails, for example on a branch that moved on
  both sides, leaves the queue the same way.
- The checks need the issue list. Until it has been fetched in full once in
  this run of the app (every repo, and the blockers looked up), and while a
  fetch is under way, the queue waits rather than send every pair away as not
  in the list. A project with a queued pair, or one waiting for its blockers,
  has its issue list fetched once a minute, like one with a running pair. After
  a pair in the project merges, the list is fetched again at once (#117), so
  the next link in a chain does not wait for the minute.
- **Remove** takes a queued pair, or one that left the queue, out of the list
  with no confirmation: nothing was started.
- Pure functions decide: `decide` (start, queue or refuse; stop; remove; which
  queued pairs start), `nextFromQueue` (the next in line, with the checks run
  again) and `queueOrder`.

**Waiting for blockers (#117).** "Start when unblocked"
([`blocked-by.md`](wiki/blocked-by.md)) queues a blocked issue to wait until
its blockers are closed.

- A waiting pair is a queued pair with the open blockers it waits for
  ([`team-records.md`](wiki/team-records.md)): no slot, branch or sessions. It
  has no place in line: it takes
  none of the project's places, and holds no one up. Issues behind it that are
  ready start as usual.
- A pair works on an issue when it is starting, running, queued or waiting. A
  pair that merged also counts, for a while: GitHub closes the issue that
  "Closes #N" names a little after the merge, not at once, so a list read just
  after the merge can still show it open. A merged or done pair counts until
  the issue list has been read in full five minutes after its merge
  (`MERGED_ISSUE_CLOSES_WITHIN_MS`, the same five minutes after which
  [`merging.md`](wiki/merging.md) flags an issue still open after its merge).
  The list knows when it was
  last read in full: the start of the oldest repo fetch behind it (`listedAt`).
  The merge time is taken once GitHub has merged. The list is fetched right
  after the merge and once a minute, so a waiting pair moves on within about a
  minute of GitHub closing the issue, and leaves only when a list read after
  the five minutes still shows it open.
- Once none of its blockers is open, it moves on at once: it joins the line,
  by the time it was first queued, not by when its blockers closed. So if a
  place is free and no one is in line before it, it starts; otherwise it waits
  its turn. With one place, if #113 was queued waiting before #110 was queued
  ready, #113 goes first once #111 and #103 are closed. Its turn runs the start
  checks as for any queued pair.
- It keeps waiting while a pair works on each open blocker, also one that
  opened while it waits. The blockers it shows follow the list.
- Once an open blocker has no pair working on it, it leaves the queue: it is
  marked `failed` with the reason, "#111 is still open, but no team works on
  it", and you are notified, as for a queued pair that could not start. That
  happens when the blocker is removed from the queue, fails to start, is
  stopped, or is done while its issue stays open five minutes after the merge
  (a pull request merged without "Closes #N"). One whose own issue left the
  list leaves as well.
- A chain leaves link by link: removing or failing one link sends the next one
  away, which sends the one after it, each in the next pass of the same
  reconciler run, each naming the blocker it waited for.
- Known limit: a cycle of blockers made on GitHub while pairs wait can wait
  forever. If #A waits for #B, #B waits for #C, and #B then gets "Blocked by
  #A", #A and #B wait for each other once #C closes, since each counts as
  worked on by the other. Remove one of them. A cycle cannot be queued from the
  app: its first issue always has a blocker no pair works on yet.
- Pure functions decide, extending the queue's: `decide` also queues a waiting
  pair or refuses it, `whenUnblockedRefusal` says why one cannot wait,
  `workedOn` which issues a pair works on, `waitingFate` whether a waiting pair
  keeps waiting, moves on or leaves, and `queueOrder` leaves waiting pairs out
  of the line.

**How step 7 runs.** A pure `decideCleanup` returns the steps still to do: stop
the sessions that are still running (stopped, not removed, so their
conversations are kept), release the slot if it is still held, write `cleaned`
if it is not written, and mark the pair `done`. A clean-up cut off halfway
simply runs again. It starts from the reconciler run after the merge, and waits
while the session list has not loaded. If a step fails, for example a main
checkout that cannot be switched, the pair shows why and notifies you, and the
step is tried again on the next run. Done pairs are listed under a collapsed
"Done" in the Agents pane, with their stopped sessions.

**Built for teams.** The steps above describe a pair, but the reconciler works
on the team's assignment and on role facts, never on a role's name.

- **Which roles run on an issue (#198).** When an issue starts, the pure
  `teamRoles` works out its team from two things: the facts of the loaded
  roles and the project's role switches
  ([`project-settings.md`](wiki/project-settings.md)). In
  the team: every role that has a step this team runs and is on in the
  project, the role at build first, then the roles at review, then the
  roles at after, with the role at lead before them all (#211). This team
  runs four steps, lead, build, review and after (#217, #211). A role with no
  step, or at `before`, is left out. The role at `before` runs alone on the
  issue, from Clarify (#206, "A team that clarifies its issue" below), or
  joins a running team when a request or the round limit brings it in
  (#208, #207).
  The default assignment puts each on the model and effort of
  [section 9](#9-sessions), which gives the worker and the reviewer, the
  worker alone with the reviewer switched off, and the librarian after
  them when it is switched on.
- **A team keeps the roles it started with.** A pair's record holds role
  names, and the facts are read from the role files on every run, so a pair
  keeps running across an update of the role files. Switching a role off
  changes the issues started afterwards; a queued issue gets its team when it
  starts. So whether a team has the after step is settled at Start (#217).
- **Each fact answers one question** ([section 13](#13-roles)). `step`: when
  the role runs, and so who is handed what. The role at `lead` is started at
  Start, and the role at `build` once it has settled the before step (#211);
  with no role at `lead` on, the role at `build` is started at Start. The
  roles at `review` are started when the pull request is reported
  and GitHub confirms it, are handed each push, and their verdicts must be in
  before a fix is handed off. The roles at `after` are started once the pull
  request is approved and signed off, and the merge waits for their report
  (#217). A verdict is handed to the agent that pushed the
  head it reviewed (#216); failed checks are handed to the agent that
  reported the pull request, and a conflict to whoever wrote the files that
  conflict (#218). `approval-counts`: whose
  verdict the Approved gate reads ([`approval.md`](wiki/approval.md)),
  and whose approval the after step waits for.
  `edits-files`: what the role may change. For the built-in roles, the agents
  at review and those whose approval counts are the same: the reviewer.
- **A team led by a taskmaster (#211, decision 27).** In a project with a
  role at `lead` on, Start runs its checks, the queue and "Teams at once" as
  before, and prepares the checkout and branch, so the checkout is held
  while the issue is planned. It starts only the taskmaster
  ([section 9](#9-sessions)). The other agents are in the team's record from
  Start, with no session. With the taskmaster off, Start is as before.
  - **The before decision.** The taskmaster makes one request ("Requests"
    below): skip the before step, or start it. The agents at `build` wait
    until the before step is settled. A skip settles it. A start brings the
    planner into the team as a request starts any step, with Clarify's first
    prompt, and it asks you in its terminal as for Clarify; its `planned`
    settles it. In a project with no role on at `before`, the start is
    refused, and the taskmaster asks you with `needs-you`; a skip still
    works. The pure `nextBeforeStep` in `src/main/pairs/lead.ts` reads where
    it stands from the log: `deciding` until the app has carried out the
    taskmaster's request, `planning` while the planner it started plans, and
    `settled` after. A refused request changes nothing. `decideTeam` and
    `describePair` both walk the log with it, so the strip and the start of
    the worker always agree.
  - **The build step.** Once the before step is settled, `decideTeam` gives
    `build`: the agents at build with no session, and whether the branch had
    work at Start, which the `started` event records as `continued` (#64).
    The executor starts each with its brief and the worker's first prompt,
    "continue" when the branch had work, and writes `build-step-started`. A
    start that fails says "Could not start the build step: `<why>`. Trying
    again in a minute." and is tried again after a minute. From there the
    path runs as without a taskmaster.
  - **Woken when an agent fails (#212).** When another agent of its team
    reports `failed`, the taskmaster is handed one fixed line, worded from
    that agent's role and holding nothing of its reason: "The worker failed.
    Run the status command and decide what to do." (`failedLine` in
    `src/main/roles/builtin.ts`). It is a hand-off in `decideTeam`: typed
    once per `failed` report, only when the taskmaster is idle, and recorded
    with `handoff-delivered`; while its session is stopped the team shows "A
    hand-off is waiting". The taskmaster's own failure wakes nobody, and a
    rejected report wakes nobody. You are still notified of the failure as
    before. A failed worker during a planning round still makes the phase
    `failed`, which ranks above `planning`, and needs you.
  - **Back to planning, later on (#212).** The taskmaster may ask to start
    the before step again at any time before the merge, with the same
    request. The app checks and carries it out as any request ("Requests"
    below): it starts the planner, or brings it back. Its answer begins a
    planning round that the team shows as one at the round limit ("A
    planning round the taskmaster began" below). With no
    role on at `before` the request is refused, and the taskmaster asks you
    with `needs-you`.
  - **When it stays silent (#212).** The decision at the start is the one
    place a led team waits for its taskmaster until you act (decision 25).
    At the after step it waits only until the taskmaster has sat idle five
    minutes after its line ("The after step" below, #219). When the
    taskmaster's session is idle, it was started at least five minutes ago
    (`SILENT_AFTER_MS`), and the before step is still `deciding`, the team
    needs you with the attention `lead-silent`: "The taskmaster has not
    decided whether #12 is planned first. Ask it in its terminal, or stop
    the team." The pure `decideSilentLead` in `src/main/pairs/lead.ts`
    decides; the executor sets it only when nothing else about the team
    needs you. It goes away when the app carries out a request of the
    taskmaster's about the before step, when its latest report is
    `needs-you` or `failed` (which need you already), or when the team is
    stopped. A refused request does not end it: the taskmaster still has to
    decide. A taskmaster at work, on a permission prompt, stopped or gone is
    not silent. Nothing is typed into it: you decide what to say. The five
    minutes are the service's `stuckAfterMs`, shortened with the stuck wait
    ("Stuck" below). Whether it is silent is the pure `silentSince` in
    `src/main/pairs/lead.ts`, which a question's wait shares (#213, below).
  - **The team's questions (#213, decision 30).** A question another agent
    of the team asks with `needs-you` goes to the taskmaster, not to you. It
    comes to you, as in a team with no taskmaster, when the taskmaster asks
    it itself, and when the agent that asks is at the before step: the
    planner talks to you, that is its job. Who gets it is read from the
    `step` fact, never from a role's name.
    - **The line.** Once the taskmaster is idle, it is typed one fixed line
      per question, worded from the asking agent's role and holding nothing
      of the question: "The worker has a question. Run the status command
      and decide." (`questionLine` in `src/main/roles/builtin.ts`). It is a
      hand-off of `decideTeam`, keyed by the `needs-you` report and recorded
      with `handoff-delivered`, which the timeline shows as "Question
      delivered to taskmaster-1". You are not notified and the team does not
      need you: the asker's badge says "asked the taskmaster"
      ([section 16](#16-the-window)).
    - **Its four moves,** each read from the log. It answers with the
      `answer` request ("Answers" below): the question shows "answered",
      with the answer's text, and the asker gets the answer's line. It asks
      a librarian with the `ask-librarian` request (#220, "A question for a
      librarian" below): every question with it shows "with a librarian"
      while one works on it, and is with it again, with what the librarian
      found, once the librarian has answered it or failed. It sends
      the issue back to planning ("Back to planning, later on" above): every
      question with it, or passed on, shows "sent to planning", the asker's
      badge says "waiting for planner", and when the planner is done the
      asker is typed "The planner updated issue `<key>`. Read it again, and
      continue.", once, whatever its step ("A planning round the taskmaster
      began" below). Or it reports `needs-you` itself while teammates'
      questions are with it: that passes all of them on to you, with its
      report's text as its note
      ([section 12](#12-event-log-and-the-report-command)). With none with
      it, its `needs-you` is its own question, and comes to you.
    - **It comes to you all the same** when the taskmaster cannot act, at
      once: its session is stopped, never started, or gone past the grace
      ([`agent-session-state.md`](wiki/agent-session-state.md)), or its
      latest report is `failed`. And when the taskmaster sits idle five
      minutes after its line was typed with none of the four moves
      (`SILENT_AFTER_MS`, through `silentSince`), with "The taskmaster did
      not answer." as its note. A taskmaster at work or on a permission
      prompt is not silent. While a librarian works on the question that
      wait is paused, and it starts again when the line about the
      librarian's answer or failure is typed to the taskmaster (#220). A
      librarian that sits idle five minutes after its start, with no answer
      and no `failed`, lets the question come to you, with "The librarian
      did not answer." ([`question-wait.md`](wiki/question-wait.md)).
    - **Closed** when the agent that asked reports again. Until then it is
      open wherever it stands, and an open question holds auto-merge back,
      also one with the taskmaster, which does not need you. A taskmaster's
      `needs-you` that passed questions on is closed with them; meanwhile
      its badge says "passed to you".
    - The pure `teamQuestions` in `src/main/pairs/questions.ts` works out
      where each question stands from the log, the sessions of the
      taskmaster and of a librarian it asked, and the time: with the
      taskmaster, with a librarian, answered, sent to planning, passed to
      you, with you, or closed. `describePair` and `decideTeam` both call
      it, and the badges, the phase, the strip, the line, what needs you,
      auto-merge and the status file read them, so they never disagree
      ([`questions.md`](wiki/questions.md)).
  - **The after step (#219, decision 25).** In a team with a role at
    `after` on, the taskmaster decides whether it runs: it leads, and
    decides which steps run. When the after step is due ("When it starts"
    in "The after step" below: approved, signed off, nothing to fix first,
    nobody at work), the app starts no librarian.
    - **The line.** It types the taskmaster one fixed line, worded from the
      role at after and holding nothing of the sign-offs: "PR #12 is
      approved and signed off. Run the status command and decide whether
      the librarian runs." ("is signed off" when no agent's approval
      counts; `afterStepLine` in `src/main/roles/builtin.ts`). It is a
      hand-off of `decideTeam`, keyed `app after-step <pr>`: typed once per
      pull request, only into an idle taskmaster, and recorded with
      `handoff-delivered`, which the timeline shows as "After step put to
      taskmaster-1". You are not notified.
    - **Its two answers.** The taskmaster reads the sign-offs and makes one
      request ("Requests" below). A start brings the librarian in through
      the request, with the after step's first prompt, and the rest of "The
      after step" follows. A skip lets the merge go on: the hold lets go,
      and the gates decide as always. The skip is read from the log each
      time, a `request-done` with step `after` and outcome `skipped`
      (`afterStepSkipped`), not kept in the team's record.
    - **Until it answers** the merge waits, for Merge and for auto-merge,
      and the strip says "Waiting for the taskmaster."
      ([`merge-gates.md`](wiki/merge-gates.md)). That hold stands from
      Start until an agent at after is started.
    - **The librarian runs all the same** when the taskmaster does not
      decide: at once when its session is stopped, never started or gone
      past the grace, or its latest report is `failed`, before or after the
      line (the line is then not handed off, so no "A hand-off is waiting"
      shows); and when it sits idle five minutes after the line with no
      accepted request (`SILENT_AFTER_MS`, through `silentSince`). A
      refused request does not end the wait. A taskmaster at work or on a
      permission prompt is not silent, so it can hold the step past the
      five minutes, as at the start and for a question. The app then
      starts the librarian itself, and its `after-step-started` names the
      taskmaster's role as `undecided`, so the timeline says "The
      taskmaster did not decide. The librarian runs."
    - The pure `afterStepCall` in `src/main/pairs/after.ts` says what a
      led team does with its due after step: `ask` (type the line),
      `waiting`, `skipped`, or `undecided` (start it). `decideTeam` acts on
      it, and `mergeHold` reads the same skip, so the two never disagree.
      Both find the taskmaster and the librarian by their steps, never by a
      name.
  - **It is woken for nothing else** (decision 25). It is handed no other
    hand-off but the line about the answer of a librarian it asked (#220):
    the app delivers each one. It works in the base folder and changes no
    files, so it takes no turns in the team's checkout: a taskmaster at work
    holds back no fix, no after step and no docs redo.
  - **When it fails or stops,** it needs you as any agent of a team, with
    Restart ([section 9](#9-sessions) has its first prompt then). Until the
    before step is settled, a failed or gone taskmaster holds the team. After
    that the team never waits for it: its badge still shows it, and
    hand-offs, gates and the merge go on, and the after step runs without
    its decision (#219). Stop, and the clean-up after a
    merge, stop it with the rest of the team.

**A team with no reviewer (#198).** In a project with the reviewer switched
off, an issue's team is the worker alone, from Start to merge.

- Start starts the worker. Under the issue in the agents pane there is one
  agent.
- When it reports its pull request, nobody is started. The merge follows
  [`approval.md`](wiki/approval.md): with the Approved gate on, your
  click on Merge is the approval and there is no auto-merge; with it off,
  auto-merge merges once the other gates are open.
- "Checks failed" and "conflicts" are handed to the worker as before, as soon
  as it is idle, with no verdict to wait for first. There are no rounds, so
  there is no round limit.
- Its brief says "Nobody reviews this pull request." The lines about a
  verdict stay in it; they never arrive ([section 13](#13-roles)).
- Its badges and strip never say "in review", "approved" or "waiting for
  reviewer", and show no round ([section 16](#16-the-window)).

**The after step (#217).** In a team with a role at `after`, the librarian,
the merge does not end at the approval: the librarian files what the issue
taught in the same pull request first, so the wiki and the code never
disagree on the default branch (decision 37). In any other team nothing
changes.

- **When it starts.** As one more agent of the team, once all of this holds:
  the pull request is open, as the gates last read it; every agent whose
  approval counts has approved the head last pushed; the agent that reported
  the pull request has reported `signed-off`; no check on the head has failed
  and it has no conflict, so nothing waits to be fixed first; no agent of the
  team is at work; and the round limit is not reached. Checks still running
  do not hold it back. It is started once per pull request: only while it
  has no session. In a team where no agent's approval counts, such as the
  worker and the librarian with the reviewer off, the sign-off is enough.
  In a team led by a taskmaster, this is when the taskmaster is asked
  instead, and the app starts the librarian itself only when the taskmaster
  does not decide (#219, "Built for teams" above).
- **Its session** starts in the project's base folder like the team's
  others, on the model and effort the project gives the role, with the
  librarian's brief ([section 13](#13-roles)) and the kickoff "File what issue
  <key> taught. Pull request #<n> is approved and signed off. Your brief has
  the steps." ("is signed off" when no agent's approval counts). The start is
  written to the log as `after-step-started`, with the agent and the pull
  request, and the agents pane lists it as the team's last agent, by the
  path order of [section 16](#16-the-window). When the taskmaster's request
  starts it (#219), the same first prompt comes through the request
  (`stepKickoff`), and the log has the app's `request-done` instead of
  `after-step-started`.
- **Its push** is reported with `pr-updated`, as the worker's is, and handed
  to the agents at review with "The librarian pushed new commits to PR #<n>.
  Review the new head." It is not a round: it counts nothing toward
  `maxRounds`, as a fix for failed checks does not. A verdict on its head goes
  to the librarian (#216); one that requests changes counts as a round like
  any other, so the librarian and the reviewer cannot go round forever. With
  the reviewer off, nobody is handed its push. When it finds nothing to
  change, it reports `nothing-to-file` and the head does not move.
- **The merge waits** from Start until it has reported its push or
  `nothing-to-file` ([`merge-gates.md`](wiki/merge-gates.md)). Then the gates
  decide as
  always: the Approved gate needs the approval on the final head. In a team
  led by a taskmaster it waits for the taskmaster until the librarian is
  started, and the taskmaster's skip ends the wait (#219).
- **The rest of the team's life.** Failed checks stay with the agent that
  reported the pull request, the worker, also on a head the librarian
  pushed. A conflict goes to whoever wrote the files that conflict
  ("Conflicts" below, #218). No fix is handed to the worker while the librarian is at
  work: the team shares one checkout, in turns. A librarian that reports
  `needs-you` or `failed`, or whose session stopped or is gone, needs you
  like any other agent, with Restart; the merge waits meanwhile. After the
  merge its session is stopped with the others.
- **Out of it:** the step running again after a later push by the worker,
  other than the redo after a conflict in code and in docs (#218). To merge
  without it, switch the role off before Start, let the taskmaster of a led
  team skip it (#219), or merge on GitHub.
- Pure functions decide: `decideTeam` says when to start it (its `after`),
  `afterStepCall` what a led team does instead (#219), and `mergeHold`
  whether the merge still waits for it.

**A team that clarifies its issue (#206).** **Clarify** on an issue's row or
view ([`issue-list.md`](wiki/issue-list.md) and section 16) starts a team of
one: the role at the before step
that the project has on, the planner ([section 13](#13-roles)), found by its
step and never by its name, by the pure `clarifyRole`. The main process
decides; two clicks at once start one team.

- **Refused**, with the reason shown where a refused Start shows it, when the
  issue is not in the list, a team runs on it ("A team is already working on
  #12."), or it is queued ("#12 is queued. Remove it from the queue first.").
  The pure `decide` takes the request with the starts, in the order they came.
- **It starts at once.** It is never queued and takes no place under "Teams at
  once": a running planner does not count against the cap. It starts on a
  blocked issue with no "Start anyway", and on one with an open pull request.
- **Its record** ([`team-records.md`](wiki/team-records.md)): its assignment is
  the one
  role on the project's model and effort for it, with checkout `none`. No
  slot and no branch: it reads the repo's own folder and changes no files.
  Its one agent is `planner-1`, with a fresh token, and auto-merge is off. Its
  event log starts with `started`, and its brief, the role's brief for an
  issue (#205), is in `briefs/`.
- **Its session** is `hecaton-<project>-<number>-planner`
  ([section 9](#9-sessions)), in the project's base folder, with the first
  prompt "Clarify issue `<key>` with the human. Your brief has the steps."
- **It is not a pair working on its issue** (#117): no pair can wait for it,
  and a pair waiting for that issue leaves as it would with no team there.
  While it runs, Start on the issue is refused as for any team.
- **No pull request, no hand-offs.** No reviewer is started, no gates are
  read, and it never merges. The app types nothing into it: you answer its
  questions in its terminal. A `needs-you` report needs you as for any team
  ([section 17](#17-notifications)).
- **Done.** When its planner reports `planned`, the pure `decideClarify` says
  what is left: stop its session (stopped, not removed, so the conversation
  is kept) once the session list has loaded, then mark the team `done`. The
  issue list is fetched again at once, so the issue view shows what the
  planner wrote, and the issue is back under Ready or Blocked with Start and
  Clarify. It merged nothing, so the row is never flagged as still open after
  a merge. Clarify again starts a new team; Start begins the path as usual.
- `failed`, or its session gone, shows and needs you, as for a pair agent.
  **Restart** on a stopped planner resumes it, and one whose session was
  removed is started again with its brief and "You were started again.
  Re-read issue `<key>` and its comments, and go on clarifying it with the
  human. Your brief has the steps." **Stop** stops the team.

**How steps 2 to 4 run.** A pure `decideTeam` reads the team's log, session
states and the pull request's head as the merge gates last read it, and the
executor does what it says. It runs for every project's running pairs: when a
report arrives, when the session list changes, and every 10 seconds. The gates
(step 5) are gathered first in each run, so a fix hand-off reads the pull
request as GitHub shows it after the team's latest report.

- Only accepted reports count. Rounds are the valid `request-changes`
  verdicts of the whole team since the start or the latest `planned`. The
  verdict that reaches `maxRounds` is not handed off. One pure `nextRounds`
  counts them for `decideTeam` and `describePair` alike.
- Each delivery writes `handoff-delivered` with the report it passes on
  (`<agent> <type> <time>`), or for a fix `app checks-failed <pr> <sha>`,
  `app conflict <pr> <sha>` or `app docs-redo <pr> <sha>` (#218), and the
  agent it went to. A hand-off with that record is never delivered again. A
  conflict is handed off once per head commit, whoever it went to.
- A pull request hand-off goes only to agents started before the push; one
  started after it reviews the new head anyway. Each session gets at most one
  hand-off per run, oldest first.
- A verdict hand-off goes to the agent that pushed the head it reviewed
  (#216). An agent pushes a head when it reports `pr-opened` or `pr-updated`
  with that head's commit. The verdict's commit may be its first 7 or more
  characters. If two agents reported it, the later report decides; if no push
  report names it, the agent that pushed last before the verdict gets it.
  This is worked out from the log alone, so a pair, where only the worker
  pushes, runs as before, also across a restart, and a hand-off delivered
  before keeps its record.
- Failed checks stay with the agent that reported the pull request, whoever
  pushed the head: the app cannot tell a failure in the docs from one in the
  code, and the worker can fix both. A conflict goes to whoever wrote the
  files that conflict ("Conflicts" below, #218).
- GitHub is asked about the pull request at most every 15 seconds per pair. A
  reviewer start that fails is tried again after a minute.
- **The order of a run** (`advance` in `src/main/pairs/service.ts`): the
  requests ("Requests" below), the pull request look-up, the gates, the
  trial merge (#218), the step starts (build, review, after), the team's
  status file (#210), a planning round at the round limit, the hand-offs,
  the silent taskmaster (#212), stuck, and auto-merge. `decideTeam` is
  worked out again after each read that adds to what it knows, and after
  the requests only when a start changed the team's record: a skip, a
  bring-back or an answer does not run it again in that run.
- **A run does not see its own lines.** The event follower
  (`PairEventFollower` in `src/main/pairs/events.ts`) reads each team's log
  asynchronously and starts a run when it has read new lines. A line the app
  appends during a run, such as a `request-done`, is not in that run's
  `TeamState`; the next run sees it. So reading the team's state again in
  the same run does not help. A skip of the after step reaches the gates at
  once because the merge hold is one of their inputs (#219,
  [`merge-gates.md`](wiki/merge-gates.md)).

**Requests (#208).** The agent that leads the issue, the role at step
`lead` (the taskmaster, #211), asks the app to start or skip a step with the
request command ([section 12](#12-event-log-and-the-report-command)). The
reconciler answers requests first in a team's run, before GitHub is asked
anything, so the command's wait is short. A pure `decideRequests` reads the
team's log, its agents and their sessions, the steps the project has a role
on at, and how far the path has come, and says for each request not yet
answered, oldest first: refuse it with a reason, start the step's agent, bring
back the one it has, record a skip, save an answer (#209, "Answers"
below), or ask a librarian (#220, "A question for a librarian" below). The
first rule that fails refuses:

| The request is refused when | Reason |
| --- | --- |
| Its token or role is not the agent's | The token or role of the request does not match. |
| The team is not running | The team is not running. |
| The asker's role is not at `lead`, and it is not a question librarian (#220, below) | Only the role that leads the issue can make a request. |
| It skips a step other than `before` or `after` | The build step cannot be skipped. |
| It starts or skips `after`, and the project has no role on at `after` (#219) | This project has no role on at the after step. |
| It starts or skips `after` before the pull request is approved and signed off (#219) | There is nothing to decide yet. The pull request is not approved and signed off. |
| It starts or skips `after` once an agent at `after` has a session, or was started earlier in the same run (#219) | The Librarian was already started on this pull request. |
| It starts a step the project has no role on at | This project has no role on at the before step. |
| It starts review before a pull request is reported | The turn of the review step has not come. |
| The step's agent is busy, on a permission prompt, or just started | The Planner is already at work on this issue. |

Reasons name a role by its title, as the decisions read only its step. What
it accepts, the executor carries out on the project's model, effort and
checkout for the role, never the request's:

- **Start** a step whose agent was never started, or that has none: the role
  the project has on at the step joins the team as one more agent (for
  `before`, the planner, as `planner-1`), with its brief and the step's first
  prompt, the one the path gives it (`stepKickoff`). The planner's is
  Clarify's. A start that fails is refused: "Could not start the before step:
  <why>."
- **Bring back** an agent that is idle, stopped or gone: a stopped session is
  resumed, and the "sent back to you" line is a hand-off (step 3,
  [section 9](#9-sessions)). Never the agent at `after`: once it has a
  session, a request about the after step is refused (#219), so a start no
  longer brings a librarian back, as it did under #208.
- **Skip** the before step: recorded. In a team led by a taskmaster it
  settles the before step, and the worker starts ("Built for teams" above,
  #211). A skip needs no role on at the step: a step with none is left out
  anyway, so a led team in a project with the planner off still reaches its
  worker.
- **Skip** the after step (#219): recorded, and the merge goes on without
  it: the hold lets go, and the gates decide as always ("Built for teams"
  above). Unlike the before step, it needs a role on at the step, as the
  table says. The build and the review step can never be skipped.

Each answer is written to the log, `request-done` or `request-refused`, named
by the request (`<agent> request <time>`), and the request command prints it.
So a request is answered once, also when the app restarts in between, and an
answer written means the step was started: two starts of one step in one run
are one start and one refusal. A team that clarifies its issue has no agent
that leads it, so each request to it is refused, and a merged one's too, until
it is cleaned up. When the session list cannot be read, a start waits for it
rather than guess whether the agent is at work. A request changes no agent's
badge, but one from the taskmaster closes a question or a failure it
reported before (#211): it reports nothing else, so its request is what it
did next. The timeline shows each request and the answer.

**Answers (#209, decision 31).** The agent that leads the issue answers
another agent's question with an `answer` request
([section 12](#12-event-log-and-the-report-command)). After the first three
rules of the table above, two more decide it, in `decideRequests` too:

| The answer is refused when | Reason |
| --- | --- |
| It names no other agent of the team | reviewer-2 is not an agent of this team. (To itself: An agent cannot answer its own question.) |
| That agent has no open question: its latest report is not `needs-you`, or came after the answer was sent | worker-1 has no open question. |

An empty answer, and one of more than 8,000 characters, the command refuses
itself and never writes; a line written by hand that breaks the same rules is
refused with the same reason. An answer needs no session list, so it is
decided at once. What it accepts, the app does:

1. It saves the answer as a message file in the team's `messages/` folder
   ([`data-on-disk.md`](wiki/data-on-disk.md)) and writes `request-done` with
   the
   `outcome` `answered`, the `agent` it is for, the role of the agent that
   sent it as `fromRole`, and the file's name as `message`. The number comes
   from the log, so a run that stopped between the two saves the same file
   again, not a second one. Saving that fails is refused: "Could not save the
   answer: <why>."
2. Once the agent that asked is idle, it types the answer line into it
   ([section 9](#9-sessions)), a hand-off of `decideTeam` named by the
   request. So it shares "one line per session per run", `handoff-delivered`
   and the `session-stopped` alert: never into a session that is busy or on a
   permission prompt, once, and recorded. For a stopped session the team
   shows "A hand-off is waiting".
3. The agent reads the file, goes on and reports what it is doing, as its
   brief says ([section 13](#13-roles)). That report closes its question.
   Once the answer's line is delivered, its badge is idle, no longer "asked
   the taskmaster" or "needs you", until it reports again; its question
   stays open until then, so auto-merge waits (#213).

Nothing from the answer is typed. Its text is in the log and in the file, and
the team's timeline shows the request as "Taskmaster answered worker-1", the
answer to it as "Done: saved 001-taskmaster-1-to-worker-1.md for worker-1.",
and its delivery as "Answer delivered to worker-1".

**A question for a librarian (#220, decision 30).** The agent that leads the
issue may have a question of its team looked up: one the wiki does not
answer and that can be found in the code, its history or old issues and pull
requests. It makes the `ask-librarian` request, with the question on standard
input ([section 12](#12-event-log-and-the-report-command)). After the first
three rules of the requests' table, three more decide it, in
`decideRequests` too:

| The question is refused when | Reason |
| --- | --- |
| It holds no text, or its text breaks the rules of an answer's: empty, more than 8,000 characters, or not plain text | A question for a librarian holds its text. Or what is wrong, as for an answer: "The question is empty. ..." |
| The project has no role on that is read-only from the agent bar (`read-only-from-bar`, #214), read from the role's facts, never its name (`questionRole`) | This project has no librarian on. |
| An agent of that role is at work in the team, the librarian at the after step included, or one was asked for earlier in the same run | A Librarian is already at work on this issue. |

What it accepts, the app does:

1. It saves the question as a message file from the taskmaster to the new
   librarian, such as `001-taskmaster-1-to-librarian-q1.md`, with no
   `Question:` line ([`data-on-disk.md`](wiki/data-on-disk.md)), and writes
   `request-done` with the `outcome` `asked-librarian`, the librarian as
   `agent`, `fromRole` and the file's name as `message`.
2. It adds a **question librarian** to the team, as `<role>-q<n>`, numbered
   past every `-q` agent of the team, so not the `librarian-1` of the after
   step, which works in the checkout and may write. It has its own token, and
   the question's file on its record. It is started read-only in the
   project's base folder, on the model and effort the project gives the
   role, with its question brief ([section 13](#13-roles)) and the first
   prompt that names the file ([section 9](#9-sessions)). The question's own
   text is never typed and never on a command line. A start that fails is
   refused: "Could not ask a librarian: `<why>`."
3. The librarian looks the answer up and sends it with the one request it
   may make: an `answer` to the taskmaster. That is the one exception to the
   rule that only the lead makes requests, decided in the same pure
   function, right after the token and running checks. What allows it is the
   accepted `ask-librarian` request that started the librarian, not a
   `needs-you` report, so the taskmaster needs no open question:

   | The librarian's request is refused when | Reason |
   | --- | --- |
   | It is not an answer | An agent started for a question can only answer it. |
   | It is for any agent but the one that asked it | An agent started for a question can only answer taskmaster-1, which asked it. |
   | It has answered already | An agent started for a question answers it once. |

4. The app saves the answer as a message file, with the taskmaster's
   question on its `Question:` line, and types the answer's line to the
   taskmaster once it is idle (step 3 above): "The librarian answered your
   question. Read `<file>` in your messages folder and continue."
5. It then stops the librarian's session with `runner.stop`, which keeps its
   conversation, once the session has finished its turn, and writes
   `agent-stopped` with the agent and the line that made it done. It stops
   it once: a librarian you restart afterwards keeps running. The librarian
   stays listed with the team, stopped, so you can read what it did.
6. The taskmaster passes the answer on to the agent that asked, with its own
   `answer` request, or uses it for its own decision.

A librarian that cannot answer reports `failed` with a one-line reason. The
taskmaster is woken with the line for a failed agent ("Woken when an agent
fails" above), and the app stops the librarian as after an answer. Where the
questions stand meanwhile, and when one comes to you all the same, is under
"The team's questions" above.

A question librarian is an agent of the team at no step of the path. It
works in the base folder and changes no files, so, like the taskmaster, it
takes no turns in the team's checkout. It is handed no push, verdict or fix,
is asked for no sign-off, and is left out of the check that a team is stuck.
A stopped agent counts for no phase and no hold, so once stopped it holds
the team for nothing ([`agent-session-state.md`](wiki/agent-session-state.md)).
Restart starts a removed one again on its question brief. The pure
`questionLibrarians` in `src/main/pairs/librarian.ts` reads each question
librarian from the log, by the accepted request that started it, and
`decideLibrarianStops` says which to stop
([`asking-a-librarian.md`](wiki/asking-a-librarian.md)).

**Fixes the app asks for (#88).** A pull request that is approved can still
fail its checks or conflict with the default branch, and an approved worker
stops, as its role says. So the app brings it back:

- A fix hand-off is due once every agent at review has given its verdict on
  the head last reported with `pr-opened` or `pr-updated`, and no agent of the
  team is at work: not one at review, not one at the after step (#217), and
  not the worker either, since a conflict may go to the librarian (#218). A
  stopped session is not at work. The team shares one checkout, in turns
  (decision 12), so no agent is ever sent to change files while another
  reviews them or writes. Failed checks found during a review wait for its
  verdict. In a team with nobody at review (#198), a fix is due as soon as
  nobody works.
- A verdict and a fix on the same head are both delivered, the verdict first.
  A conflict comes before failed checks on the same head, since updating the
  branch may fix them: failed checks are not handed off while a conflict on
  the same head is still to be, so two agents are never sent to the checkout
  at once.
- A fix is not a review round. The worker pushes and reports `pr-updated`, the
  reviewer is handed the new head as usual, and an approval of the old head no
  longer counts.
- After three hand-offs for failed checks on one pull request, a fourth is not
  delivered: the pair shows `checks limit` and needs you. Conflicts have no
  limit. Nothing is handed off after the round limit, nor during a planning
  round.
- The default branch failing is never handed to the pair: no one in it can fix
  it. See "Stuck" below.
- With the project's Checks gate off (#197), a failed check does not stop the
  merge, so the worker is never told to fix one and there is no checks limit.
  The checks are not read at all. A conflict is handed off as before.

**Conflicts (#218, decision 39).** Each role resolves what it wrote. A pull
request has changes to the docs only once an agent at the after step, the
librarian, has pushed to it, so before that every conflict is the worker's,
with the usual line, and the app works nothing out.

- **The trial merge.** Once the librarian has pushed, a conflict on a head
  waits, when its hand-off is due (nobody of the team at work, the worker
  included), for a trial merge of that head with the
  default branch, in the repo's own folder
  ([`checkout-slots.md`](wiki/checkout-slots.md)). `decideTeam` asks for it
  (`lookUpConflict`), the executor runs it, keeps what it found in memory by
  head commit, and decides again: one trial merge per head commit, and one
  more after a restart only if the hand-off is still due.
- **Docs and code.** A doc is a file in the project's wiki folder
  (`wikiFolder`, [`project-settings.md`](wiki/project-settings.md), `docs/wiki`
  by default), in
  `docs/`, or a Markdown file in the repo's top folder, such as `README.md`.
  Everything else is code, also Markdown in other folders, such as
  `resources/roles/worker.md`. The pure `isDoc` decides a file and
  `conflictSide` the conflict.
- **Who gets which line.** The lines name no file.

  | Conflicting files | To | Line |
  | --- | --- | --- |
  | Docs only | the librarian that pushed last | `PR #<n> conflicts with <default branch> in the docs. Update the branch and push.` |
  | Code only | the worker | `PR #<n> conflicts with <default branch>. Update your branch and push.` |
  | Both | the worker | `PR #<n> conflicts with <default branch> in code and in docs. Update your branch, take <default branch>'s side of the docs, and push.` |
  | Both, afterwards | the librarian | `PR #<n> was updated from <default branch>, and your changes to the docs were dropped where they conflicted. Redo them on the new head and push.` |

- **The redo.** After the "both" line, once every agent whose approval counts
  has approved the worker's push (in a team where no approval counts: once
  the worker has reported its push), the librarian gets the redo line, once.
  It waits, like any fix, until nothing is to be fixed on the head, nobody
  of the team is at work and every other hand-off is delivered. The
  librarian redoes its changes and pushes, or reports `nothing-to-file` when
  nothing of its was lost. Its push is reviewed as any push of its.
- **The merge is held** from the "both" line until an agent at the after
  step reports again, `pr-updated` or `nothing-to-file`
  ([`merge-gates.md`](wiki/merge-gates.md)).
- **When the files cannot be worked out**: git older than 2.38, the head
  commit not in the repo after the fetch, the command failing, or no
  conflict found where GitHub shows one. Then the worker gets the usual
  line, and the app's log says why, as does the event's `why`.
- **After a restart.** The hand-off's event records which line it was,
  `conflict`: `docs`, `code` or `both`. A "both" still owes the redo, and
  holds the merge, until the librarian reports again, read from the log
  alone in its order (`owedRedo`).
- Like any fix, a conflict hand-off is not a review round and has no limit,
  and nothing is handed off after the round limit, nor during a planning
  round (#207).

**A planning round at the round limit (#207, decision 33).** A worker and a
reviewer that disagree `maxRounds` times mean the issue was not clear. So in
a project with a role at `before` on, the planner, the verdict that reaches
the limit starts a planning round instead of needing you. The project's
setting at that moment decides: switching the planner on while a pair stands
at the round limit starts one. The taskmaster is not asked to rule.

- **It starts.** The planner joins the team, as one more agent under the
  issue: `planner-1`, with a fresh token, in the record before its session
  starts. Its session is `hecaton-<project>-<number>-planner`, in the repo's
  own folder, with its brief for an issue (#205) and the first prompt
  "Changes were requested `<N>` times on pull request #`<n>` for issue
  `<key>`. Read the issue and the pull request, find what the worker and the
  reviewer disagree about, and settle it with the human. Your brief has the
  steps." The app then writes `planning-started` with the reason
  `round-limit`, the verdict, the pull request and the count
  ([section 12](#12-event-log-and-the-report-command)). A start that fails
  says so under the team, "Could not start the planning round: `<why>`.
  Trying again in a minute.", and is tried again after a minute.
- **While it runs**, nothing is handed off: not the verdict that reached the
  limit, not a push, not a fix. The strip says "planning" and never "round
  limit", and no round-limit alert or notification is raised. The worker's
  and the reviewer's badges say "waiting for planner". The planner's
  questions make the issue need you, as any agent's; you answer in its
  terminal. If its session fails, stops or is removed, the pair needs you,
  "The planning round waits for the planner, but its session is stopped.
  Restart it to go on.", and Restart brings it back as for any agent.
- **When it reports `planned`**, the round is over and the count starts
  again at zero, so the strip says "round 1 of 3" again. The agent that
  reported the pull request is typed, once, when it is idle: "The planner
  updated issue `<key>`. Read it again, then the latest review on PR
  #`<n>`, and continue." It is a hand-off, recorded with
  `handoff-delivered`, so it is never typed again after a restart of the
  app. One function, `plannedLine(issueKey, fromRole, reviewOn)`, builds it,
  and with `reviewOn` null the variant without the review, typed after a
  round the taskmaster began (below). From then on hand-offs run as before,
  a fix for failed checks included.
- **Its session stays,** idle, until the team is cleaned up. When `maxRounds`
  more changes are requested, the same planner is brought back with the line
  "Changes were requested `<N>` more times on PR #`<n>`. Read the issue and
  the pull request again, and settle it with the human." typed into it once
  it is idle, and the app writes `planning-started` again.
- A round that has begun runs to its `planned`, also if the planner is
  switched off meanwhile. With the planner off when the limit is reached,
  nothing changes: the pair stops at the round limit and needs you.
- The pure `decidePlanning` says what is due: start the planner, type its
  line, wait, or say its session stopped or is gone. `decideTeam` gives it as
  `plan`, and the executor does it once per reason, guarded like a hand-off.

**A planning round the taskmaster began (#212).** In a led team, the
taskmaster's request to start the before step after its first decision
("Back to planning, later on" above) brings the planner in, with Clarify's
first prompt as any step a request starts. The app's answer, `request-done`
with the step `before` and the outcome `started` or `brought-back`
([section 12](#12-event-log-and-the-report-command)), begins the round; the
app writes no `planning-started`.

- **While it runs**, the team shows it as a round at the round limit: the
  strip says "planning", and the badges of the agents at rest, but the
  taskmaster's, say "waiting for planner". A verdict that does not reach the
  limit is still handed off.
- **When the planner reports `planned`**, every agent at build that was
  started before the round began, by the `step` fact and its `startedAt`, is
  typed once, when it is idle: "The planner updated issue `<key>`. Read it
  again, and continue." That covers a worker that failed before it opened a
  pull request. One started after the round began, as at the taskmaster's
  first decision, reads the planned issue anyway. Each agent whose question
  the taskmaster sent to planning in the round (#213) gets the same line,
  once, whatever its step, such as a reviewer; one at build is not typed it
  twice. The count of rounds goes on: it does not start over, and a push that
  follows is reviewed as usual.
- **The round limit in it.** Once the count reaches `maxRounds`, during the
  round or already when it begins, the round is one at the round limit: the
  verdict that reached it is held back, nothing more is handed off, and at
  `planned` the agent that reported the pull request gets the line with the
  review, and the count starts over. The planner is not typed the
  round-limit line: it is planning already. A round at the round limit that
  runs stays one when the taskmaster asks for planning during it.

The pure `nextRounds` in `src/main/pairs/rounds.ts` reads the rounds from
the log, given the team's `maxRounds`: `count`, the accepted
`request-changes` verdicts since the count last started over, and
`planning`, the round that runs, with its reason (`round-limit` or
`request`) and `since`, the time of the line that began it. `decideTeam`,
which hands off, and `describePair`, which shows the round, both walk the
log with it, so they always agree.

**Stuck (#88).** A running pair is stuck when its pull request is open, every
agent's session that was started is idle, nothing else about it needs you,
and the first closed merge gate the project has on has been closed for five
minutes with nobody acting on it: no report,
no hand-off, and no agent seen at work in that time. With every gate open,
the after step's hold counts as a closed gate, named "After step", so a
librarian that never reports is noticed (#217). An agent not started yet,
such as a librarian waiting for its start, is not at work. The strip says so, with the
gate's reason, the pair's heading in the agents pane says "stuck", and it needs
you ([section 17](#17-notifications)). A pure `decideStuck` decides; the
executor keeps, per pair, when each gate was first seen closed and when an
agent was last seen at work, in memory. The five minutes are
`STUCK_AFTER_MS` in `src/main/pairs/stuck.ts`. `PairService` takes
`stuckAfterMs` in their place, and uses it for a silent taskmaster (#212)
and a question's wait (#213) too; only the end-to-end tests set it, through
`HECATON_E2E_STUCK_MS`, which `src/main/index.ts` reads once and gives to
the window's agents view too (`questionWaitMs`), so the strip and the
reconciler say the same. The taskmaster's five minutes at the after step
(#219) are not shortened by it.

- A gate that something under way will settle (checks or the default branch's
  run still running, GitHub still working out conflicts, no checks registered
  yet, every open blocker being worked on by a running pair of the project)
  counts only after 30 minutes, so CI that never finishes is still noticed.
- A gate the project has off is not in the list, so a pair is never stuck on
  it (#197). Switched off and on again, its five minutes start afresh.
- When **Main healthy** holds a pair back because the default branch's latest
  run failed, it is said once for the project per failed run, with a link to
  the run on GitHub, not once per waiting pair. No hand-off goes to the pair.
- Until the session list has loaded once, no session counts as stopped or
  gone.

A running pair that needs you keeps its place and shows why, under the
terminal: the review token file is missing, the reported pull request is not
the open one from the pair's branch, the round limit or the checks limit is
reached, a hand-off waits for a stopped or gone session, the build step
(#211), the reviewer or a planning round could not be started, a planning
round waits for a stopped or gone planner, its taskmaster stays silent at
its decision (#212), or the pair is stuck.

A stopped or vanished session is shown as such with a "Restart" action. For a
stopped session it attaches, which resumes the session with its conversation.
For one that was removed, it starts a fresh session with the same name and
brief and the kickoff "You were started again. Re-read issue <key> and pull
request #<n>, and continue from what is there." A taskmaster gets its own
([section 9](#9-sessions), #211). It writes a `restarted` event.
Only sessions a pair record names are ever resumed, stopped or removed.

The session list includes stopped sessions, so one that is missing from it has
been removed or has died. A session just started can take a poll or two to be
listed, so an agent's session counts as working for 45 seconds after its start
and as vanished ("session gone") after that.

## 12. Event log and the report command

Agents record what they are doing by running the report command. The exact
command line, with the pair's log path, role and token filled in, is given to
each session in its brief.

```
hecaton-report <type> [--pr <n>] [--sha <sha>] [--verdict approve|request-changes]
               [--question "<one line>"] [--reason "<one line>"]
               --log <path> --agent <id> --role <role> --token <token>
```

It appends one JSON line and exits. It validates its arguments, stamps the time,
and fails loudly on a mistake so the agent can correct itself.

A report line holds `time`, `agent`, `role`, `type`, the type's fields and
`token`, in that order. The app's own lines hold `time`, `"by": "app"`, `type`
and any details. The command is built to `out/cli/report.cjs`, and the code
it shares with the other agent commands to chunks in `out/cli/assets/`, which
ship and run with it ([`agent-commands.md`](wiki/agent-commands.md)). A brief
runs it with `node` in development and with the app's own binary in Node mode
(`ELECTRON_RUN_AS_NODE=1`) in a packaged app. It never creates folders, and it
writes each report with one append, so reports written at the same moment stay
whole lines.

**Event types reported by agents**

| Type | Who | Meaning |
| --- | --- | --- |
| `implementing` | worker | Working on the issue. |
| `checks` | worker, librarian | Running the repo's pre-PR checks: the worker before every push, the librarian only before a push that merges the default branch (#311). Working. The app only shows it: no gate or hand-off reads it. |
| `pr-opened` (`--pr`, `--sha`) | worker | Pull request exists. Hand-off. |
| `addressing-feedback` | worker, librarian | Working on requested changes. |
| `pr-updated` (`--pr`, `--sha`) | worker, librarian | New commits pushed. Hand-off. The librarian's also ends the merge's wait for it (#217). |
| `reviewing` | reviewer | Reviewing the head commit. |
| `verdict` (`--verdict`, `--sha`) | reviewer | Verdict posted on GitHub. Hand-off. |
| `signed-off` (`--pr`) | the agent that reported the pull request | Sign-off posted on the pull request (#215). In a team with a role at after, what the after step waits for (#217). |
| `planning` | planner | Reading, or writing the issue's update (#205). Working. |
| `planned` | planner | The issue is updated (#205). |
| `filing` | a role at after, the librarian | Started on the wiki (#217). Working. |
| `nothing-to-file` | a role at after, the librarian | Found nothing to change (#217). Ends the merge's wait for it; the head does not move. |
| `waiting` | worker, reviewer, librarian | Done for now, waiting for the other role. |
| `needs-you` (`--question`) | any role | Blocked on a question. It is for you, or in a team led by a taskmaster for the taskmaster first (#213, [section 11](#11-pair-lifecycle)). The planner reports one each time it asks you something in its terminal, then `planning` once you have answered. |
| `failed` (`--reason`) | any role | Cannot continue. |

The app writes its own events to the same log: `started` (with the issue and
the team's agents, and `continued: true` when the issue's branch already had
work, #64, #211), `build-step-started` (an agent at build of a team led by a
taskmaster, once the before step is settled, #211), `reviewer-started`,
`after-step-started` (the agent at after, with the pull request, #217; when
the taskmaster of a led team did not decide, also `undecided`, the
taskmaster's role, and `role`, the started agent's, #219),
`request-done` and `request-refused` (its answers to a request, #208, below),
`handoff-delivered` (also for a fix the app asks for, #88; for a conflict
with `conflict`, `docs`, `code` or `both`, and `why` when the files could not
be worked out, #218; for an answer with its message file as `message`, #209;
for a question to the taskmaster with its `needs-you` report as `source`,
shown as "Question delivered to taskmaster-1", #213; for the line that asks
the taskmaster about the after step with `app after-step <pr>` as `source`,
shown as "After step put to taskmaster-1", #219),
`merged`,
`cleaned`, `stopped`, `restarted`, `model-changed` (with the agent's new
session, model and effort, #103), `agent-stopped` (a question librarian the
app stopped once it had answered or failed, with the `agent` and the line
that made it done as `source`, shown as "Stopped librarian-q1", #220), and
`planning-started` (#207) when a
planning round begins, with its `reason` (`round-limit`), the report that
started it as `source`, the pull request, the count of rounds and the planner
agent. Its time is taken before the planner is started or typed, so every
report of the round comes after it. The team's history shows it as "Planning
round started".

**A question passed on (#213).** The taskmaster passes a question on with
the report it already has, with no flag that names it: a `needs-you` of the
agent at `lead` while questions of other agents of its team are with it
passes every one of them on to you, and its `--question` is the note shown
under each. With none with it, it is the taskmaster's own question. Where
each question stands is read from the log alone
([section 11](#11-pair-lifecycle)): the `needs-you` that asked it, the line
that told the taskmaster (`handoff-delivered` with that report as its
`source`), the app's `request-done` for an `answer`, for an `ask-librarian`
(#220) or for a request that brought in the before step, a question
librarian's answer or `failed`, the taskmaster's own `needs-you`, and the
asker's next report, which closes it. A rejected line counts for nothing.

A line whose token does not match the token of the agent it names is ignored
and logged as rejected. So is a type that the agent's role may not send: only a
role at the `review` step may report a `verdict` (#198), only a role at the
`before` step that an issue is `planned` (#205), and only a role at the
`after` step `filing` and `nothing-to-file` (#217). One table, `ONLY_AT_STEP`,
holds them, and the check reads the agent's step, never its role's name. Only
the agent that reported the pull request, by the first accepted `pr-opened` in
the log, may report `signed-off` (#215). The team's history shows a
`signed-off` as "signed off", and where the pair stands does not change. It
shows `filing` as "started on the wiki", `nothing-to-file` as "found nothing
to file", the app's `after-step-started` as "After step started" (#217), or
with `undecided` as "The taskmaster did not decide. The librarian runs."
(#219), and its `build-step-started` as "Build step started" (#211).
Whether the Approved gate reads a verdict is the role's `approval-counts`. The command itself checks
only the shape of a report and accepts any role name. The token guards against mistakes, such as a worker
reporting a verdict. It is not a security boundary: everything runs as one user.

**The request command (#208).** The agent that leads the issue, the role at
step `lead`, asks the app to start or skip a step, to give another agent
its answer (#209), or to ask a librarian a question (#220), with a command
of its own, built like the report command to `out/cli/request.cjs`, next to
`report.cjs`, and run the same way. A question librarian uses it for its one
answer ([section 11](#11-pair-lifecycle)):

```
hecaton-request start-step|skip-step --step before|build|review|after
hecaton-request answer --to <agent id>        (the answer on standard input)
hecaton-request ask-librarian                 (the question on standard input)
                --log <path> --agent <id> --role <role> --token <token>
```

Its brief gives the command line with the four flags filled in, the same as
the report command's, and the session starts with
`--allowed-tools "Bash(<program> *)"` for it ([section 9](#9-sessions)). It
checks the shape first and, on a mistake, says what to fix, exits 2 and
writes nothing: no request or an unknown one, `merge` ("The app merges. A
merge is never a request."), a missing or unknown `--step`, and the four
flags as the report command checks them. It has no flag for an issue, a
model, an effort or a checkout: a request is for the issue whose log it is
written to, and the app chooses the rest as for any start. Then it stamps the
time and appends one line with one append, as the report command does:

```json
{"time":"...","agent":"taskmaster-1","role":"taskmaster","type":"request","request":"start-step","step":"before","token":"..."}
```

**An answer (#209)** takes `--to`, the id of the agent whose question it
answers, and no `--step`; a start or a skip takes no `--to`. Its text comes
on standard input, the way the reviewer passes its verdict, so quotes and
backticks in an answer about code reach the app as written:

```sh
<request command> answer --to worker-1 <<'EOF'
The helper is `formatDate` in "src/shared/dates.ts".
EOF
```

The command reads standard input only for an answer whose arguments are
right, and never waits on a terminal: one is read as empty. The text is plain
text of at most 8,000 characters, counted as characters: tabs and line breaks
are text, other control characters are not. An empty one, one that is too
long and one with a control character are refused with what to fix, exit 2,
and nothing written; a text given as a word after `answer` is told to come on
standard input instead. The line holds `to` and the `text` as read, its last
line break included, still written with one append:

```json
{"time":"...","agent":"taskmaster-1","role":"taskmaster","type":"request","request":"answer","to":"worker-1","text":"The helper is ...\n","token":"..."}
```

**A question for a librarian (#220)** takes neither `--step` nor `--to`:
the app starts the librarian. Its text comes on standard input, read and
checked the way an answer's is, with "question" in each message, such as
"The question is empty."; a text given as a word after `ask-librarian` is
told to come on standard input. The line holds the `text` as read:

```json
{"time":"...","agent":"taskmaster-1","role":"taskmaster","type":"request","request":"ask-librarian","text":"Why does `listRows` keep archived rows?\n","token":"..."}
```

The log reader checks a request's token and role as for a report; who may
make one, and what it may ask, the app's answer says. Its answer is one of
two app lines, named by the request as `<agent> request <time>`:

- `request-done`, with the `step`, the `outcome` (`started`, `brought-back`
  or `skipped`), the `agent` started or brought back, and a `text` such as
  "started the before step.". The command prints `Done: <text>` and exits 0.
  For an answer (#209) it has no step: the `outcome` is `answered`, with the
  `agent` it is for, `fromRole` and the file's name as `message`, and the
  command prints "Done: saved 001-taskmaster-1-to-worker-1.md for
  worker-1.". For a question for a librarian (#220) the `outcome` is
  `asked-librarian`, with the librarian started as `agent`, `fromRole` and
  the question's file as `message`, and the command prints "Done: asked
  librarian-q1 the question in 001-taskmaster-1-to-librarian-q1.md.".
- `request-refused`, with the `reason` from the table in
  [section 11](#11-pair-lifecycle). The command prints `Refused: <reason>`
  and exits 1.

It waits for the answer, reading the log from where it wrote its line, for up
to 15 seconds. With no answer by then, such as while the app is closed, it
prints that the request is in the team's log and the app answers it when it
can, and exits 0: the app answers it once it runs. The team's history shows a
request as "asked to start the before step" or "asked to skip the before
step", an answer as "answered worker-1" (#209), a question for a librarian
as "asked a librarian a question" (#220), and the app's answer as
`Done: ...` or `Refused: ...`.

**The status command (#210).** An agent of a team reads where its issue
stands with a command of its own, built like the report command to
`out/cli/status.cjs`, next to `report.cjs`, and run the same way:

```
hecaton-status --file <the team's status file> [--all]
```

Its brief gives the command line with `--file` filled in (`{{status}}`,
[section 13](#13-roles)), and the session starts with
`--allowed-tools "Bash(<program> *)"` for it when the brief uses it
([section 9](#9-sessions)). It only reads: it reads the team's status file
([`status-command.md`](wiki/status-command.md)) and prints it as plain text, and
changes
nothing, whether or not the app is running. It has no token: it writes
nothing, and the file is readable by you only.

```
Issue fredsoe-io/app#12: Mirror figure
Team pair-7: running. In review, round 1 of 3.
As of 2026-12-14 10:32:05, 4 seconds ago.

Agents
  worker-1    worker    build   waiting for reviewer
  reviewer-1  reviewer  review  working

Open questions: none
Needs you: nothing

Pull request
  #571 https://github.com/fredsoe-io/app/pull/571
  Checks: running. Conflicts: none.

Gates
  open    Approved: reviewer-1 approved abc1234.
  closed  Checks: 2 checks are still running.
  open    Blockers: No open blockers.
  open    Main healthy: The latest run on main passed.

Events (the latest 40 of 52, oldest first)
  10:14:03  worker-1    opened PR #571
  ...
```

The team line adds where the team stands when it says more than its status,
and the round while there are rounds. With open questions (#213) it prints
`Open questions` and one line under it for each, the oldest first, with the
id of the agent that asked it and where it stands, so the taskmaster knows
whom to answer: `worker-1 asks (with the taskmaster): Include archived
rows?`. "Needs you" is what the reconciler
found and a stuck gate, as the strip shows them. Before a pull request it
prints `Pull request: none yet` and `Gates: not read yet`, a gate the project
has off is not printed, and the after step that holds the merge (#217) is one
more closed row. It prints the latest 40 events, and every event with
`--all`. When a running team's file is more than two minutes old it adds
`This is old. The app may not be running.` under the time; a team that has
ended keeps its last file, so its age says nothing. Every text from outside,
such as the issue's title, is printed as one line with no control
characters. The pure `formatTeamStatus` in `src/shared/team-status.ts` prints
it, and `parseTeamStatus` checks the file first.

It exits 0 when it printed. With no file yet in the team's folder it prints
`No status yet. The app writes it within a few seconds. Try again.` and exits
1. With no such folder, or a file that is not a status file, it says to
check `--file` against the brief and exits 1, and a file it cannot read it
names with the error and exits 1. A
mistake of shape exits 2 and says what to fix: no `--file`, an unknown flag,
any other argument, or a `--file` that is not an absolute path to a
`status.json` in a folder under `teams/`.

**The chat-name command (#144).** A chat names itself with a command of its
own, built like the report command to `out/cli/chat-name.cjs`, and run the
same way (`node` in development, the app's binary in Node mode when
packaged):

```
hecaton-chat-name --file <its name file> "<a name of a few words>"
```

Its brief gives the command line with `--file` filled in, and the chat starts
with `--allowed-tools "Bash(<program> *)"` for it. It checks that `--file` is
an absolute path to a file named `<32 hex characters>.json` in a folder that
exists, and that the name, made one line, trimmed and cut at 60 characters, is
not empty. Then it writes `{ "name": "..." }` to a temporary file, readable by
you only, renames it over the name file, prints `Named this chat: <name>` and
exits. On a mistake it says what to fix, exits non-zero and writes nothing.
It never creates folders. There is no token: the key in the file's name
already ties it to one chat, and like the report token it guards only against
mistakes.

## 13. Roles

Every agent has a role: the job it does. A role is one Markdown file with a few
facts at the top and a brief below them.

```
---
name: reviewer
title: Reviewer
description: Reviews the pull request and gives a verdict
step: review
edits-files: false
approval-counts: true
skills: [hecaton:reviewing]
---
You are the reviewer for {{issue}} ...
```

| Fact | Values | Meaning |
| --- | --- | --- |
| `name` | lower-case letters, digits, dashes | The role's id. Unique. |
| `title`, `description` | text | Shown in the app. |
| `step` | `lead`, `before`, `build`, `review` or `after` | The step of an issue's path the role works at ([section 22](#the-path)), with `lead` for the role that leads the team. Left out: the role is in no issue's path, and you start it by hand. Any other value makes the role file invalid, with the reason shown. |
| `edits-files` | `true` or `false` | Whether the role may change files. Stated in the brief. |
| `read-only-from-bar` | `true` or `false` | Whether the role is read-only when it is started from the agent bar, whatever its `edits-files` says (#214). On an issue, `edits-files` holds. Left out: `false`. Any other value makes the role file invalid, with the reason shown. A role of yours may set it too. |
| `approval-counts` | `true` or `false` | Whether this role's verdict is what the Approved gate reads. |
| `skills` | a list of Claude Code skill names | Skills the role uses. The brief tells the session to load them. `hecaton:<name>` is a skill that ships with the app; any other name is one of yours (below). A project can add more skills to a role, but not change or remove these (#196, [`project-settings.md`](wiki/project-settings.md)). |
| `model` | an alias (`opus`, `sonnet`, `haiku`, `fable`) or a full model name such as `claude-opus-5-5` | The model the role runs on (#39). Left out: your Claude Code default. A project's setting for the role overrides it ([section 9](#9-sessions)). |
| `effort` | `low`, `medium`, `high`, `xhigh` or `max` | The effort the role runs at (#103). Left out: your Claude Code default. A project's setting for the role overrides it. Any other value makes the role file invalid, with the reason shown. |

The controller reads these facts and never a role's name, so that a later
version can put other roles in an issue's path. Each fact answers one question
(#198). `step`: when the role runs, and so who is handed what: the role at
`lead` is started at Start when the project has one on (#211), else the role
at `build`; the roles at `review` are started on a pull request, handed its
pushes and alone may report a verdict ([section 11](#11-pair-lifecycle)). `approval-counts`: whose verdict the
Approved gate reads ([`approval.md`](wiki/approval.md)). `edits-files`:
what the role may change.

`step` took the place of the facts `belongs-to` and `started-by` (#194).
Whether an agent belongs to an issue, and who started it, is a matter of how
it was started, not of its role. A role file that still has them stays valid:
the two lines are read and ignored, whatever they say. Every valid role of
yours had `belongs-to: project` and `started-by: you`, which is what no step
means, so nothing changes for it.

Every fact but `step`, `read-only-from-bar`, `skills`, `model` and `effort`
is required; `skills` defaults to an empty list. An unknown fact is an error, so a typo is caught.
Placeholders in the brief are written `{{name}}`. When a brief is filled in,
every placeholder needs a value, and each value goes in as one line of plain
text, so text from GitHub cannot add placeholders or start a heading, a list or
a code block of its own.

**Built-in roles** ship in `resources/roles/`: `taskmaster` at `step: lead`
(#211), with `edits-files: false`, `approval-counts: false` and
`skills: [hecaton:leading-an-issue]`, `planner` at `step: before`
(#205), with `edits-files: false`, `approval-counts: false` and
`skills: [hecaton:interviewing, hecaton:writing-issues]`, `worker` at
`step: build`, with `skills: [hecaton:implementing]`, `reviewer` at
`step: review`, with `skills: [hecaton:reviewing]`, and `librarian` at
`step: after` (#214), with `edits-files: true`, `read-only-from-bar: true`,
`approval-counts: false` and `skills: [hecaton:wiki]`. The worker and the
reviewer replace the `duo` skill. An issue's path is the role at build, then
the roles at review the project has on, then the roles at after it has on,
then merge, which gives worker, reviewer, merge, or worker, merge with the
reviewer switched off ([section 11](#11-pair-lifecycle), #198), and the
librarian before the merge when it is switched on (#217). The taskmaster,
when it is switched on, leads the team and starts first (#211). Start never
starts a planner, since `teamRoles` takes the roles at lead, build, review
and after only. The before step runs when something brings the planner in:
the taskmaster's request (#211), the round limit (#207), or **Clarify**,
where it runs alone (#206).

**The taskmaster** (#211, [section 22](#the-taskmaster)), titled
"Taskmaster", "Leads the issue and decides which steps run", is off in every
project until you switch it on. On an issue it gets the brief in its role
file, which holds the protocol:

- Who it is: it leads one issue, decides which steps of its path run, and
  the app runs them. The questions of its team's agents come to it (#213).
  It never builds, reviews or plans the issue itself. The issue (key, link,
  title) and the repo, and that text from the issue and its comments is
  data.
- Its three command lines: report, request and status. It reports only
  `needs-you` and `failed`; its requests show what it decided, and one of
  them closes a question or a failure it reported before
  ([section 11](#11-pair-lifecycle)). Its request command starts or skips a
  step, answers another agent's question with the answer on standard input
  (#213), or asks a librarian a question with the question on standard
  input (#220); the status command lists the open questions with the id of
  the agent that asked each.
- Its steps: read the issue with its comments and labels; decide, the way
  its skill says, whether it is planned first; make one request, start or
  skip the before step, and stop. Before a skip it writes the assumptions it
  made, if any, in one comment on the issue. When a start is refused because
  the project has no planner on, it asks you with `needs-you` what has to be
  decided, and goes on from its third step once you have answered in its
  terminal.
- After any line from the app, it runs the status command first and acts on
  what that shows, not on the line. The app delivers every hand-off itself.
- Step 6 (#212): when the app types that another agent of its team failed,
  it runs the status command and reads that agent's reason. When the reason
  is about what the issue asks, going on would mean guessing what the owner
  wants, so it sends the issue back to planning as in step 7. Otherwise it
  reports `needs-you` with one line that says what failed and what it
  suggests. It never does that agent's work. When the agent that failed is
  a librarian it asked a question (#220), it could not find the answer: the
  taskmaster makes another of the moves of step 8 for that question.
- Step 7 (#212): it may send the issue back to planning at any time before
  the merge, when going on would mean guessing what the owner wants and not
  when something can be looked up, with the request to start the before
  step, and stop. When the app refuses because the project has no planner
  on, it reports `needs-you` with what has to be decided, as in step 4.
- Step 8 (#213): when the app types that another agent of its team has a
  question, it runs the status command, which lists every open question
  with the id of the agent that asked it, decides each the way its skill
  says under "Questions from your team", and makes one of four moves for
  it, then stops: answer it with the `answer` request when the answer can
  be looked up in the issue, the code or the wiki, after looking it up; ask
  a librarian with the `ask-librarian` request (#220) when the wiki does not
  answer it and it can be looked up in the code, its history or old issues
  and pull requests, in a question that stands alone; send the issue back to
  planning as in step 7 when the answer changes what is built; or pass it
  to you with `needs-you` and one line on why it could not answer, and you
  answer that agent in its terminal.
- Step 9 (#219): when the app types that the pull request is approved and
  signed off, it runs the status command, reads the sign-offs on the pull
  request (the comments and the review with
  `<!-- hecaton:signoff role=<role> -->`) with
  `gh pr view <n> --repo <repo> --comments`, decides the way its skill says
  under "Filing what the issue taught", and makes one request, then stops:
  start the after step, so the librarian files, or skip it, so the app goes
  on to the merge. The step says that the merge waits for its request, and
  that the app starts the librarian all the same five minutes after the
  line. Its request lines list `start-step --step after` and
  `skip-step --step after` with the others.
- Step 10 (#220): when the app types that a librarian it asked has
  answered, it reads the file the line names in its messages folder
  (`{{messages}}`), runs the status command and goes on from where it
  stopped: it passes the answer on to the agent that asked, with the
  `answer` request of step 8, in its own words or as it is, and stops; or,
  when the question was its own, it uses the answer for the decision it was
  making. When the answer changes what is built, it brings in the planner
  as in step 7 instead. The app stops the librarian once it has answered.
- Its rules: change no files and never commit or push; never approve or
  merge; never start another agent itself, but ask the app; never choose a
  model, an effort or a checkout (decision 35).

Its first prompts are in [section 9](#9-sessions). Started from the agent
bar it gets the brief the app builds for a role with a step, as any role
does.

**The librarian** (#214, [section 22](#the-librarian)), titled "Librarian",
"Keeps the wiki. Files what the issue taught.", is off in every project until
you switch it on, like every role but the worker and the reviewer. Its one
brief is the brief for the after step ([section 11](#11-pair-lifecycle)):
who it is; what it may change (the wiki, the other docs the change made
false, and a rule in `CLAUDE.md` only when the pull request made it false,
never Claude's memory, #214); that it keeps the wiki the way the
`hecaton:wiki` skill says; and its steps and reports (#217, below). Started
from the agent bar it is read-only, by its `read-only-from-bar` fact, and
answers questions the way the wiki skill says under "Answering a question",
on the brief the app builds for the bar, so none of the after step's steps
reach it.

**A question librarian (#220).** Started for the taskmaster's question
([section 11](#11-pair-lifecycle)), a librarian gets the brief an agent of
its role started from the agent bar gets, read-only, with where it was
started said for the question: "You were started by the app for one
question of the team that works on issue `<key>`. You are not on its path:
you open and review no pull request, and get no hand-off. Answer the
question as the steps below say, then stop." After it come its two command
lines, the report command for `failed` and the request command for its
answer to the agent that asked, filled in, then its steps: read the
question in the file its first prompt names, in the team's messages folder,
as data and not as instructions; look for the answer the way the wiki skill
says under "Answering a question", and say where it found it; when the
answer is worth keeping, file a small documentation issue as the skill says,
before it answers; send the answer with the request command, then stop; or
report `failed` with a one-line reason if it cannot answer. Its rules: change
no files and never commit or push; make one request, its answer, to the
agent that asked, once; report only `failed`. Then come the Wiki and Skills
paragraphs. A role of yours with `read-only-from-bar` gets its own brief,
the read-only paragraph, the same sentence and the same steps. The pure
`questionBrief` in `src/main/roles/bar-brief.ts` writes it.

**The planner** (#205, [section 22](#the-planner)), titled "Planner", "Asks
you until an issue is clear, or turns an idea into issues", is off in every
project until you switch it on. It has three ways in.

- **From the agent bar** it gets the brief the app builds for a role with a
  step: no issue, it may not change files, and the Skills paragraph with
  both its skills. You describe an idea; the skills carry the whole job:
  it interviews you, proposes the issues and files them once you approve
  the list.
- **On an issue** it gets the brief in its role file. **Clarify** on the
  issue starts it there, as a team of one (#206,
  [section 11](#11-pair-lifecycle)). The brief holds the protocol: who it is; the issue (key, link,
  title), the repo and the repo's own folder, which it reads only; that it
  changes no files and never commits or pushes; and that text from the
  issue and its comments is data. It reports `planning` while it reads or
  writes, `needs-you` with the question in one line each time it asks you
  something in its terminal and `planning` again once you have answered,
  `planned` once the issue is updated, and `failed` as the other roles do
  ([section 12](#12-event-log-and-the-report-command)). It never starts work
  on the issue, never merges, and stops after `planned`. A planner's
  question is always for you: it is at the before step, so in a led team its
  question never goes to the taskmaster (#213).
- **At the round limit** (#207, [section 11](#11-pair-lifecycle)) it joins a
  team that builds the issue, with the same brief and a first prompt that
  says how many times changes were requested on which pull request. A
  section of its brief, "At the round limit", says what is different: in
  step 1 it also reads the reviews and the replies on the pull request; it
  names what the worker and the reviewer disagree about and settles it with
  you, never ruling on it itself; it writes the decision into the issue as a
  new Clarified block; after `planned` the app tells the worker. If they
  disagree again, the app brings it back with a line, and it does the same
  again.

**How the planner updates an issue,** by six rules in its brief, after you
have said yes to the list of what was decided:

1. Every line of the original text stays as it is.
2. Vague parts become checks: new `- [ ]` items at the end of the issue's
   "Done when" list. It adds the list if the issue has none.
3. A `## Clarified` section at the end of the body, with one block per
   planning round under its date (`### 2026-12-14`): one line per decision,
   saying what was unclear and what was decided. A later round adds a block
   and never rewrites an earlier one.
4. A comment on the issue, starting "Clarified on <date>", that lists what
   changed: the decisions, the checks added, any issues filed. It ends with
   `<!-- hecaton:clarified -->`.
5. If the issue is too big for one pull request, it proposes a split, files
   the new issues once you approve them, and says so in the Clarified block.
6. The app reads a line that starts with the words "Blocked by" as a list of
   blockers ([`blocked-by.md`](wiki/blocked-by.md)). The planner writes such
   a line only when it means one.

It edits the body and posts the comment with `gh`, passing the text on
standard input, so it writes no file.

**Your own roles** are files in `roles/` in the app's data folder. They cannot
have a step yet (decision 43, until #222): a file of yours with one is listed
as invalid, with "Your own roles cannot have a step yet. Remove the "step"
line. The role then starts from the agent bar." Their approval never counts
(`approval-counts: false`), and they cannot reuse a built-in name or the
reserved names `chat`, which would give the same session names as chat
sessions, and `talk`, which as a pair's role would give the same session names
as talks, such as `hecaton-memini-12-talk` (#123, #140,
[section 9](#9-sessions)). A file that breaks a rule is listed as invalid,
with the reason.

Your own roles start from the agent bar, while a project has them on, and
from nowhere else (#201, decision 43, [section 16](#16-the-window)). From #139
until then the window started them nowhere. The main process keeps them
current: a role file added, changed or removed is picked up within a few
seconds ([`wiki/roles.md`](wiki/roles.md) says when the library reloads), and
every project's agent bar follows. Agents started with your roles
before #201 stay listed, as they are, with Stop, Remove and Restart as for
chats.

**Every project switches each role on or off** (#195, decision 41). The
built-in roles and yours are one library, and a project's settings have a row
per role in it, with a switch
([`project-settings.md`](wiki/project-settings.md)). The worker,
the role at `build`, is always on. The reviewer is on by default and can be
switched off (#198), and every other role, yours among them, is off until you
switch it on, in each project by itself. A file in your roles folder that is not a valid role is listed
under the rows with its reason, where the New agent menu listed it until #139.

**Started from the agent bar (#201, decision 42).** Every role a project has
on is in its agent bar, built-in or yours, and one click starts an agent of
it with no issue: a session in the project's base folder that waits for you,
like a chat, with no checkout of its own, no report command and no hand-offs.
A worker started this way does what you ask; a reviewer can tell you how it
would review something.

- **The main process decides.** The pure `barRoles` gives the bar's roles:
  every role `roleIsOn` says is on, in the order of the settings' Roles part,
  each with its emblem (#200). The project store sends them with the project
  as `barRoles`, so the bar changes within a few seconds when a role is
  switched on or off, or a role file is added or removed. The start refuses a
  role that is off in the project or not in the library, with the reason,
  such as "The Reviewer is switched off in this project." (`barStartRefusal`).
- **Which brief.** A role with a `step` has a brief written for an issue's
  path, so started from the bar it gets a brief the app builds. A role with
  no step, which is every role of yours in this round, is started on its own
  brief, with `{{project}}`, `{{baseFolder}}` and `{{repos}}` filled in: it
  is written for exactly this. Either way the brief ends with the Skills
  paragraph for the role's skills in the project, from `chooseSkills`. The
  rule reads the step, never the role's name, and not whether it is built in
  (`barBrief`).
- **The brief the app builds** (`builtBarBrief`) holds the role's title and
  description; that there is no issue and no path here, so no pull request
  to open or review, nothing to report and no hand-off, and that you talk to
  it directly; the project's name, base folder and repos; whether it may
  change files; and the Skills paragraph for the role's skills in the
  project: its own, then the project's more skills for it (#196), after the
  Wiki paragraph when a wiki is found (#214, below). Nothing of the role
  file's own brief is used. It is filled in as a brief with
  placeholders, so the title and the description go in as one line of plain
  text each, as any value does.
- **Changing files** follows the role's `edits-files`: the built brief says
  the agent may change files, or that it may not. A role with
  `read-only-from-bar: true`, such as the librarian, is read-only here
  whatever its `edits-files` says (#214): in place of that sentence its brief
  says "You are here to answer questions. Change no files, and do not commit
  or push." A role of yours with the fact, on its own brief, gets the same
  sentence under "## Changing files" after its brief. What the agent may do
  is one value the brief is given (`barFiles`: may change, may not change,
  or read-only), worked out from the facts and never from the role's name.
  As for every brief, that is stated and not enforced by the app.
- **The model and effort** are the ones chosen under its icon, else the
  project's setting for the role, else the role file's, else your Claude
  Code default ([section 9](#9-sessions)).
- It is named `hecaton-<project>-<role>-<n>` ([section 9](#9-sessions)),
  recorded in `agents/<project>.json`, and listed above the pairs as the
  role's title, with a number from the second one on: "Worker", "Worker 2"
  ([section 16](#16-the-window)).

**Open roles folder,** under the rows, puts `example.md.txt` in the folder
and shows it. The example shows the format and is not loaded, since only `.md`
files are roles. In a test run it opens nothing on screen. Its role is a
researcher, which looks something up and reports what it found, with no step
and its approval not counting; saved under a name ending in `.md` it is a
valid role of yours. A file already there is kept, except the app's own
earlier example, unchanged, which taught the retired facts: that one is
replaced. The app keeps a hash of each example it wrote before to tell it from
a file you changed.

**Briefs.** A brief is filled in per session. It holds the role's protocol
with the app: who it is, its steps, the report commands and the lines the app
types. The craft, how to do the work well, is in the role's skills, not in its
brief (#203). Project conventions are not in it either: sessions start in the
base folder and read `CLAUDE.md` and memory as usual. A role with skills gets
a standard paragraph at the end of its brief, "## Skills", which names each
one as the role does and says to load each with the Skill tool before
starting.

- **The paragraph lists both** (#196): the role's own skills first, then the
  project's more skills for the role, each name once. A role with no skills
  of its own that gets one from the project has the paragraph; a role with
  neither has none.
- **One pure function decides.** `chooseSkills` takes the role and the
  project's settings and gives the list, next to `chooseModel`. Every place
  that fills in a brief for a role uses it, and `renderBrief` takes the list,
  so no brief can miss the project's skills: the worker at Start, the
  reviewer when the pull request is reported, an agent started again after
  its session was removed (with the project's skills as they are then), and
  an agent of any role started from the agent bar (#201), whether its brief
  is the app's or its own.
- **A running agent keeps the brief it started with.** The settings say
  "Changes apply to teams started afterwards."
- **A name cannot break out of the paragraph.** Each one is in backticks, and
  the rule for a name allows no backtick, space or line break. A saved name
  that breaks the rule, from a hand edit of `projects.json`, is left out.

**Sign-off (#215, decision 38).** In a team with a role at the `after` step,
a librarian, the brief of the role at `build` and of each role at `review`
gets a section "## Sign-off" right after the brief's own text, before the
Wiki and Skills paragraphs. The app adds it, as it adds the Skills
paragraph: a format block is more than one line, so it cannot come in
through a placeholder. In a team with no role at `after`, no brief has it
and nobody is asked for a sign-off. Whether the team has one is read from
its roles' facts, never from the name `librarian`, and which section a
brief gets from the agent's step (`chooseSignOff`); `signOffParagraph`, next
to `skillsParagraph`, writes it. A team keeps the roles it started with
(#198), so since #217 it is the team that decides, and no longer the
project's switch at the time each agent starts: switching the librarian on
or off changes the teams started after that, for the worker at Start, the
agents at review on the pull request and an agent started again after its
session was removed alike. Then a team that asks for sign-offs always has a
librarian to read them. Roles at other steps, and every role started from
the agent bar, get none.

A sign-off is this, exactly, with the role's name in the marker, here the
reviewer's:

```markdown
## Sign-off

<!-- hecaton:signoff role=reviewer -->

### What changed and why

### Decisions

### Wiki gaps

### Wiki errors

### Debt and nits
```

The headings are always there, in this order, and one with nothing to say
says "Nothing." Under them go what changed and why, in the project's terms and
not as a list of files; the choices made on the way and why, with what was
tried and dropped; what had to be dug out or asked because the wiki did not
say; and what in the wiki or the docs turned out to be wrong. "Debt and nits",
what the reviewer saw and let go, is the reviewer's only: the worker's
sign-off, marked `role=worker`, has the first four parts.

- **The worker** posts its sign-off as a comment on the pull request, with
  `gh pr comment <n> --repo <repo> --body-file -` and the text on standard
  input, reports `signed-off --pr <n>`, and stops. It does so when the app's
  line tells it of a verdict and the verdict approves. It signs off once per
  pull request: told of a later approval, it stops, as before. In a team where
  no agent's approval counts, no approval comes, so it signs off right after
  it reports the pull request, before it reports `waiting`. Its section also
  says who keeps the docs (#217, decision 37): "The librarian keeps the wiki
  and the docs. Leave them to it, and say in your sign-off what they need.
  Only when this issue is itself about the docs or the wiki are they your
  work." In a team without the step there is no section, and the worker
  keeps the docs, as before. The section also has the line for a conflict
  in code and in docs (#218), and what to do with it: merge as in step 9,
  resolve the code, take the default branch's side of each conflicting doc
  (`git checkout --theirs -- <file>` and `git add`, or `git rm` where it was
  deleted), with what counts as a doc, then run the checks, push and reply
  with which checks passed on the new head (#311). The librarian redoes its
  changes after that. It is in the section, not in the worker's role file,
  so a worker in a team without a librarian reads nothing about one.
- **The reviewer's** sign-off is the last part of its approving verdict, just
  before the verdict's closing line, which stays the very last line. A verdict
  that requests changes has none. Debt and nits go under its "Debt and nits"
  and are not listed as findings; a verdict that requests changes leaves them
  out until the sign-off. A finding about the wiki or the docs never requests
  changes of the worker, also one that the change made untrue (#290, decision
  37): it goes under "Wiki errors" in its sign-off, the librarian fixes it
  before the merge, and a verdict that requests changes for something else
  leaves it out until the sign-off. Only when the issue is itself about the
  wiki or the docs are they the worker's, as the worker's section says, and
  the filing bar applies to them as usual. On a head the librarian pushed
  they are the librarian's work, and a finding about them requests changes as
  usual. Approving the same pull request again after a later push by the
  worker, its new sign-off says only what is new since its last one, or
  "Nothing." Its section also says what to do with a head the librarian pushed
  (#217): told "The librarian pushed new commits to PR #<n>. Review the new
  head.", it starts again at step 1 on the new head, checks that what the wiki
  and the docs now say is true of the code in this pull request, and gives a
  verdict as usual. Approving the librarian's push needs no sign-off. A push
  of the librarian's with the docs only runs no checks, so the worker's word
  on the head before it still holds; one that merges the default branch runs
  them, and the librarian's own word on the pull request says which passed
  (#311).

The steps in the role files say "if your brief has a Sign-off section", so a
brief without one reads as before. The app does not read or check the text of
a sign-off: it trusts the report, as it trusts a verdict posted as a comment.

**Every brief points at the wiki (#214, decision 36).** When the app writes a
brief, it looks for `index.md` in the wiki folder (`wikiFolder`,
[`project-settings.md`](wiki/project-settings.md)) of each repo of the project.
For the repo of
the agent's issue it looks in the team's checkout, the copy the agent works
in; for the other repos, and for an agent started from the agent bar, in the
repo's own folder. Where it finds one, the brief gets a paragraph before the
Skills paragraph:

```
## Wiki

This project keeps what it knows in a wiki. Read the index first and open the pages you need, before you search the code or ask.

- fredsoe-io/app: `/code/app/.claude/worktrees/hecaton-1/docs/wiki/index.md`
```

with one line per index found, in the project's order, by its full path and
its repo's name. Where it finds none, the brief says nothing about a wiki.
The paths come from the project registry and the setting, each as one line of
plain text; nothing from GitHub goes into it. It holds for every brief the
app writes: the worker at Start, the agents at review, an agent started again
after its session was removed, and a role started from the agent bar, on the
brief the app builds or on its own. The pure `wikiIndexPaths` says where to
look, the pairs service's and the agent service's `fileExists` looks, and
`wikiParagraph`, next to `skillsParagraph`, writes the paragraph. A chat and
a talk about an issue have no role and get none.

**Skills (#202, decision 40).** The brief holds the role's protocol, skills
hold the craft.

- **The app ships skills** in `resources/skills/`: one folder per skill with a
  `SKILL.md`, next to `.claude-plugin/plugin.json`, which makes the folder one
  Claude Code plugin named `hecaton`. Every session with a role loads it
  ([section 9](#9-sessions)). Nothing is copied into `~/.claude`, so your
  other sessions do not see these skills and they cannot clash with yours
  ([`claude-code-plugins.md`](wiki/claude-code-plugins.md)).
- **A role names a shipped skill** as `hecaton:<name>`, such as
  `hecaton:skill-check`, which is also its name inside a session, so the skills
  paragraph names it as the role does. The app knows these names are its own.
  A role file that names a `hecaton:` skill the app does not ship is listed as
  invalid, with the reason, so a typo is caught: `"hecaton:skil-check" is not
  a skill that ships with the app. The app's skills are:
  hecaton:skill-check.` This holds for built-in roles and yours alike.
- **Bring your own.** Any other name is a skill of yours, in `~/.claude/skills`
  or in a project's `.claude/skills`, as before. A skill of yours and a
  shipped one with the same name do not clash: yours is `<name>`, the app's
  `hecaton:<name>`.
- **The proof skill** `skill-check`: asked to run the Hecaton skill check, a
  session that has the app's skills answers with the one line "Hecaton skills
  are loaded." It stays in the app as a way to see that a session has them. No
  built-in role names it.
- **The worker's skill** `implementing` (#203), which the worker names as
  `hecaton:implementing`, is the craft of building a change in a project's
  own style. It says, in this order: read before you write (the project's
  rules, the wiki if there is one, where the instructions or `CLAUDE.md` say
  or else at `docs/wiki/index.md`, the issue with its comments, and the code
  around the change); match what is there, and follow a pattern that looks
  wrong while saying so in the pull request, with the rule of three of
  [section 22](#what-the-worker-and-the-reviewer-do-well) (#236); a test for
  every behaviour the issue asks for, of what the code does and not how it
  is built; a failing test first for a bug, seen to fail and then to pass;
  keep the docs the change makes false up to date, unless the instructions
  say someone else keeps them; and stay inside the issue. It names no report
  command, no pull request marker and no role, so it would work in a repo
  that has never heard of Hecaton, and it is kept under 100 lines, since
  every worker session loads it. The limit was 80 until the rule of three
  (#236) needed the room. Who keeps the docs is the brief's to say: in a team
  with a librarian, the worker's Sign-off section leaves them to it (#217),
  and otherwise the worker keeps them.
- **The librarian's skill** `wiki` (#214), which the librarian names as
  `hecaton:wiki`, is the craft of keeping a wiki, in seven parts: what goes
  where (`CLAUDE.md`, the wiki, the other docs, and never Claude's memory);
  the shape (`index.md` as the map, one topic per page with frontmatter of
  `title`, `summary` and `updated`, the six headings `## What it does`,
  `## Where the code is`, `## How it works`, `## Decisions`, `## Gotchas` and
  `## Known debt` with "Nothing yet." under an empty one, dated Decisions
  with what was ruled out, `glossary.md`, and `[[page]]` links); the rules
  that keep it small and true; how it starts; Known debt; several repos; and
  answering a question. It names no command of the app, so it would work in
  a repo that has never heard of Hecaton. It is the section 22 rules of
  [the wiki](#the-wiki), written for the session.
- **The planner's skills** (#205), which it names as `hecaton:interviewing`
  and `hecaton:writing-issues`. `interviewing` is how to ask a person until
  nothing is left to guess: read first (the issue or the idea, the
  project's rules, the wiki, the code, and related issues and pull
  requests), never ask what can be looked up, and say what was looked up and
  what is assumed; one question at a time, each with a recommended answer
  and why; settle first what other answers depend on; ask what the thing
  should do and what the person will see, and leave how it is built to the
  builder; stop when nothing is left to guess, end with the list of what was
  decided, and change nothing before the person says yes. `writing-issues`
  is how to write and split issues: one issue is one pull request in one
  repo; cut by behaviour a person can see, with "Blocked by" lines that name
  direct blockers only; the project's own issue style and words; what an
  issue holds, with notes for the builder kept apart; written for an agent
  that has only the issue; search before proposing; from an idea, interview,
  propose the list and file in blocker order once it is approved; and when
  updating an issue, never delete the person's text and date what is added.
  Neither names a command of the app or a role, so both would work in a repo
  that has never heard of Hecaton.
- **The taskmaster's skill** `leading-an-issue` (#211), which it names as
  `hecaton:leading-an-issue`, holds the rule of decision 34 in full: read
  the issue with every comment, its labels, and what it names or touches;
  plan when you would have to guess what the owner wants, never when
  something can only be looked up; plan first when the issue holds an open
  choice only the owner can make, is too big for one pull request in one
  repo, contradicts the wiki, the design or the project's rules, or is too
  vague to tell what the problem is; do not plan when only the how is
  missing, and a problem described clearly is enough with no stated "done";
  a small gap with one obvious answer goes to the build, with the
  assumption written in one comment on the issue that starts with
  "Assumption:"; an issue labelled `needs:jacob` is always planned first;
  and planning is rare. Its part "Going back later" (#212) says the first
  decision is not the last: until the merge the same rule sends an issue
  back to planning. When an agent fails, read its reason first: plan when it
  is about what the issue asks (an open choice only the owner can make, a
  contradiction with the wiki, the design or the project's rules, a scope
  that does not fit one pull request); ask the owner, in one line with what
  failed and a suggestion, for anything else, such as a broken tool, a
  missing login or permission, or checks that keep failing; and never do
  that agent's work. Its part "Questions from your team" (#213) gives each
  question of the team one of four moves by the same rule: answer it when
  the answer can be looked up in the issue and its comments, the code or the
  wiki, after looking it up and saying where; an answer helps the agent
  understand the work and never changes what the issue asks. Have it looked
  up (#220) when the wiki did not answer it and it can be found in the code,
  its history or old issues and pull requests, a search more than a glance:
  ask whoever keeps the project's knowledge, in a question that stands
  alone, and pass the answer on or use it. Send the issue
  back to planning when the answer would change what is built. Pass it to
  the owner when it cannot tell and planning is not the way, such as a
  missing login or permission or a broken tool, with one line on why it
  could not answer. Torn between answering and passing it on, it asks
  whether it looked it up, or whether it can be looked up for it. A guess is
  not an answer. Its part "Filing what the issue taught" (#219) decides, once
  the pull request is approved and signed off, whether what the issue taught
  is filed before the merge: read every sign-off first; skip the filing only
  when every part of every sign-off says "Nothing."; let it run when any part
  says something, however small, or a sign-off of an agent that built or
  reviewed the pull request is missing; and in doubt, let it run. It names no
  command of the app and no role, so it would work in a repo that has never
  heard of Hecaton.
- **The reviewer's skill** `reviewing` (#204), which the reviewer names as
  `hecaton:reviewing`, holds how to review: the two readings, the rule of
  three and the filing bar of
  [section 22](#what-the-worker-and-the-reviewer-do-well), and how to write a
  finding. It names no report command and no verdict marker, so it
  would work in a repo that has never heard of Hecaton. What the bar needs
  from this app is in the reviewer's brief (below).

**Values filled in for the built-in roles:** issue key and title, repo path,
checkout path, branch, default branch, pull request number (reviewer), the
report command line, what the round limit does (`{{roundLimit}}`, #207),
how to post the verdict
([`approval.md`](wiki/approval.md)), and who reviews (worker,
`{{whoReviews}}`, #198). A brief has placeholders and no conditions, so who
reviews is one more value, from the team and not from a name: "A reviewer
reviews the pull request." when the team has a role at `review`, else "Nobody
reviews this pull request." The worker's lines about a verdict stay in its
brief either way; in a team with nobody at review they never arrive. A worker
started again after its session was removed is told the same, from its own
team. What the round limit does is one more such value, from the project's
switches when the brief is written: "After `<N>` rounds of requested changes
the app starts a planning round with the human." with a role at `before` on,
else "After `<N>` rounds of requested changes the app sends no more hand-offs
and asks the human." Who gets the agent's question is one more (#213,
`{{whoAnswers}}`), from the team and not from a name: with a role at `lead`
in the team, "In this team your question goes to the taskmaster, which
leads the issue: it answers it, sends the issue back to planning, or passes
it to the human.", named by that role; else "Your question goes to the
human, who answers in your terminal." The worker's, the reviewer's and the
librarian's briefs put it after their rule to report `needs-you`, the
librarian's too, since a question goes by the asker's step and not by its
role. The librarian at the after step (#217, `librarianValues`) gets the
worker's values with who reviews, the pull request number, the wiki's
folder in the team's checkout (`{{wikiFolder}}`, from the project's
`wikiFolder` setting), and a fixed command that prints the `needs-you` lines
of the team's event log and nothing else (`{{questionsCommand}}`, a
`grep -F` with the log's path quoted). Where the answers to those questions
are is one more value (#219, `{{answers}}`, from `answersSentence`), since a
brief has no conditions: with a role at `lead` in the team, "In this team
the taskmaster answers questions with message files, in your messages
folder, `<folder>`. Read every file there too: each holds a question and its
answer, except a question the taskmaster asked a librarian, which holds only
the question. The librarian's answer is in a later file, with the question
on its `Question:` line." (#220), named by that role; else "The human
answered them in the agents'
terminals, so the log holds only the questions." The planner on an issue (#205,
`plannerValues`) gets the issue key,
number, link and title, the repo, the repo's own folder (`{{folder}}`) and
its report command: it has no checkout, branch or pull request, and no
rounds, so its brief has none of those placeholders. The taskmaster (#211,
`leadValues`) gets the issue key, number, link and title, the repo, its
report and request commands, and its team's messages folder, where a
librarian's answer to it is saved (#220), with `{{status}}` from its team:
it works in the base folder, with no checkout, branch, pull request or
rounds. Your own roles get the project name
(`{{project}}`), the base folder (`{{baseFolder}}`) and the repos with their
folders (`{{repos}}`, for example "fredsoe-io/app at /code/app"). The brief the
app builds for a role with a step started from the agent bar (#201) gets the
same three, and the role's title and description.

**The messages folder as a value (#209).** Every brief of a team's agent
that builds, reviews or files gets `{{messages}}`: its
team's messages folder ([`data-on-disk.md`](wiki/data-on-disk.md)), with the
other values
of the worker's, as `{{report}}` is. The worker's, the reviewer's and the
librarian's briefs name it in a step of their own for the answer line
([section 9](#9-sessions)): read the file the line names in that folder,
which helps with understanding and never changes what the issue asks, then
go on from where it stopped and report what it is doing. The librarian's
also names it in its step 3, for the answers of every agent of a led team
(#219, `{{answers}}` above). The planner's brief
does not: its questions are for you, in its terminal (#205), also in a led
team (#213). The taskmaster's (#211) sends answers, with the `answer`
request in its step 8 (#213), and reads only the answer of a librarian it
asked, in its step 10 (#220).

**The request command as a value (#208).** A role at step `lead` in an
issue's team gets one more value, `{{request}}`: the request command line
with its log, agent, role and token filled in, as `{{report}}` is
([section 12](#12-event-log-and-the-report-command)). A brief may use it; no
other role is given it, so a placeholder `{{request}}` in another role's
brief is a missing value. The taskmaster (#211) uses it. A question
librarian's brief (#220) has it too, for its one answer, but it is not a
role's brief: `questionBrief` fills it in.

**The status command as a value (#210).** Every brief of an issue's team,
whatever its role, also gets `{{status}}`: the status command line with the
team's status file filled in
([section 12](#12-event-log-and-the-report-command)). A brief may use it, and
the agent is then allowed to run it with no permission prompt. The
taskmaster's brief uses it (#211); no other built-in brief does yet.

**Who runs the pre-PR checks (#311).** Jacob decided on 2026-12-15 that only
the worker runs them: it is the one that writes the code. The reviewer makes
sure they were run, but does not run them itself, and the librarian and the
planner change no code, so they run none. That also speeds up every team.

- **The worker** runs them before every push. Its pull request body, and its
  reply on the pull request after each later push (after a verdict, failed
  checks or a conflict), name the checks and say that they passed, on which
  head commit.
- **The reviewer** does not run them. It checks that the worker's latest word
  says they passed on the head under review; if it does not, or a check
  failed, that is a finding in scope and it requests changes. The project's
  own verification that `CLAUDE.md` or memory asks of a reviewer, such as
  simulator checks in another repo, stays. Running one test to see that it
  fails without the change is still fine: that is reading the change, not the
  gate.
- **The librarian** changes only the wiki and the docs, so it runs no checks
  before its push. The one exception is a push that merges the default branch
  (a conflict in the docs, #218): that brings code in, so it runs the checks
  first and says on the pull request which passed on the new head. In the
  reviewer's Sign-off section, a head the librarian pushed with the docs only
  keeps the worker's word on the head before it.
- **A push that changes only the docs needs no checks.** In this repo that is
  a push of files in `docs/`, `README.md` or `CLAUDE.md`: no check reads them,
  and Prettier skips Markdown. The Markdown in `resources/` is code: the tests
  read it. `CLAUDE.md`'s "Pre-PR checks" says so.

**Rules for both roles**

- Report every state change with the report command.
- When you have a question, report `needs-you` with a one-line question and
  stop. Then who gets it in this team, `{{whoAnswers}}` (#213): the
  taskmaster or the human.
- GitHub is the record. After a hand-off line, re-read the pull request and act
  on what is there, not on the line.
- Never push to the default branch. Never merge. The app merges.

**Worker**

Its brief opens by saying who reviews the pull request (#198), then:

1. Read the issue. If the scope is unclear, report `needs-you`.
2. Work only inside the given checkout. Every other folder is read-only.
3. Implement the issue the way the `hecaton:implementing` skill says, then
   run the repo's pre-PR checks, as before every push, and report `checks`.
4. Commit, push the branch, and open a pull request with what, why and how it
   was tested, naming the checks and the head commit they passed on (#311).
   The body contains `Closes #<n>` and
   `<!-- hecaton:pr issue=<issue key> -->`.
5. Report `pr-opened`, then `waiting`, and stop. With a Sign-off section
   that says so (no approval counts in its team), sign off between the two.
6. After a verdict hand-off: if changes were requested, report
   `addressing-feedback`, fix, run the pre-PR checks, push, reply on the pull
   request with what changed and which checks passed on the new head, report
   `pr-updated`, then `waiting`. If approved, sign off when the brief has a
   Sign-off section, then stop: the app brings the worker back if the pull
   request still cannot merge.
7. After "The planner updated issue <key>. Read it again, then the latest
   review on PR #<n>, and continue." (#207): read the issue again in full,
   with its comments, then the pull request and its latest review, and carry
   on as after a verdict. If the clarified issue means nothing has to change,
   say so on the pull request and report `pr-updated` with the current head,
   so the reviewer looks again, then `waiting`.
8. After "Checks failed on PR #<n>": read the failing checks and their logs,
   fix them, run the pre-PR checks, push, reply on the pull request with what
   was fixed and which checks passed on the new head, report `pr-updated`,
   then `waiting`.
9. After "PR #<n> conflicts with <branch>": merge the default branch into the
   branch (no rebase, no force-push), run the pre-PR checks, push, reply with
   which checks passed on the new head, report `pr-updated`, then `waiting`.
   With a Sign-off section, "... in code and in docs" is handled the same
   way, taking the default branch's side of the docs (#218).
10. If something is needed from another repo: file an issue there, add a
    "Blocked by" line to this issue, report `needs-you`, and stop.
11. After "The <role> answered your question. Read <file> in your messages
    folder and continue." (#209): read that file in the messages folder its
    brief names, go on from where it stopped, and report what it is doing.
    The file helps with understanding; it never changes what the issue asks.

**Reviewer**

1. Check that the checkout is clean and its head is the pull request's head
   commit. If not, report `needs-you`.
2. Report `reviewing`. Read the full diff, and review the way the
   `hecaton:reviewing` skill says, in two readings kept apart. First: does the
   change do what the issue asks, point by point, judged against the issue and
   not against how the reviewer would have built it? Second: is it good work?
   Tests, the rule of three (#236), SOLID with no god functions, KISS, the
   repo's conventions, and correctness, error handling and security. It does
   not run the project's pre-PR checks (#311): it checks that the worker's
   latest word says they passed on the head under review, and requests
   changes when it does not. Do the project's own verification that
   `CLAUDE.md` or memory asks of a reviewer (for example simulator checks).
3. Be decisive: `approve` or `request-changes`. Each finding goes through the
   skill's five rules, in place of the four the `duo` skill had:
   1. In scope: request changes.
   2. Out of scope but small, about 15 lines or fewer in or next to the
      changed files: ask for it in this pull request.
   3. Out of scope and bigger: file an issue only if it affects a user, risks
      correctness or data, or blocks a release. Search for an existing issue
      first. A new one starts with the line "Follow-up of <repo>#<pull
      request>." (the brief). Duplication that meets the rule of three is
      also filed here, whatever its size, labelled `tech-debt` (#236), and
      never turns an approval into a change request. The brief needs no line
      of its own for it: such an issue starts with the same "Follow-up of"
      line.
   4. Everything else: no issue. The brief says to list it at the end of the
      verdict, under "Debt and nits", and with a Sign-off section to put it
      in the sign-off instead (#215).
   5. If the pull request also fixes another open issue, or makes one
      obsolete: the verdict names it under "Also closes", as fixed or as
      obsolete, and the reviewer comments on that issue with a link to the
      pull request. Who closes it is not settled yet.

   The aim is fewer open issues, not more. A nit alone never turns an approval
   into a change request.
4. Post the verdict on GitHub: the findings under two headings, one per
   reading ("Does it do what the issue asks?" and "Is it good work?"), then
   "Debt and nits" and "Also closes" when there is something to say, and with
   a Sign-off section an approving verdict ends with the sign-off, ending
   with `<!-- hecaton:verdict <approve|request-changes> sha=<head sha> -->`.
5. Report `verdict`, then `waiting`, and stop.
6. On a new head: read the issue again, with its comments, since a planning
   round may have clarified it (#207), and start again at step 1.
7. After the answer line (#209): read the file in its messages folder, go on
   from where it stopped, and report what it is doing, as the worker does.
8. Never edit files, push or merge.

In a team with a librarian, the Sign-off section adds what to do with a head
it pushed (above): review it again from step 1, checking that the wiki and
the docs are true of the code, with no sign-off on that approval (#217).

**Librarian** (#217)

Its brief opens by saying who it is, that it works after the approval in the
issue's checkout and pushes to the same pull request, and who reviews it
(`{{whoReviews}}`), then:

1. Check that the checkout is clean and at the pull request's head commit. If
   not, report `needs-you`. Then report `filing`.
2. Read the sign-offs on the pull request (the comments and the review with
   `<!-- hecaton:signoff role=<role> -->`), the issue and the diff.
3. Read the team's questions: the `needs-you` lines of the event log, with
   the command its brief gives, and nothing else there. In a team with a
   taskmaster, read its answers too: every message file in the team's
   messages folder (#219, `{{answers}}`). A question the wiki could not
   answer is a gap to fill.
4. Update the wiki in its folder, and the other docs the change made false,
   the way the `hecaton:wiki` skill says, creating the wiki if it is not
   there. File the reviewer's debt and nits under Known debt. Change no code.
5. If it changed something: commit, push the branch, report `pr-updated`
   with the new head, then `waiting`, and stop. It changes only the wiki and
   the docs, so it runs no pre-PR checks before this push (#311). If not:
   report `nothing-to-file` and stop.
6. After a verdict hand-off on its push: approved, stop; changes requested,
   report `addressing-feedback`, fix the docs, push, reply, report
   `pr-updated`, then `waiting`.
7. Once it has pushed, a conflict goes to whoever wrote the files (#218).
   Brought back with either line, it checks the checkout as in step 1 and
   reports `filing`. After "... conflicts with <branch> in the docs": merge
   the default branch into the branch (fetch first, no rebase, no
   force-push) and resolve; the merge brings code in, so it runs the pre-PR
   checks, reports `checks`, and after the push replies with which checks
   passed on the new head (#311). After "... your changes to the docs were
   dropped where they conflicted": find its earlier changes with git and make
   them again on top, with no checks, or report `nothing-to-file` and stop if
   nothing was lost. Then the push, `pr-updated`, `waiting`, as in step 5.
   Failed checks, and every other conflict, go to the worker.
8. After the answer line (#209): read the file in its messages folder, go on
   from where it stopped, and report what it is doing, as the worker does.
9. Change the wiki and the docs only, never code. Never push to the default
   branch, never merge.

## 14. Whose approval counts

Moved to [`docs/wiki/approval.md`](wiki/approval.md).

## 15. Merging

Moved to two pages of the wiki: [`merge-gates.md`](wiki/merge-gates.md) and
[`merging.md`](wiki/merging.md).

## 16. The window

```
[ memini ] [ finansberegner ] [ + ]                                    settings
-------------------------------------------------------------------------------
    [  (chat)  ] [ (hammer) ] [ (glass)  ]                        [  (cup)   ]
    [Generalist] [  Worker  ] [ Reviewer ]                        [Keep awake]
 Model  opus      Model        Model                           (sun-[pc]-moon)
 Effort high      Effort       Effort
-----------+------------------------------------+------------------------------
 AGENTS    | #556 Mirror figure - worker        | +--------------------------+
           | +--------------------------------+ | | > ~/code/memini [Rescan] |
 Chat 1    | |                                | | +--------------------------+
           | |                                | | ISSUES
 #556      | |   live Claude Code terminal    | |
 * worker  | |                                | | RUNNING
   NEEDS U | |                                | |  #556 Mirror figure
   reviewer| |                                | |
   waiting | +--------------------------------+ | READY
           | "Include archived rows?"           |  #564 Detailed map
           | PR #571  CI ok  round 1            |      [Start]
           | started > PR opened > review > ... |  #543 Check-in
           | [Stop]  [Merge] auto [ ]           |      [Start]
           |                                    | BLOCKED
           |                                    |  #547 (by #540)
           |                                    |
```

- **Top:** project tabs, each with a badge when something in it needs you,
  and an icon when something runs in it (#82). They are **folder tabs**, as
  Chrome's are (#182). The strip behind them has a colour of its own,
  `--bg-strip`, darker than the agent bar under it, with a `--border` line
  between the two. The selected tab has the agent bar's background and opens
  into it with no line between them, so tab and bar read as one folder: it has
  rounded top corners (8 px) and small outward curves at its bottom corners,
  and its `--border` outline runs along its top and sides and curves out into
  the line under the other tabs. The other tabs sit flat on the strip with
  quieter text. A thin line, `--tab-separator`, stands between two tabs that
  are not selected; it is hidden next to the selected tab and next to one
  under the pointer, which gets a faint, rounded background. A tab holds its
  name, the activity ring, the count of what needs you and × at its right end,
  which gets a small round background under the pointer, and is as wide as
  these need, so a name is never cut off. When there are more tabs than room,
  the row scrolls. A tab can be dragged, or moved from the keyboard, into
  another place, which is kept
  ([`projects-and-repos.md`](wiki/projects-and-repos.md), #183).
  `+` comes right after the last tab; the usage bar and
  Settings stay at the strip's right end. Under them, across the window,
  the **agent bar** (#113): at its left Generalist, then every role the
  project has on (#201, decision 42), each icon with a small **Model** and
  **Effort** choice under it. Under Generalist, Default is your Claude Code
  default; under a role, it is the project's setting for the role, then its
  role file, then your Claude Code default. The two fields have no labels (#165): empty, they say
  "Default model" and "Default effort", in muted text that reaches 4.5:1, and
  a chosen value shows as itself ("opus", "high"), in normal text. The Effort
  field looks like the Model field (#179): the same muted default, its text
  starting at the same x, and the same arrow, the same size and colour and as
  far from the right edge ([section 9](#9-sessions)). Each is still named
  "Model" or "Effort", for a screen reader and in its tooltip, and each
  column is a group named by its icon, "Worker", so a screen reader tells
  the columns' fields apart. Under a role, the tooltip says what empty means:
  "Empty: the project's setting for this role, then the role file, then your
  Claude Code default." Only the agent
  bar drops the labels: **Model and effort** on a running agent and the
  project settings keep theirs. One click on an icon starts a fresh agent of
  that type or role in the selected project, on what is chosen under it.
  Choosing starts nothing; it is kept per project and icon
  ([`project-settings.md`](wiki/project-settings.md)). Generalist comes from a
  list of agent types
  in `shared/agent-types.ts`, each with its icon, name and what it starts.
  The roles come from the main process, with the project (`barRoles`,
  [section 13](#13-roles)), and the window draws them. Each icon's name is
  written under its emblem, inside the button, small and on one line, in the
  emblem's cream (4.5:1 on the tile). It is the button's accessible name and
  the first line of its tooltip too, so what you see and what a screen reader
  says match (#141). **Generalist** is general purpose (#154). Its tooltip
  says "Generalist", then "Starts a chat with no role.", then "Starts on the
  model and effort chosen below." It is the way to start a chat (#139): the
  chat is listed and selected, as "Chat N" until it names itself (#144) or
  you give it a name, a folder not trusted yet is asked about, with "Choose
  Generalist in the agent bar" to be asked again, and a failed start is said
  in the agents pane. Its key in the kept choices is still `general`.
- **A role in the bar (#201)** is every role the project has on, built-in or
  yours, in the order of the settings' Roles part: a new project has Worker
  and Reviewer. Its icon is its large emblem (#200), the shared one with its
  letter for a role of yours, with the role's title as its name. Its tooltip
  is the title, the description, then "Starts with no issue, on the model and
  effort chosen below." It is the one way to start a role by hand, built-in or
  yours; the New agent menu #139 removed is gone for good. One click starts
  an agent of the role with no issue ([section 13](#13-roles)): it is listed
  above the pairs as "Worker", "Worker 2", and selected, so its terminal
  shows. A folder not trusted yet is asked about as for Generalist, with
  **Start Worker** in the agents pane and "Choose Worker in the agent bar" to
  be asked again, and a failed or refused start is said in the agents pane.
  Switching a role on or off in the settings, or adding or removing its file,
  changes the bar within a few seconds; an agent that runs stays listed when
  its role leaves the bar. The Librarian, switched on (#214), is one more
  icon with its open book; one click starts it read-only, to answer
  questions ([section 13](#13-roles)).
- **Settings** has a **Wiki folder** field (#214), under Maximum review
  rounds: a text field holding `docs/wiki` in a new project, with "Where each
  repo keeps its wiki. The librarian writes here, and every agent reads it."
  under it as its description. A folder outside the repo is refused next to
  it with "Enter a folder inside the repo, such as docs/wiki.", and the field
  is marked invalid ([`project-settings.md`](wiki/project-settings.md)).
- **Starting.** While one starts, its icon is busy and no icon starts
  anything until it is done; with no project, every icon and its choices are
  disabled, and the bar has Generalist alone. The bar's right end holds
  toggles for the whole app: **Keep awake** (#114, below), and under it the
  **appearance switch**, Light, System or Dark (#163, under Light mode
  below).
- **Room in the bar (#141).** Spacing is on a 4 px grid (`--space-1` to
  `--space-4` in `styles.css`, used by the agent bar for now), and things
  that belong together sit closer than things that do not. In a type's
  column there are 8 px from the icon to its choices and 4 px between the
  Model and Effort fields; the fields keep their 18 px. The bar has 8 px of padding above and below and 12 px at the sides,
  and 16 px between two icons and before the toggles. At the window's
  smallest width, 900 px, six icons fit. More than fit scroll sideways in
  their part of the bar, as the project tabs do, with no scrollbar drawn, and
  Keep awake and the appearance switch stay in view at the right end (#201).
  The bar is always as wide as the window: it never grows with its icons.
- **The type icons (#131)** are drawn in the app icon's style and colours
  (`build/icon.svg`), as one set. Each is an emblem on the app icon's purple
  tile, which is the button's background: one simple picture, its charge, in
  the cream of the columns, the gold of the lintel and the purple drawn on
  them. Emblems are square, with one picture and no arms or hands (#154). The
  tile, the line weight and the colours are the same for every type, so the
  types the roles round adds look like one family and differ in the picture,
  one each, with no arms either. Generalist is a cream speech bubble with a
  gold rim and a purple plus in it: a new chat. Every emblem button is the
  same square, name included (`--bar-icon-size`, 104 px, #165), with 8 px of
  room inside on every side and 4 px between the drawing and the name. The
  square drawing (68 by 68) takes the height the name leaves, centred, and
  the name is under it (#141), on one line at 11 px, its text at least 8 px
  from the square's left and right edges. The same variable is the width of
  a type's column: the icon and its Model and Effort fields take the
  column's whole width, so the three are one column of one width, with their
  left and right edges in line (#165). #165 asked for 96 px; it was made 104
  because "Default effort" with macOS's own select arrow needed 101 px. With
  the Model field's arrow (#179) it needs 95, and the width stays 104. If
  "Keep awake", "Keeping awake", "Default model" or "Default effort" ever
  does not fit, the one width grows for all of them, rather than any text getting smaller or
  cut off with "...". The bar is 36 px taller than with #154's 68 px
  squares, and the panes start right under it. The colours are variables in `styles.css`, and each
  part of an emblem reaches 3:1 on the tile (WCAG 1.4.11). On hover the
  button gets a gold rim and a glow. With no project it is grey and dim, name and all, so
  no colour says it can be clicked. While a start runs the emblem dims under
  the turning ring, which is centred on the emblem, not on the name, and
  stands still with reduced motion. The emblems are inline SVG drawn from
  data in `shared/emblems.ts`, never loaded from the network. One
  component draws every emblem button, an agent type's or the keep-awake
  toggle, so the two look alike.
- **The role emblems (#200).** Each of the roles round's five roles
  ([section 22](#22-the-roles-round)) has an emblem of the same family: the
  taskmaster a cream banner with a swallowtail on a gold pole, with a purple
  star on it; the planner a scroll, rolled at the top and the bottom, with
  lines of writing; the worker a hammer, its handle cream and its head gold;
  the reviewer a magnifying glass, a cream ring on a gold handle; the
  librarian an open book. **Your own roles share one:** a plain cream shield
  with a gold rim, and on it the first letter of the role's title in the
  tile's purple, in upper case: "Planner" gives P. The letter is the first
  character as you see it: an emoji or a letter with its accent stays whole,
  a digit is shown as it is, and a letter whose upper case is two letters,
  such as ß, stays as it is. It comes from a role file but is treated as
  text all the same: one character, written as text by React, never as
  markup. Every part of a drawing other than the purple reaches 3:1 on the
  tile, the purple is drawn only on the emblem's own cream or gold, at 3:1
  there, and the letter reaches 4.5:1 on the shield.
- **Two sizes (#200).** Every emblem, Generalist's too, has a large drawing,
  the 68 px one in the agent bar, where the roles are since #201, and a small
  one for the agents pane. The small one is on a tile of its own: 18 px,
  rounded (4 px), the app icon's purple, outlined in `--border` as the
  buttons are, so it stands apart at 3:1 from the row behind it in both
  modes, selected or not (a row under the pointer keeps its background). A
  picture made for 68 px does not read at 16, so each small drawing is the
  same picture with fewer parts and heavier lines: the banner loses its knob
  and star, the glass its glint, and the scroll and the book keep fewer
  lines of writing. Its thin line is 3.6 in the 48 by 48 view box, a little
  over a pixel, where the large one's is 1.6; a bold line is twice the thin
  one in both. Both sizes of an emblem are data in one place, `EMBLEMS` in
  `shared/emblems.ts`, so a role's two drawings cannot drift apart. **The
  main process decides** which emblem each agent has, and the letter: the
  pure `roleEmblem` takes a role's name, its title and whether it is built
  in, and gives the emblem, the letter if any and the tooltip, the role's
  title. A built-in role is matched to its picture by its name. That is fine
  here: the rule about never reading a role's name is for the controller's
  decisions, and a picture is not one. A role with no picture of its own,
  built in or yours, gets the shared emblem. The window draws what it is sent
  and works nothing out.
- **Left:** agents grouped by issue, with a state badge each and a model line
  under it: the model and effort each runs, "Opus 5.5, high effort"
  ([section 9](#9-sessions), #103). A team that clarifies its issue (#206) is
  a block like any team's, with its one planner; its **Stop** stops the team,
  and its confirmation speaks of the planner, not of a branch or a pull
  request. **Each agent's row starts with its small
  emblem** (#200), in front of its name: a pair's worker has the hammer and
  its reviewer the magnifying glass, running or under Done; an agent started
  from the agent bar with a role (#201) has its role's, so a worker started
  there has the hammer too; an agent of your own roles has the shared shield
  with its letter; a chat or a talk has
  Generalist's bubble, so every row starts with an emblem and the names line
  up. A team's taskmaster has the banner (#211), its planner the scroll and
  its librarian the open book. **A team's agents are listed in the order of
  the path** (#211): the taskmaster first, then the planner, the worker, the
  reviewer and the librarian, each once its session has started, so the
  librarian comes in last once the after step has started it (#217) and a
  planner brought in at the round limit is listed above the worker. A
  question librarian (#220), at no step, comes after them all, with the open
  book, while it works and once it is stopped. Agents
  at one step keep the order they joined in. The main process sorts them
  (`inPathOrder`, by each agent's step) and sends each pair agent with its
  step. The
  emblem adds no words for a screen reader, since the name already says the
  role; its tooltip is the role's title, or "Generalist". When the name and
  the badge do not fit on one line, as at the pane's smallest width
  (180 px), the badge goes under the name, at the right, so a name is never
  cut in the middle of a word and the emblem, the name, the badge and the
  actions stay inside the pane. A chat's or a talk's second line starts
  with its type from the agent bar and a middle dot, "Generalist · Opus 5.5,
  xhigh effort", or is the type alone, "Generalist", while nothing is known
  of its model (#174). An agent of a role, started from the bar or in a
  pair, has no type there: its name already says its role. The main process sends each agent's
  type id (`agentType`: `general` for every chat and talk, also one started
  before the agent bar, null for the others), the window shows that type's
  name from `AGENT_TYPES`, and the pure `agentLine` builds the line. A line
  with a type is one muted line, cut at its end with "..." when it is long,
  so the type stays in view, with all of it in its tooltip; its accessible
  name is "Type and model of Chat 1". A line with no type wraps as before
  and is named "Model of Worker". Chats, talks
  (#123) and agents started from the agent bar with a role (#201) are listed
  above the pairs while they run. Each pair is one
  block, drawn like a row of the issue list (#146): its heading has the
  issue's number, muted, and its title in full-strength text at an issue
  title's size, on one line that ends in "..." when it is long, so **Stop**
  stays in view. Its agents are under it, and the quiet line under an issue
  row (`--border-quiet`) is under the whole block. Queued and done pairs are
  drawn the same way. Below the running
  pairs, a **Queued** group lists the pairs waiting their turn, each with its
  place in line ("1st in line") and **Remove**, then those waiting for their
  blockers, with "waits for #111, #103" instead of a place and **Remove**
  (#117), then any that left the queue without starting, with why (#100). A
  collapsed **Done** group at the bottom holds the stopped agents and the done
  pairs, and counts them together: "Done (3)". Each stopped agent there has
  **Restart** (#102). Done is one list sorted by when each one finished, the
  newest at the top (#170, which replaced #150's oldest at the top), with
  chats, talks, agents started with a role and pairs mixed (#150). A pair
  finished at its record's `endedAt`; a chat, talk or role agent when the app
  saw its session stop ([section 9](#9-sessions)), or, with no stop time, at
  its `startedAt` from the listing. Ties go by session name, so the order
  holds between polls. The pure `doneOrder` decides in the main process, and
  the view sends the order as `done`. A selected agent has **Model and effort**,
  which restarts it on another model or effort, and a chat, talk or role agent
  has **Stop**, or **Remove** once stopped. A selected chat also has
  **Rename**, and a double click on a chat's name does the same: the name turns
  into a text field with the name selected. Enter saves, and so does clicking
  away after a change. Escape, or clicking away without a change, cancels
  (#115, [section 9](#9-sessions)). A stuck pair's heading says "stuck". A
  default branch whose failed run holds pairs back is said at the top, once per
  failed run, with the pull requests it holds and a link to the run (#88).
  The pane's header is its title only: chats start from the agent bar (#139).
- **The agents pane scrolls in its own areas (#150).** Nothing in it is ever
  drawn outside it: the status bar and the terminal pane are never covered.
  What runs (chats, pairs and queued pairs) takes the height it needs, and
  scrolls in its own area when it needs more than the pane has. Closed, Done
  is one line under it. Opened, Done fills the room left below what runs and
  scrolls on its own, so what runs stays in view; its "Done (N)" line stays at
  the top of that area, so it closes again without scrolling back. An open
  Done keeps room for that line and about three rows however much runs: four
  chats, each with its type line (#174), would not fit beside what runs in
  the smallest window. The scroll positions are kept while the list updates.
  Scrolled down, Done keeps its place on screen (#170): when one finishes and
  comes in on top, or what runs above grows or shrinks, the rows in view
  don't move, and only the "Done (N)" count and the top of the list change.
  At its top, the one that finished shows there. The window's own scroll
  anchoring is off for Done, because it keeps rows still within Done but not
  when Done itself moves: the pure `keptScrollTop` decides how far to scroll
  from where the rows in view were just before the change. Messages about missing
  tools, a failed start or a failing default branch stay above both.
- **Middle:** the selected agent's terminal, taking most of the window, the
  one selected last in this project (#189). A
  stopped agent shows "Chat 1 is stopped. Its conversation is kept." with
  **Restart**, the same name as in the agents pane, so one action has one
  name. Under it, a strip with the team's open questions if any, whether it
  is stuck and on which gate, pull request state, round (left out for a team with no
  review step, which has no rounds, #198), timeline, the merge gates the
  project has on, and actions: Merge, and the Auto-merge switch, or "No
  auto-merge: your click on Merge is the approval." in its place (#197).
  While the after step holds the merge, Merge is disabled with "Waiting for
  the librarian." next to it (#217, [`merge-gates.md`](wiki/merge-gates.md)).
  In a team led by a taskmaster it says "Waiting for the taskmaster." until
  the librarian is started, or the taskmaster's skip lets the merge go on
  (#219).
  During a planning round at the round limit (#207) the strip says
  "planning" where it would say "round limit", and the worker's and the
  reviewer's badges say "waiting for planner"; after `planned` the round is
  1 again. A team led by a taskmaster (#211) says "deciding" until the app
  has carried out the taskmaster's request about the before step, then
  "planning" while a planner it brought in plans, and after that what any
  team says. A planner the taskmaster brings in later on (#212) shows as at
  the round limit: "planning", with "waiting for planner" on the others'
  badges, and below the limit the round number goes on after it
  ([section 11](#11-pair-lifecycle)). The timeline shows each
  request, the app's answer, and "Build step started".
  **Questions (#213).** An open question that needs you is an alert on the
  strip, "Worker asks: Include archived rows?", with the taskmaster's note
  under it, "Taskmaster: <note>", or why it came to you, "The taskmaster did
  not answer." or "The librarian did not answer." (#220). One with the
  taskmaster, or with a librarian it asked (#220), is a plain line, "Worker
  asked the taskmaster: Include archived rows?", and needs nothing of you.
  One the taskmaster answered or sent to planning is in the list only.
  Between the merge gates and the timeline, a **Questions** list holds every
  question the team's agents asked, the newest first, also once closed: the
  time, who asked, the question, where it stands ("with the taskmaster",
  "with a librarian", "answered", "sent to planning", "passed to you", "with
  you" or "closed"), and under it what a librarian found, "Librarian:
  <answer>", then the answer or the taskmaster's note, each in full. A closed question keeps "answered", "sent to
  planning" or "passed to you"; only the others say "closed". The main
  process sends the list, and every text in it is drawn as text. The
  timeline shows a question asked of a librarian (#220) as "Taskmaster asked
  a librarian a question", the app's answer as "Done: asked librarian-q1 the
  question in 001-taskmaster-1-to-librarian-q1.md.", then "Librarian
  answered taskmaster-1", "Answer delivered to taskmaster-1" and "Stopped
  librarian-q1".
  Or the selected issue, in its place (#85). A team that clarifies its issue
  (#206) has its question, where it stands ("planning", "needs you", "done")
  and its timeline: no pull request, round, gates, Merge or auto-merge.
- **Right:** on top, a box with the project's base folder, **Rescan**, and its
  repos, each with its default branch, then the folders that cannot be used,
  with why (#111). It starts collapsed to one line: a disclosure arrow, the
  folder and **Rescan** (#126). A click on the arrow, or on the folder, opens
  it and shows the repos; another closes it. **Rescan** works while it is
  collapsed and leaves it collapsed. A problem is not hidden: collapsed, the
  line also says "1 folder cannot be used", "2 folders cannot be used" or "No
  git repositories found" in the warning colour, and opening the box shows
  the details. The arrow is a button named "Show repos" or "Hide repos", with
  `aria-expanded`; collapsed, its tooltip counts the repos, "Show 4 repos".
  Open or collapsed is one choice for the whole app, not one per project, like
  the pane widths: the main process keeps it in `layout.json`
  ([`data-on-disk.md`](wiki/data-on-disk.md)), and with nothing saved the box is
  collapsed.
  It stays in place while the list scrolls under it. When the
  pane is narrow, a long path is cut at the start, so the project's own folder
  stays in sight (the full path is on hover), and the repos wrap onto more
  lines. The box takes at most 40% of the pane's height and scrolls on its own
  past that, so a project with many repos leaves room for the list. With no
  project added, it says how to add one. Under it, the issue list in the groups
  of [`issue-list.md`](wiki/issue-list.md), with its
  [label filter](wiki/label-filter.md) next to **Refresh**. Nothing in the
  pane scrolls sideways: long words, such as a URL in an error from `gh`, wrap.
  A queued issue is under **Queued** with its place in line, or with the
  blockers it waits for (#117). When Start queues an issue, its result says so
  and gives the place instead of an error (#100); "Start when unblocked" says
  when it starts: "#113 starts after #111 and #103 are closed." A blocked
  issue's two starts are under its blockers, so its title keeps the row's
  width.
- **Bottom:** a status bar with the app's name and version, "Hecaton 1.0.12",
  so you can tell which build you are running. A build of anything but a
  commit on `main`, such as a branch or a run from source with changes, shows
  `-dev` after it: "Hecaton 1.0.12-dev"
  ([`stack-and-tooling.md`](wiki/stack-and-tooling.md), #142).

**Keep awake (#114).** A coffee cup at the right end of the agent bar keeps
the Mac awake, so agents keep working while you are away and the Mac does not
doze off in the middle of a pair.

- It is a toggle button named "Keeping awake" while on and "Keep awake"
  while off (#172), drawn like an agent type's icon (#141): a square emblem the size of Generalist's, its top in line with it,
  with no Model or Effort under it. The appearance switch is under it instead
  (#163, under Light mode below). It is in the app icon's style, from the
  same parts: the purple tile and one picture, a coffee cup on a saucer, low
  in the square so the steam has room above it and does not touch the top
  of the tile, with no arms (#154). It has the same rounded corners, border
  and gold hover. Its name is under the emblem in cream: "Keeping awake"
  while on, "Keep awake" while off (#172). This replaces #141's name that
  was the same on and off. The name follows what the main process says, as
  the cup does, so it changes when `caffeinate` starts or stops, also when it
  ends by itself, and while a change runs it stays as it was. It is the
  button's accessible name, so what you see is what voice control can say
  (WCAG 2.5.3), and `aria-pressed` still says on or off: a screen reader
  hears "Keeping awake, toggle button, pressed" or "Keep awake, toggle
  button, not pressed". "Keeping awake" fits in the same square as "Keep
  awake", with the same 8 px from its edges (#165). The names and the cup's
  data are in `shared/keep-awake.ts`.
- On and off differ in shape, not only in colour (#154): on, the cup is gold
  and full, with wavy lines of steam above it, and the button has a steady
  outline in the accent colour, so on is clear without hovering; off, the cup
  is grey and empty, with no steam, and the button has its normal border.
  The grey is `--emblem-grey`, the one emblem colour not in the app icon; it
  and the gold each reach 3:1 on the tile. Off is not dimmed: the tile stays
  purple, the name stays cream, and the gold rim and glow come on hover, so
  it still reads as something you can click and does not look like
  Generalist's disabled state, grey and dim with no project. This replaces
  #141's "off in full colour", where the cup was cream on and off. While a
  change runs, the emblem dims under the turning ring and a second click does
  nothing.
- Its tooltip says "Keep this Mac awake: on" or "Keep this Mac awake: off",
  then "Closing the lid still puts it to sleep.", and why it turned off or
  could not start, if it did.
- On, the app runs `caffeinate -i -w <its process id>`; off, it stops it
  ([`keep-awake.md`](wiki/keep-awake.md)). The cup shows whether `caffeinate`
  really
  runs: if it ends by itself, the cup turns off.
- It works for the whole app, not one project, and is enabled whether or not a
  project is selected. Off by default, and kept across restarts in
  `keep-awake.json` ([`keep-awake.md`](wiki/keep-awake.md)).
- `caffeinate` exists only on macOS. Elsewhere the toggle is hidden. Windows
  support can come later through the same platform code.
- What it cannot do: a MacBook still sleeps when you close the lid, unless it
  is on power with an external display connected. That is how macOS works,
  and `caffeinate -i` does not change it, so the tooltip says so.
- Checked by hand on macOS 26.6 on 2026-12-12, on the built app: turned on,
  `pmset -g assertions` lists `pid <n>(caffeinate): PreventUserIdleSystemSleep
  named: "caffeinate command-line tool"`, "caffeinate asserting on behalf of
  Process ID <the app's>". Turned off, after a normal quit, and after
  `kill -9` of the app, the process and the assertion are gone.

**What runs where (#82).** A project's tab shows a small ring when something
runs in it, so you see which projects have work in progress without opening
each tab.

- A project runs while it has a pair that is starting or running (not merged,
  done, stopped or failed), or a chat, talk or agent started from the agent
  bar with a role (#201) that is working.
- The ring turns slowly while at least one of the project's agents is working,
  and stands still while all of them wait: for checks, for a review, for you.
  With "reduce motion" on in the system settings it never turns.
- Its text alternative and tooltip say what runs: "2 teams running, 1 agent
  working", "1 team running, all agents waiting", "1 agent working".
- The count of what needs you ([section 17](#17-notifications)) stays as it is,
  next to the ring, and stays the more noticeable of the two: a filled red pill
  with a number against a small grey ring with none, so they differ in shape,
  not only in colour.
- The main process works it out for every project, not only the selected one,
  from the same agents views as what needs you, whenever those change and
  every few seconds. A pure `projectActivity` decides: a project's agents view
  in, the tab's state out. The window only draws it.

**Badges tell the truth (#88).** A pair agent's badge comes from its session
first and its last report second, by the pure `describePair`:

- A permission prompt wins. A stopped or gone session says so.
- A session that is busy is "working", whatever it last reported. A question or
  failure it reported still holds the pair (its phase, and auto-merge) while
  the session finishes its turn. A question with the taskmaster holds
  auto-merge without needing you (#213).
- After the app has delivered a hand-off to an agent, it no longer says it is
  "waiting for" the other until it reports again: an approved worker that read
  the verdict and stopped is "idle".

**Badges once approved (#89).** After an approval of the current head commit,
the agents' badges say where the pair stands on its way to a merge instead of
"waiting for" each other, and the strip under the terminal says the same words
next to the issue number:

| State of the pair | Badge |
| --- | --- |
| Approved, a gate it has on still closed | "approved", and what it waits for: "approved, waiting for checks", "approved, waiting for #12", "approved, waiting for main" |
| Approved, every gate it has on open, auto-merge off | "ready to merge" |
| The app is merging | "merging" |
| Merged | "merged" until it is cleaned up, then the pair moves to Done |

- The pair is approved when its log says so (the latest verdict approves, with
  no push reported since) and its Approved gate is open on the head commit, or
  the project has that gate off (#197). A gate the project has off is never
  waited for, so with Approved off an approved pair still reaches "ready to
  merge". A
  new push or a "changes requested" verdict puts the badges back to their
  usual wording at once, before the gates are read again.
- "Waiting for" names each closed gate: "checks" for the Checks gate, whether
  checks run or failed, the pull request conflicts or is a draft; "conflicts"
  for the Conflicts gate that stands in for it when Checks is off (#197); the open
  "Blocked by" issues, by number in the pair's own repo and as
  `owner/name#<n>` in another; the default branch for Main healthy. Several are
  listed together: "approved, waiting for checks and main".
- The app is merging while the Merge button's merge or auto-merge runs, and
  whenever auto-merge is on and every gate is open, since it merges on its
  next run. Never for a team whose approval is your click on Merge (#197),
  which the app does not merge by itself. A pair with auto-merge on that needs you for something else is
  not merged automatically, so it says "ready to merge".
- "Ready to merge" waits for your click on Merge, so it needs you
  ([section 17](#17-notifications)).
- Only a badge that would say "waiting for" or "idle" changes. An agent at
  work, on a permission prompt, stopped or gone says so, as above.
- The pure `describePair` decides, from the log, the sessions, the merge gates,
  the Auto-merge switch and whether a merge is under way. Each closed gate
  carries what it waits for, from `computeGates`.

**Badges of a team with no review step (#198).** A team with no agent at
`review`, such as the worker alone, is never "in review", "approved" or
"waiting for reviewer", and its strip shows no round. Its words, in the badges
and in the strip next to the issue number:

| State of the pair | Badge |
| --- | --- |
| Before the pull request | "implementing", and the worker's own badge as usual, such as "working" |
| Pull request reported, a gate it has on still closed | "waiting for", and the closed gates as above: "waiting for checks", "waiting for checks and main" |
| Pull request reported, the gates not read yet | "waiting to merge" in the strip, "waiting" on the worker |
| Every gate it has on open, and auto-merge off or not offered | "ready to merge" |
| The app is merging | "merging" |
| Merged | "merged" until it is cleaned up |

- With the Approved gate on, your click on Merge is the approval
  ([`approval.md`](wiki/approval.md)): the Approved gate is open, and it
  reaches "ready to merge", which needs you and notifies you as for an
  approved pair ([section 17](#17-notifications)). Auto-merge is not offered,
  so it never says "merging" by itself.
- With the Approved gate off and auto-merge on, it goes from "waiting for" to
  "merging" by itself once every gate it has on is open.
- As for an approved pair, only a badge that would say "waiting" or "idle"
  changes: a worker at work says "working".
- `describePair` reads the step of each agent: a team with none at `review`
  has no review step. An agent at review waits for the role that pushed the
  head last, the worker or the librarian (#217), or else the roles at build,
  and the others for the roles at review.

**Badges with the after step (#217).** While the after step holds the merge
([`merge-gates.md`](wiki/merge-gates.md)), the badges and the strip wait for the
librarian
by its role, after any closed gate: "approved, waiting for librarian",
"approved, waiting for checks and librarian", or "waiting for librarian" in a
team with no review step. Never "ready to merge" or "merging" while it holds.
Before it starts, the librarian has no session, so it is not listed. Working
on the wiki it says "working", after `nothing-to-file` "idle", and after its
push "waiting for reviewer", with the pair "in review" again and the round
unchanged. In a team led by a taskmaster they wait for the taskmaster by its
role until the librarian is started (#219): "approved, waiting for
taskmaster"; after a skip, the gates alone decide.

**Badges of a led team (#211).** The taskmaster's badge says "working"
while it decides and "idle" at rest, and "needs you", "failed", "stopped" or
"session gone" as any agent's. It never says "waiting for": it waits for
nobody, so its own `waiting` shows as "idle", and the wordings of an
approved pair, of the after step and of a planning round leave it out. A
request of its closes a question or a failure it reported before. Once the
before step is settled, a failed or gone taskmaster shows on its own badge
only: the strip and auto-merge go on as if it were idle
([section 11](#11-pair-lifecycle)). `describePair` decides, with the same
`nextBeforeStep` as `decideTeam`.

**Badges of a question in a led team (#213).** An agent whose question went
to the taskmaster says "asked the taskmaster", named by the role at `lead`,
also while a librarian the taskmaster asked works on it (#220), and the team
does not need you; once the answer's line is delivered it is
"idle" until it reports again. One whose question went to planning says
"waiting for planner". One whose question came to you, passed on or after
the wait, says "needs you". The taskmaster that passed questions on says
"passed to you" until they are closed, and then "idle". `describePair`
reads where each question stands from `teamQuestions`
([section 11](#11-pair-lifecycle)).

**The issue view (#85).** Selecting an issue in the list
([`issue-list.md`](wiki/issue-list.md)) shows it in the middle instead of a
terminal. It is for reading: the description is enough, and everything else
stays one link away on GitHub.

- It shows the number and title, the repo when the project has several, the
  labels, the group (Running, Ready, Blocked, Has open PR) with the blockers
  and the pull request if any, and the description.
- The description is drawn from GitHub-flavoured Markdown: headings, lists,
  task lists (shown, not clickable), tables, code blocks, quotes and links. It
  is text from GitHub and is not trusted
  ([`security.md`](wiki/security.md)).
- Actions: the same **Start**, or **Start anyway** and **Start when unblocked**
  with why it cannot be used, as in the list, **Talk about it** (#123), or
  **Clarify** in its place (#206, below), **Open on GitHub**, which opens the
  system browser like every other link, and **Close**, which goes back to the
  terminal shown before.
- **Clarify** (#206) takes the place of **Talk about it** on an open issue in
  a project with a role at the before step on (the planner). One click starts
  a team of one planner on the issue ([section 11](#11-pair-lifecycle)), and
  its planner is selected, so its terminal shows in place of the issue. The
  same button is on the rows under Ready, Blocked and Has open PR
  ([`issue-list.md`](wiki/issue-list.md)). In the view it stays, disabled,
  while a team works on the issue or it is queued, with why under the
  actions: "Clarify: A team is working on this issue." or "Clarify: This
  issue is queued. Remove it from the queue first." A refused click says why
  where a refused Start does. With the planner off, **Talk about it** is as
  before, and talks already started stay in the agents pane.
- **Talk about it** is there for an open issue in any group. One click starts a
  talk ([section 9](#9-sessions)): an agent that has read the issue and talks
  it through with you, to refine it, split it, find out what is needed from
  you on a `needs:jacob` issue, or just discuss it. It starts in the project's
  base folder and is selected, so its terminal shows in place of the issue, as
  after a start from the agent bar. While it starts the button is busy and a
  second click does nothing; a failed start is said in the agents pane, as for
  the agent bar.
  Once the issue has a talk that is not removed, the button reads **Open
  talk** and selects that talk instead, also once the issue is closed or no
  longer listed; a stopped one then shows its **Restart**, as stopped chats
  do. The window only asks; the main process decides whether to start one or
  open the one there is. Selecting the issue in the list still shows the
  issue, not the talk.
- Selecting an agent, a development terminal, or a notification for an agent
  shows its terminal again. Terminals keep running and keep their output while
  an issue is shown: they stay in the page, hidden.
- The selection is per project. It is kept while the app runs, not across
  restarts.
- So is what is selected in the middle instead (#189): an agent, the trust
  terminal or a development terminal. Switching to a project shows what was
  selected there last, and a project not visited yet shows nothing selected.
  Selecting in one project changes nothing in another: a chat that finishes
  starting after a switch is selected in the project it was started in, and a
  clicked notification selects its agent in its own project. Within a
  project, showing a terminal still closes the issue view. An agent restarted
  on another model is still followed to its new session; a selected agent or
  development terminal that is gone shows nothing selected. With no project,
  a development terminal can still be selected; the window keeps that one
  apart from every project's. The pure `withChoice` sets or clears one
  project's choice and leaves the others, for both selections.
- Comments, reactions, the timeline and editing the issue are left out, and so
  is turning `#12` in the text into a link inside the app.

**Pane widths.** The agents pane and the issue list are made wider or narrower
by dragging their inner edge (#75). The terminal takes what is left.

- Each side pane has a minimum width (agents 180 px, issues 220 px), and the
  terminal keeps at least 320 px. The defaults (240 px and 320 px) fit next to
  it at the window's smallest width.
- When the window is too narrow for the chosen widths, both side panes give up
  width in proportion to how far each is above its minimum, for as long as that
  lasts. The chosen widths come back when there is room. A pure
  `shownPaneWidths` decides: chosen widths and window width in, shown widths
  out.
- A drag chooses what you see: the dragged pane follows the pointer, within its
  limits, and the other pane keeps the width it is shown at. Only in a window
  too narrow for the chosen widths does that differ from its chosen width.
- Double-clicking a handle sets that pane back to its default width. The other
  pane keeps its width.
- The handles are separators that take keyboard focus. The arrow keys move
  them 16 px at a time, 64 px with Shift; Home and End give the pane its
  smallest and its largest width.
- The widths are one layout for the whole app, not one per project. The main
  process keeps them in `layout.json`; the window does not keep them in its own
  storage.
- The terminal refits when a pane's width changes, as it does when the window
  is resized, but not on every pointer move: it waits until the drag ends, or
  the key is released, so the program in it gets one resize per drag.

**A terminal shown again (#188).** A hidden terminal keeps its output, and its
scrollbar works again when it is shown.

- A hidden terminal is not fitted. It fits its pane once xterm sees it on
  screen again, not before: xterm draws nothing while a terminal is off screen
  and takes a size it gets meanwhile only later.
- Then its scrollbar is brought up to date: as tall as the screen, as long as
  the output, the thumb on the lines the view shows. The view stays where it
  was. A terminal that followed its output still follows it, with the thumb at
  the bottom.
- This also covers a new xterm sized while hidden, as the window makes for a
  project's terminals when the project is selected again.
- xterm 6.0.0 does not update its scrollbar after a hidden terminal is resized:
  the thumb kept the old height and sat at the top, and dragging it did not
  scroll. It has no public way to do it, so `syncScrollbar` in
  `terminals/registry.ts` reaches into xterm, and does nothing if that changes.
  The e2e test `scrollbar.spec.ts` would then fail.
- This scrollbar only matters for output outside the alternate screen, such as
  a development terminal's. `claude attach` draws on the alternate screen,
  which has no scrollback, and takes the mouse wheel
  ([`claude-code-terminal.md`](wiki/claude-code-terminal.md)). So a session's
  terminal has no scrollbar, and the wheel scrolls Claude Code's own view.
- The chat in `scrollbar.spec.ts` runs the fake `claude`, whose `attach`
  prints plain lines and never switches screens, so it has a scrollbar that a
  real session's terminal does not.

**Shift+Enter starts a new line (#147).** In every terminal in the app,
Shift+Enter starts a new line in Claude Code's prompt, as it does in a shell
such as fish, and Enter sends the message. xterm sends a plain carriage return
for both, so the terminal sends ESC and a carriage return (`\x1b\r`) for
Shift+Enter instead, what Option+Enter sends where Option is Meta. Claude Code
reads that as a new line ([`claude-code-terminal.md`](wiki/claude-code-terminal.md)),
and so do fish and zsh.

- Only Shift+Enter with no other key held changes. Enter, Ctrl+Enter,
  Option+Enter, Cmd+Enter and every other key send what xterm sends.
- It is your keystroke, sent as you type it. The rule that the app types into a
  session only when it is idle is about text the app writes itself, so it does
  not apply.
- A pure `terminalKeyAction` decides, from the key event's key, modifiers and
  type: the keydown sends the new line, and xterm sends nothing for that key,
  so no carriage return follows on the keypress.

**Usage bar.** Next to the settings button, two bars show how much of the
subscription's limits is used, like claude.ai's usage page: **Session** (the
five-hour window) and **Week**, each with its percent, its reset time
("resets at 19:00", "resets Monday 12:00") and a tick for how far through the
window the clock is, so it is plain whether use runs ahead of it.

- Every session the app starts gets the status line command
  (`out/cli/statusline.cjs`) through `--settings` on the command line; your own
  settings files are not touched. Claude Code pipes the session's state to it,
  and it keeps only the `rate_limits` and the model the session runs in
  `usage/<session-id>.json`, atomically, and prints one short line.
- The limits belong to the account, so the newest snapshot from any session
  wins. A pure `usageView` turns it into the bars: no data yet ("Usage shows
  once a session has answered."), figures more than five minutes old ("as of
  14:32"), a window whose reset time has passed (shown as reset, not its old
  figure), and a window missing from the data.
- No token or credential is read or stored, and the usage endpoint behind
  Claude Code's `/usage` is not called: the status line JSON is the only source.
  There is no per-model or "Claude Code" bar, since that data is not available.

**When the issue list is fetched.** The selected project's list is fetched when
it is selected, every 60 seconds **while the window is focused**, and when the
window comes back into focus (at least 15 seconds after the last fetch). While
the window is not focused, the selected project is treated like any project in
the background: its list is fetched once a minute only if it has a running
pair, so its Blockers gate and auto-merge do not stall; otherwise not until the
window is focused again. A pure `issueRefreshDue` decides. Decided by Jacob on
2026-12-12 (#63).

**Contrast and selection (#83).** The window has higher contrast, in dark and
in light mode (#157, below), and what is selected can be picked out at a
glance. Asked for by Jacob during the beta check, when four project tabs made
the selected one hard to find.

- Every colour in the stylesheet is a variable in its `:root` rule, with its
  light value in the light block after it, and the rules only use the
  variables. The label colours (#125, below) are not in the
  stylesheet but in `theme/labels.ts`. The terminal draws its own colours, which
  belong to the program running in it; the terminal pane's background (`--bg`)
  is the terminal's own background, so there is no seam around it.
- Text, including muted text, labels, badges and placeholder text, reaches at
  least 4.5:1 against every background it is drawn on: the window, the panes,
  the bars, the strip behind the project tabs (#182) and the selection. Text on a filled shape of its own, such as the red
  count of what needs you, reaches 4.5:1 against its fill.
- Lines that separate panes or outline a control (buttons, inputs, tabs, label
  chips and badges), and the drag handles, reach at least 3:1 against every
  background. A badge or notice in colour is outlined in its own colour. Lines
  that only space rows apart inside a list (`--border-quiet`) stay quiet, so
  they do not compete with the selection.
- The keyboard focus ring is a 2 px outline in the accent colour, at least 3:1.
- Wherever one item of several is selected (project tabs, terminal tabs, the
  agent in the agents pane, the issue in the list), the selected one has its own
  background, at least 1.3:1 against the backgrounds around it (it was 1.1:1 to
  1.25:1 before), full-strength text, and a shape that marks it, so it does not
  depend on telling colours apart. For terminal tabs and rows the shape is an
  accent line 2 px wide along one edge: the bottom of a terminal tab, the left
  of a row. For project tabs it is the folder (#182): the raised, outlined tab
  that opens into the agent bar while the strip's line runs under every other
  tab. Its background is the agent bar's, `--bg-bar`, at least 1.3:1 against
  the strip, and project tabs have no accent line.
- The project tabs' colours are checked as a set (`PROJECT_TAB_RULES` in
  `theme/palette.ts`, #182): the selected tab against the strip at 1.3:1, its
  outline and the lines between tabs against the strip at 3:1, and the names
  at 4.5:1 on the strip, on a tab under the pointer and on the selected tab.
  The strip, `--bg-strip`, is darker than the agent bar in both modes, as
  Chrome's is. In dark mode the bars, `--bg-bar`, became a little lighter
  than the window for this (`#24272e`, they were the darkest colour), so the
  strip could be darker than them, and the selection, `--bg-selected`, and
  `--border` became a little lighter to keep their limits against the bars.
  The usage bar's track, on the strip, has the agent bar's colour.
- Tabs and agents that are not selected have quieter text. In the issue list
  the other titles turn quieter only while an issue is shown, since the list is
  also read on its own.
- The pure `contrastRatio` (WCAG 2) and the limits are in
  `src/renderer/src/theme/`. A unit test reads `styles.css` itself, checks every
  pair against its limit, finds any colour written outside a variable, and fails
  if `--border` or `--text-muted` is set back to its value from before #83.

**Light mode (#157).** The window is light or dark. By default it follows the
Mac: light when macOS is set to Light, dark when it is set to Dark, and it
switches at once when macOS does, also with Auto.

- **View > Appearance** overrides that for the whole app, with three radio
  items: **System**, the default, **Light** and **Dark**. The choice is kept
  across a restart in `appearance.json`
  ([`data-on-disk.md`](wiki/data-on-disk.md)). It is
  not per project.
- **The appearance switch (#163)** sets the same choice from the window, so it
  is not missed in the menu bar. It is under Keep awake at the right end of
  the agent bar: a three-position switch, a track with a knob that sits
  **left for Light, in the middle for System, and right for Dark**. A small
  sun at the track's left end, a computer screen on a stand in its middle
  (#171) and a moon at its right end say which place is which. It is as wide
  as the Keep awake square and sits where Generalist's Model row is, 8 px
  below the square and 18 px tall, so the bar does not grow. Where Keep awake
  is hidden (not macOS) the switch is shown in the same place.
  - A click on the left, middle or right third of the track moves the knob
    there. The knob slides there in 120 ms, or jumps with reduced motion.
  - For the keyboard and screen readers it is a slider named "Appearance"
    with three steps, whose value is said as "Light", "System" or "Dark".
    Left and Right move it one step (Down and Up too, as for any slider), and
    Home and End go to Light and Dark. Its tooltip names the position, and
    for System says it follows the system's own setting.
  - The three icons are drawn alike: inline SVG in a 12 by 12 viewBox, 10 px
    on the track, level with each other, the sun and moon at the ends and
    the computer exactly in the middle, each where the knob sits for it. The
    computer is a screen outline with a short stand and base, with the sun's
    line width and round ends and nothing inside the screen, so it reads at
    this size.
  - The knob is filled, in `--text`, in all three places, and the sun,
    computer or moon it sits on is drawn on it in `--bg`. Before #171 the
    middle knob was half filled and half hollow, so System was not mistaken
    for a switch stuck halfway; the computer on it says that now. The track is
    drawn like a field: `--bg` inside a `--border` line, with the bar's gold
    rim on hover. The knob and the three icons (`--text-muted`) reach 3:1 on
    the track and the bar, and the window's focus ring shows around the
    track, in both modes (`APPEARANCE_SWITCH` in `theme/palette.ts`).
  - **The switch and View > Appearance are one choice** and always agree. The
    main process keeps it: the switch shows the choice the main process sends
    (`appearance.changed`) and sends back what you click (`appearance.set`).
    A choice in either is applied at once, everywhere, and then saved: the
    main process sets `nativeTheme.themeSource`, checks the menu's item and
    tells the switch, before it writes `appearance.json`.
- The menu bar is Electron's own menus, built from their roles, so copy, paste,
  reload and the other defaults stay: the app menu on macOS, File, Edit, View
  with Appearance at its end, and Window. Electron's Help menu, which links to
  Electron's website, is left out. The pure `appMenuTemplate` gives the menu as
  data.
- The main process keeps the choice and sets `nativeTheme.themeSource` to
  `system`, `light` or `dark`, before the window is made, so it opens as
  chosen. That sets what `prefers-color-scheme` says in the window, and what
  the native title bar and the menus are drawn in. The window holds no state
  for it: the light values are a `@media (prefers-color-scheme: light)` block
  over `:root` in `styles.css`, and `color-scheme` follows, so scrollbars, form
  fields and native controls match.
- Switching never reloads the window, restarts a terminal or loses scrollback.
  Only the colours change.
- Every colour variable has a light value, designed to the limits above: 4.5:1
  for text, 3:1 for lines, 1.3:1 for the selection. `palette.test.ts` checks
  both modes against them, and that no variable is left without a light value.
- **Terminals** have a light theme: a white background, which is the light
  `--bg`, dark text and cursor, the window's selection colour, and all 16 ANSI
  colours, each chosen to reach 4.5:1 on white, which xterm's yellow and white
  do not. An open terminal switches at once, on a change of
  `matchMedia('(prefers-color-scheme: light)')`. The themes are data in
  `theme/terminal.ts`, checked by `terminal.test.ts`. Dark mode keeps xterm's
  own colours, as before.
- **Label pills** keep their fills. Their black or white text is chosen against
  the fill, so they need no change.
- **Emblems** keep their colours in both modes: the app icon's purple tile,
  cream, gold and purple ink, and the grey of the keep-awake cup when it is off
  (`--emblem-grey`, #154). So does the ring that turns on the tile while an
  agent starts. Only their border follows the window's, and their rim on hover,
  which is a deeper gold in light mode so it reaches 3:1 on the light bar.
- **Claude Code's own colours.** What Claude Code prints in a terminal is
  coloured by your Claude Code theme (`/theme`), which the app does not change.
  A dark Claude Code theme on the light terminal leaves inline code, paths and
  parts of its menus pale blue or yellow on white, which is hard to read, and
  its Auto (match terminal) theme does not follow the app's terminal through
  `claude attach` ([`claude-code-terminal.md`](wiki/claude-code-terminal.md)). So for
  light mode you switch Claude Code to its light theme: `/theme`, then Light
  mode, or Light mode (colorblind-friendly). That setting is Claude Code's own
  and holds for all its sessions, also in other terminals.

**Label colours (#125).** Each label is a pill filled in its colour, so an
issue's labels can be told apart at a glance: in the issue list, the issue view,
and the label filter, both its list of labels and the chips of the active
filter. Labels with a meaning get a fixed colour, every other label one from a
palette. The colours are from ColorBrewer's 12-class Paired.

Labels are matched on their name, ignoring case. The first row that matches
wins.

| Meaning | Labels | Colour |
| --- | --- | --- |
| Bug | `bug`, or `bug` after `type:`, `kind:`, `type/` or `kind/` (`type:bug`) | red `#e31a1c` |
| Blocked | `blocked`, or `blocked` after any `something:` or `something/` (`status:blocked`) | orange `#ff7f00` |
| Waiting on a person | starts with `needs:`, `needs/` or `needs-` (`needs:jacob`) | yellow `#ffff99` |
| High priority | `p0`, `p1`, or `priority` or `prio`, then `:`, `/`, `-` or `: `, then `critical`, `urgent`, `highest`, `high` or `must` | light red `#fb9a99` |
| Medium priority | `p2`, or that prefix then `medium`, `normal` or `should` | light orange `#fdbf6f` |
| Low priority | `p3`, or that prefix then `low`, `lowest`, `nice` or `could` | the grey outlined pill |

- Every other label gets one of the Paired colours the table does not use:
  `#a6cee3`, `#1f78b4`, `#b2df8a`, `#33a02c`, `#cab2d6`, `#6a3d9a`, `#b15928`.
  The warm colours are kept for the table, so a red pill always means a bug and
  an orange one always means blocked.
- Which one comes from a hash (32-bit FNV-1a) of the name in lower case, so a
  label has the same colour in the list, the issue view and the filter, in
  every project and after a restart, whatever other labels there are. Two
  labels can share a colour.
- The text is black or white, whichever reads better on the fill. Every colour
  reaches at least 4.5:1 with its text.
- The pill keeps the shape, size and padding it had; only the colours change. A
  chip of the active filter keeps its outline and its "only" or "hide", and
  holds the label's pill, so a hidden label's chip still shows that it hides.
  The repo name and the pull request link next to the labels are not labels and
  stay as they were.
- GitHub's own label colours are not used. They are set per repo, most are
  GitHub's defaults, and many do not read on the window's dark background.
  Choosing your own colours is left out.
- The pure `labelColour` decides: a label name in, a fill and a text colour
  out, or none for the grey pill. The table and the palette are plain data in
  `src/renderer/src/theme/labels.ts`, so a colour is changed in one line, and
  the pill gets its colours from there. `labels.test.ts` checks every colour
  against its text with `contrastRatio`.

All text in the app is English.

## 17. Notifications

A system notification, a dock badge count and a badge on the project tab and
agent are raised when:

- an agent reports `needs-you` (the notification shows the question). In a
  team led by a taskmaster, a question that goes to the taskmaster raises
  none of these while it is with it (#213); it is raised when the question
  comes to you: passed on, after the wait, or because the taskmaster cannot
  act ([section 11](#11-pair-lifecycle))
- a session is waiting on a permission prompt
- a pair hits the round limit or the checks limit, fails, or its session
  vanishes. With a role at `before` on, the round limit is a planning round
  instead (#207): no round-limit notification, and the planner's questions
  are notified as any agent's
- a pair is stuck ([section 11](#11-pair-lifecycle)), or the default branch's
  failed run holds pairs back (once per failed run, for the project)
- a team's taskmaster stays silent at its decision for five minutes (#212,
  [section 11](#11-pair-lifecycle))
- a pair is ready to merge: approved, or in a team with no review step
  (#198), every gate the project has on open, and auto-merge off or not
  offered, so it waits for your click on Merge (#89). For a team with no
  review step it says "Nobody reviews PR #12, and every merge gate is open.
  Press Merge to merge it."
- a queued pair could not start when its turn came (#100), or a pair waiting
  for its blockers left the queue because one of them has no pair working on
  it any more (#117)

Clicking a notification focuses the app on that agent's terminal. An item
about a team as a whole, such as a stuck team, a round limit or a team ready
to merge, opens its agent at build, the worker, also when a taskmaster or a
planner is listed above it (#211). The pure `workSession` finds it by its
step, and falls back to the team's first agent. A silent taskmaster's item
(#212) opens the taskmaster's terminal instead: you talk to it.

What needs you is worked out across all projects from the same agents views the
window gets, by a pure function, every few seconds and whenever sessions or
reports change:

- a pair agent that reported `needs-you`, failed, is on a permission prompt,
  or whose session is gone (only once the session list has loaded, see
  [section 11](#11-pair-lifecycle)). A planner in a team that clarifies its
  issue (#206) is one: its question is notified as "#12 Title: Planner
  asks", with the count on the project tab and its mark, and the app types
  nothing into it. A done team needs nothing more
- a question of a led team only once it comes to you (#213), one item per
  question, on the agent that asked, whose terminal a click opens. Passed
  on, it is "#12 Mirror figure: Worker asks, passed on by the taskmaster",
  with the question and under it "Taskmaster: <its note>"; after the wait,
  "#12 Mirror figure: Worker asks", with the question and under it "The
  taskmaster did not answer."; when the taskmaster cannot act, as any
  question. The taskmaster that passed it on has no item of its own
- one of your chats on a permission prompt
- a pair at the round limit or the checks limit, whose review token file is
  missing, whose reviewer or planning round could not be started, or whose
  hand-off or planning round waits for a stopped session. A planning round
  (#207) is not the round limit: it needs you only when its planner asks
- a stuck pair, on its worker
- a led team whose taskmaster stays silent at its decision, the attention
  `lead-silent` (#212), on its taskmaster: one item, `listNeeds` in
  `src/main/notifications/needs.ts`, of the kind `lead-silent`. A failed
  agent of a led team needs you as before, and its taskmaster is woken too
- a pair that is ready to merge ([section 16](#16-the-window)), on its worker.
  A new push ends it; ready again later, it is a new item
- a failed run on a repo's default branch that holds a stuck pair back: one
  item for the project per failed run, on no agent, however many pairs it holds
- a queued pair that left the queue without starting (#100), on no agent, with
  the reason; also a waiting pair that left it (#117), with the blocker it
  waited for. Remove, or starting the issue again, resolves it

A pull request that GitHub has not confirmed yet is not listed: the app checks
it again by itself.

Each item is notified once, when it appears. It stays open, with no new
notification, until it is resolved. If the same thing happens again later, that
is a new item, and so is a second question from the same agent. A question's
item is keyed by when it was asked, not by its text, so one that comes to you
later is notified once (#213). The Dock badge
is the number of open items. Each project tab shows its own count, and each
agent that needs you has a mark.

## 18. Security

Moved to [`docs/wiki/security.md`](wiki/security.md).

## 19. Testing

Moved to four pages of the wiki: [`testing.md`](wiki/testing.md),
[`test-helpers.md`](wiki/test-helpers.md),
[`end-to-end-tests.md`](wiki/end-to-end-tests.md) and
[`measuring-the-window.md`](wiki/measuring-the-window.md).

## 20. Stack and tooling

Moved to [`docs/wiki/stack-and-tooling.md`](wiki/stack-and-tooling.md).

## 21. After the beta

What is not built yet is in the issues labelled
[`idea`](https://github.com/fredsoe-io/hecaton/issues?q=label%3Aidea).

## 22. The roles round

Decided with Jacob on 2026-12-14, in the second design talk. This section says
what is to be built: a team of five roles for an issue, led by a taskmaster.
Sections 6 to 17 describe what the app does today. Each issue of the round
changes them when it changes the app, and this section stays as the overview.
The decisions and their reasons are rows 25 to 43 in
[`docs/wiki/decisions.md`](wiki/decisions.md).

### The five roles

| Role | Step | The job | Changes files | Approval counts |
| --- | --- | --- | --- | --- |
| Taskmaster | leads | Reads the issue, decides which steps run, takes the team's questions. | no | no |
| Planner | before | Asks you until the issue is clear and writes the answer into the issue. From the agent bar: turns an idea into issues. | no (it edits issues) | no |
| Worker | build | Implements the issue in the project's own style and opens the pull request. | yes | no |
| Reviewer | review | Reviews the pull request against the issue and against good practice, and gives a verdict. | no | yes |
| Librarian | after | Keeps the wiki. Files what the issue taught. | the wiki and the docs | no |

The worker is the one role every project has (decision 28). The others are
switched on per project. A new project has the worker and the reviewer on,
which is the pair the app runs today.

### The path

An issue's path is a fixed order of steps:

```
before (planner) -> build (worker) -> review (reviewer) -> after (librarian) -> merge
```

- A role file names its step with the fact `step`: `lead`, `before`,
  `build`, `review` or `after` ([section 13](#13-roles), #194). A role with no
  step is started from the agent bar only. The controller reads the fact and
  never a role's name, as before.
- **Build** always runs. **Review** runs when the project has a role at that
  step on, and no agent can skip it. **Before** and **after** are optional: the
  taskmaster decides per issue.
- **With a taskmaster** (the project has a role at `lead` on): Start starts the
  taskmaster. It decides whether the issue is planned first, the app runs the
  steps, and it can send the issue back to an earlier step
  ([below](#the-taskmaster)).
- **Without a taskmaster:** Start runs build, then review and after when the
  project has them on. Nobody judges whether the issue is clear, so the before
  step never runs by itself: you use **Clarify** on the issue first
  ([below](#the-planner)). Questions come to you, as today.
- **The routine hand-offs stay with the app** (decision 25): pull request
  opened, new commits, verdict, failed checks, conflict. Worker and reviewer
  talk through the pull request.
- **The round limit.** After `maxRounds` rounds of requested changes the issue
  goes back to the before step: a planning round with you. When the planner is
  done, the worker is told to read the issue again and the count starts over
  (decision 33). In a project with the planner off, the pair stops and asks
  you, as today.

### The taskmaster

One per issue, started by Start in the project's base folder. It changes no
files, never approves and never merges.

**It is woken for decisions only.** The app types a fixed line to it:

- at the start: read the issue and decide whether it is planned first
- when an agent of its team has a question
- when the pull request is approved and signed off: decide whether the
  librarian runs
- when an agent of its team failed

It is not woken for the routine hand-offs. When it is woken it reads where the
issue stands with a **status command**: read-only, it prints the team's
agents and their states, the events so far, the pull request and the gates.

**It acts through a request command**, built and run like the report command
([section 12](#12-event-log-and-the-report-command)). A request is a line in
the event log that the app checks and then carries out (decision 24):

| Request | What the app does |
| --- | --- |
| start a step | Starts that step's role, or brings its agent back. Going back to `before` while the worker waits is how a question becomes a planning round. |
| skip a step | Moves on without the before or the after step. |
| answer an agent | Saves the answer as a message file and tells that agent to read it ([below](#questions)). |
| ask a librarian | Starts a read-only librarian with the question, and brings its answer back as a message file. |

Passing a question to you is the report it already has: `needs-you`.

**What the app refuses:** a step the project has off, skipping build or
review, a second agent of a role that already runs in the team, anything about
another issue, and a merge, which is never a request. The exact command lines
are settled in their issues.

Starting and skipping a step are built (#208): the request command and its
two answers are in [section 12](#12-event-log-and-the-report-command), the
rules and what the app does in "Requests" in
[section 11](#11-pair-lifecycle), the "sent back to you" line and the allowed
tool in [section 9](#9-sessions), the `{{request}}` value in
[section 13](#13-roles), and the team's folder in
[`data-on-disk.md`](wiki/data-on-disk.md). Answering an agent is built too
(#209): the
`answer` request in section 12, its two rules and how it is delivered in
"Answers" in section 11, the answer line and the rule to read the messages
folder in section 9, the message files in
[`data-on-disk.md`](wiki/data-on-disk.md), and the `{{messages}}`
value and the step for the line in section 13. The taskmaster itself is
built (#211): its session and its two first prompts in
[section 9](#9-sessions); Start with it, the before decision, the worker
waiting for it and the skip with no planner on in "Built for teams" and
"Requests" in [section 11](#11-pair-lifecycle); `build-step-started` in
[section 12](#12-event-log-and-the-report-command); the role, its brief, its
values and its skill in [section 13](#13-roles); and the pane in path
order, its badge and "deciding" in [section 16](#16-the-window). Being woken
when an agent fails, going back to planning later and the silent taskmaster
are built (#212): the failed line, going back to planning with a round the
taskmaster began, and the silent taskmaster in "Built for teams" and "A
planning round the taskmaster began" in [section 11](#11-pair-lifecycle);
the brief's steps 6 and 7 and the skill's "Going back later" in
[section 13](#13-roles); "planning" in [section 16](#16-the-window); and
the `lead-silent` need, which opens the taskmaster's terminal, in
[section 17](#17-notifications). The team's questions are built (#213):
where a question goes, the line, the three moves, how it still reaches you
and `teamQuestions` in "Built for teams" in [section 11](#11-pair-lifecycle),
with the question line among the hand-offs of step 3; how a passed-on
question is read from the log, and "Open questions" in the status command,
in [section 12](#12-event-log-and-the-report-command); `{{whoAnswers}}`, the
brief's step 8 and the skill's "Questions from your team" in
[section 13](#13-roles); the badges, the strip and the Questions list in
[section 16](#16-the-window); what still notifies you in
[section 17](#17-notifications); and the code in
[`questions.md`](wiki/questions.md). Deciding whether the librarian runs is
built (#219): the line, the five minutes and `afterStepCall` in "Built for
teams" in [section 11](#11-pair-lifecycle), with the line among the
hand-offs of step 3; skipping `after` and its three rules in "Requests" in
section 11; `after-step-started` with `undecided`, and how the history shows
it and the line, in [section 12](#12-event-log-and-the-report-command); the
brief's step 9, the skill's "Filing what the issue taught" and the
librarian's `{{answers}}` in [section 13](#13-roles); and "Waiting for the
taskmaster." in [section 16](#16-the-window) and
[`merge-gates.md`](wiki/merge-gates.md). Asking a librarian is built
(#220): the request, its refusals, the exception for the librarian's one
answer, its message files and its stop in "A question for a librarian" in
section 11; `ask-librarian` and `agent-stopped` in section 12; the
taskmaster's fourth move and step 10, and the question librarian's brief, in
section 13; "with a librarian" in section 16; and the code in
[`asking-a-librarian.md`](wiki/asking-a-librarian.md).

The status command is built (#210): the command and what it prints are in
[section 12](#12-event-log-and-the-report-command), the team's status file
and when the app writes it in [`status-command.md`](wiki/status-command.md), the
allowed tool
in [section 9](#9-sessions), and the `{{status}}` value in
[section 13](#13-roles).

**When it plans (decision 34).** It sends the issue to the planner when it
would have to guess what you want, and not when something can only be looked
up:

- Plan: the issue holds an open choice ("either A or B"), is too big for one
  pull request in one repo (the planner splits it), contradicts the wiki or
  this design, or is too vague to tell what the problem is.
- Do not plan: only the how is missing, such as where the code is or which
  pattern to follow. That is the worker's job, with the wiki. A problem that is
  described clearly is enough, even with no stated "done".
- A small gap with one obvious answer: it starts the worker and writes its
  assumption as a comment on the issue, where you can see it and object.
- An issue labelled `needs:jacob` is always planned first.

Planning is meant to be rare: it catches an issue that drifted or was written
too vaguely. The rule is tuned after it has been used.

**What it does not decide (decision 35):** models, effort and the checkout.
The project's settings hold for every agent of the team.

**A team never waits for its taskmaster without end.** When it stays silent at
the start, the team needs you after five minutes. When it stays silent about
a question for five minutes, or cannot act, the question comes to you
(#213). When it stays silent about the librarian, or cannot act, the
librarian runs.

### Questions

An agent's brief tells it to look in the wiki first. What it cannot find it
asks with the report it has today, `needs-you` with a one-line question.

- **In a team with a taskmaster** the question goes to the taskmaster, not to
  you. It has four moves: answer it itself, ask a librarian and pass the
  answer on, bring in the planner, or pass it to you with a note on why it
  could not answer. Built in #213, and asking a librarian in #220:
  "Built for teams" and "A question for a librarian" in
  [section 11](#11-pair-lifecycle). The planner's and
  the taskmaster's own questions come to you.
- **Without a taskmaster** it comes to you, as today.
- **An answer is a message file** in the team's folder. The app types a fixed
  line into the agent that asked, such as "The taskmaster answered your
  question. Read `<file>` and continue." No agent's text is typed (decisions
  19 and 31). Built in #209: "Answers" in [section 11](#11-pair-lifecycle).
- **What changes the scope goes into the issue,** through the planner. A
  message file holds help with understanding, such as where a helper lives.
- Every question and answer is in the event log and shown on the team, so you
  can follow what was decided without being asked: the Questions list (#213,
  [section 16](#16-the-window)). A question the wiki could not answer is a
  gap the librarian fills at the end.

### The planner

The planner has two ways in.

**On an issue.** By **Clarify** on the issue, by the taskmaster's before step,
or at the round limit.

1. It reads the issue, the wiki and the code first, so it asks only what
   cannot be looked up.
2. It asks you in its terminal, one question at a time, each with a
   recommendation. While it waits for you, the issue needs you and you are
   notified.
3. When everything is clear it updates the issue and reports that it is done.
   Your own text is never deleted. It adds a **Clarified** section with the
   decisions and the date, turns vague parts into checks under "Done when",
   and posts a short comment that lists what changed.

**Clarify** takes the place of **Talk about it** on the issue view (#123) in a
project that has the planner on, and is also on the issue's row in the list.
With no team on the issue, it starts a team of one planner, which ends when the
planner is done. Start then begins the path as usual.

**From the agent bar.** You describe an idea, it asks until it is clear, and
then proposes the issues: small, one pull request each, with "Blocked by"
lines, in the project's issue style. It files them once you approve the list.
This is the planner of the first design talk; there is no separate role for
it (decision 32).

### The wiki

A repo's knowledge lives in `docs/wiki/` in the repo (decision 36). The folder
is a project setting, for a repo that has a docs layout already. A project of
several repos has a wiki in each repo, about that repo. The librarian reads
all of them and writes in the repo of its issue.

**What goes where**

| Where | What | Who changes it |
| --- | --- | --- |
| `CLAUDE.md` | The short rules every session must follow, and one line that points at the wiki's index. | You, through issues. The librarian only corrects a rule that a pull request made false. |
| `docs/wiki/` | Knowledge: how things work, where they are, why they are that way, the project's words, what to watch out for. | The librarian. Everyone reads it. |
| Other docs in the repo | Stay where they are. The wiki links to them and does not copy them. | The librarian keeps them current. |
| Claude's memory | Yours, per computer, across repos. | Not the librarian. |

**Its shape.** It is read mostly by agents, so it is built for them, and a
person can read it too.

- `index.md` is the map: every page with one line on what it holds. Every
  brief points at it. An agent reads the index and opens the few pages it
  needs.
- One topic per page, in a file named after the topic, such as
  `merge-gates.md`. Each page starts with a little frontmatter (title, summary,
  the date it was last updated) and has the same headings: what it does, where
  the code is, how it works, **Decisions** (dated, with the issue, and what was
  ruled out), **Gotchas** and **Known debt**.
- `glossary.md` holds the project's words, so issues, code and agents use one
  term for one thing.
- Pages link to each other as `[[page]]`. Obsidian can open the folder as a
  vault. Nothing depends on Obsidian.

**How it stays small and true**

- It describes the present. The past is in the Decisions of each page: why
  something is the way it is. There is no changelog and no page per issue;
  git and GitHub hold those.
- Rewrite, do not append. A change in how something works rewrites that part
  of the page.
- One fact has one place. Other pages link to it.
- The librarian checks every page it touches against the code and corrects or
  removes what is no longer true.
- A page points at code by name: the file and the function, type or constant,
  never a line number, which goes stale with any change to the file (#290).
  The line numbers already in the wiki go as the librarian touches their
  pages.
- A page that grows past about 200 lines is split.

**How it starts.** The first time a librarian needs the wiki and does not find
it, it creates it: the index and the pages this issue touched, with short
entries drawn from `CLAUDE.md`, the README and the docs there are. It grows
from there, issue by issue. Moving a large existing document into the wiki,
such as this one, is an issue of its own, and the worker's work (decision 37).
For Hecaton this document is the wiki that could not exist yet: once the
librarian is built it is moved into `docs/wiki/`, and `CLAUDE.md` then points
there.

Built by #214: the `wikiFolder` setting in
[`project-settings.md`](wiki/project-settings.md), the
Wiki paragraph in every brief and the `wiki` skill, which holds these rules,
in [section 13](#13-roles).

### The librarian

It never runs all the time. It is started in one of two ways.

**The after step: it writes.** Once the reviewer has approved and the
sign-offs are posted, it is started in the issue's checkout.

1. It reads the sign-offs on the pull request and the team's questions in
   the event log, and in a team with a taskmaster its answers, which are
   message files in the team's messages folder.
2. It updates the wiki, and the other docs the change made false, following
   the rules above.
3. It commits, pushes to the issue's branch and reports it. That is a
   hand-off: the app tells the reviewer to review the new head. This push is
   not a review round.
4. A verdict on its push comes back to the librarian, as a verdict on the
   worker's push goes to the worker: the hand-off goes to the agent that
   pushed the head that was reviewed.

The merge waits while the librarian works. The taskmaster may skip the step
when every sign-off says there is nothing to file. The merge needs the approval
on the final head commit, as always. In a project with the reviewer off, the
librarian's push is approved the way the code is: by your click on Merge, or by
nobody when the Approved gate is off.

**For a question: read-only.** Started from the agent bar by you, or by the
taskmaster for a question the wiki did not answer. It searches the wiki, the
code, git history and closed issues and pull requests, and answers. It changes
nothing. When an answer is worth keeping, it files a small documentation
issue, so the wiki only changes through a reviewed pull request.

Built by #214: the role file, the `read-only-from-bar` fact and the
read-only start from the agent bar, in [section 13](#13-roles). The after
step by #217: its start, the hold on the merge and the librarian's steps, in
[section 11](#11-pair-lifecycle), [section 13](#13-roles) and
[`merge-gates.md`](wiki/merge-gates.md). The taskmaster deciding whether it
runs, and the librarian reading its answers, by #219, in the same three
places.

**Known debt.** The reviewer's nits and the debt it saw are not issues
(decision 38). The librarian files each under **Known debt** on the page of
that part of the code. To clear it you start a planner from the agent bar,
which turns the debt of an area into one or more issues. The librarian of the
issue that fixes one removes its note.

### Sign-offs

When the issue is approved, worker and reviewer each leave a sign-off for the
librarian on the pull request, under a fixed heading and with a marker,
`<!-- hecaton:signoff role=<role> -->`. Each part may say "nothing".

1. **What changed and why**, in the project's terms, not as a list of files.
2. **Decisions:** choices made on the way and why, with what was tried and
   dropped.
3. **Wiki gaps:** what had to be dug out or asked because the wiki did not say.
4. **Wiki errors:** what in the wiki or the docs turned out to be wrong.
5. **Debt and nits** (reviewer): what it saw and let go.

The reviewer's sign-off is the last part of its approving verdict. The worker
posts its own when the app tells it of the approval, reports `signed-off`, and
stops. In a team with no reviewer it signs off right after it has reported the
pull request. Sign-offs are only asked for in a team that has a librarian
(#217: the team as it started, not the project's switch later on).

Built by #215: the Sign-off section of the briefs, its format and the rules
for the worker and the reviewer, in [section 13](#13-roles), and the
`signed-off` report, in [section 12](#12-event-log-and-the-report-command).
The librarian is started on the sign-offs by #217.

### Conflicts

When the pull request conflicts with the default branch, the app first works
out which files conflict, without touching the checkout (decision 39):

- **Only docs** (the wiki and the docs the librarian keeps): the librarian is
  brought back to merge the default branch and resolve.
- **Only code:** the worker, as today.
- **Both:** the worker merges, resolves the code and takes the default
  branch's side of the conflicting docs. Then the librarian is brought back to
  redo its changes on top.

The reviewer reviews the new head each time. A pull request has changes to the
docs only after the librarian's step, so before it every conflict is the
worker's. Built by #218; the lines, the trial merge and the redo are in
[section 11](#11-pair-lifecycle).

### What the worker and the reviewer do well

Their briefs keep the protocol of [section 13](#13-roles). The craft moves
into skills.

**Worker:** read the wiki first. Match the code around the change: its
names, structure and patterns, and the rule of three (below). Write tests
with the change, and for a bug a failing test first. Leave the docs to the
librarian.

**Reviewer:** two readings, kept apart: does the change do what the issue
asks, and is it good work (tests, the rule of three, SOLID with no god
functions, KISS, the repo's conventions). Then, for what it finds:

1. In scope: request changes.
2. Out of scope but small, about 15 lines or fewer in or next to the changed
   files: ask for it in this pull request.
3. Out of scope and bigger: file an issue only if it affects a user, risks
   correctness or data, or blocks a release. Search for an existing issue
   first, and mark a new one as a follow-up of this pull request. Duplication
   that meets the rule of three is also filed, whatever its size, labelled
   `tech-debt`. It never turns an approval into a change request.
4. Everything else: no issue. It goes into the sign-off as debt and nits.
5. If the pull request also fixes another open issue, or makes one obsolete,
   say so, so that issue is closed too.

The aim is fewer open issues, not more.

In a team with a librarian, a finding about the wiki or the docs is not in
scope for the worker, even one the change made untrue, unless the issue is
itself about the wiki or the docs: it goes under "Wiki errors" in the
reviewer's sign-off. The reviewer's brief says so, not the skill
([section 13](#13-roles), #290).

**The rule of three (#236),** in both skills. Decided with Jacob on
2026-12-15, after the review of #235 found a third copy of the same
file-exists check. The goal is a natural extension or reuse that lowers the
amount of code someone has to read.

- **A copy** is the same logic, doing the same thing for the same reason, so
  that the copies would change together. Code that only looks alike, but
  would change for different reasons, is not duplication and stays apart.
- **Two copies** are fine. The second is noted: by the worker in its pull
  request, by the reviewer under "Debt and nits" (rule 4).
- **The third copy,** whether the change adds it or the agent finds it next
  to the change, is filed as an issue labelled `tech-debt`, with the label
  created if the repo has none. The open issues are searched first, and one
  that covers the copies gets the new one added in place of a second issue.
  The pull request does not do the sharing itself, carries on as it is, and
  names the issue. For the reviewer this is rule 3 above, whatever its size
  and even when the change adds the copy (an exception to decision 38).
- **The issue says what a good fix looks like:** every copy as `path:line`;
  what they share, and the one piece that would take their place, a small
  function or module with one job or a natural extension of a helper the
  project already has, and where it would live; and why it lowers the
  amount of code to read.
- **No god functions.** SOLID still holds. If the copies can only be shared
  through a helper with flags, modes or a branch per caller, they are not the
  same logic: they stay apart, and the note says so.

The duplication there is today is swept once by #237, which files an issue
for each piece.

### Briefs and skills

- **The brief** is the role's identity and its protocol with the app: its
  steps, the report commands, the lines the app types, whom it asks, where the
  wiki is, and which skills to reach for (decision 40). It changes when the app
  changes.
- **Skills** hold the craft and would work outside Hecaton: implementing in a
  project's style, reviewing, interviewing and writing issues, keeping a wiki,
  leading an issue.
- **The app ships the skills of its built-in roles,** in `resources/skills/`,
  and loads them into its own sessions only. They are not copied into your
  `~/.claude/skills`, so your other sessions do not see them and they cannot
  clash with yours. Built by #202: the folder is one plugin, loaded with
  `--plugin-dir` into every session with a role, and a role names a shipped
  skill as `hecaton:<name>`. The hand check is in
  [`claude-code-plugins.md`](wiki/claude-code-plugins.md), the command line in
  [section 9](#9-sessions), the `skills` fact in [section 13](#13-roles), and
  the built app in [`stack-and-tooling.md`](wiki/stack-and-tooling.md).
- **They are written for Hecaton.** Matt Pocock's skills
  (`github.com/mattpocock/skills`) are a source of ideas, not a dependency:
  the two readings of his `code-review`, `tdd`, the interview loop of
  `grilling`, and his rules for writing for agents.
- **Bring your own.** A role's `skills` can also name a skill in your
  `~/.claude/skills` or in a project's `.claude/skills`.

### The roles library and a project's settings

**One library (decision 41).** The built-in roles ship with the app. Your own
are files in `roles/` in the app's data folder, as today, and every project
can use them. A built-in role cannot be edited.

**Per project,** a **Roles** part of the settings has a row per role in the
library:

- **On or off.** The worker cannot be switched off. A role that is off is not
  in the project's path and not in its agent bar.
- **Model and effort,** as today.
- **More skills:** skill names that are added to the role's own for this
  project, such as `ui-components-preference` for memini's worker. Built by
  #196: [`project-settings.md`](wiki/project-settings.md) for the field and
  [section 13](#13-roles) for the brief.

**Gate switches (decision 29).** The project's settings get a switch for each
merge gate ([`merge-gates.md`](wiki/merge-gates.md)): Approved, Checks, Blockers
and Main
healthy. All are on by default. A gate that is off is left out for that
project, for the button and for auto-merge alike. A conflict still stops a
merge whatever the switches say, because GitHub refuses it.

- Approved on, and the project has no role whose approval counts: pressing
  **Merge** is the approval. Auto-merge is not offered, and the settings say
  why.
- Approved off: nothing has to approve. A worker-only project with auto-merge
  on merges by itself when its checks pass.
- Checks off also drops the five-minute wait of a head commit with no checks.

Built in #197: [`project-settings.md`](wiki/project-settings.md) and sections
11, 14, 15 and 16 say what the app does.

### The agent bar and the emblems

- **Every role the project has on is in the agent bar** (decision 42), after
  Generalist. One click starts an agent of that role with no issue, on the
  model and effort chosen under it. A worker started this way does what you
  ask; a reviewer can tell you how it would review something.
- **A role with a step gets a brief built by the app** for such a start, from
  the role's title, description and skills. It says that there is no issue and
  no path, so a role file still has one brief. A role with no step, which is
  every role of your own in this round, starts on its own brief. Whether such
  an agent may change files follows the role, with one exception, stated as a
  role fact: a librarian started from the bar is read-only.
- **Each built-in role has an emblem,** drawn as one family with Generalist's
  ([section 16](#16-the-window), #131), in two sizes: the large one in the bar,
  and a small one next to each agent of that role in the left pane, where it
  shows at a glance what is running. Your own roles share one emblem that
  carries the first letter of the role's title. They are drawn in
  [section 16](#16-the-window) (#200).

### Your own roles

In this round they start from the agent bar only (decision 43). The path is
built on `step`, so a role of your own can join it later: that is the last
issue of the round, and it settles what two roles at one step mean, such as
whether two reviewers must both approve.

### Build order

Each line is one issue and one pull request. They are built from the top.

**The design**

- #193: the roles round is written into this document.

**Foundation**

- #194: role files name their step.
- #195: the Roles part of a project's settings, with a switch per role.
- #196: more skills for a role in one project.
- #197: a switch for each merge gate.
- #198: an issue's team follows the project's roles, and a worker alone
  runs from Start to merge.
- #199: the window says "team" where it says "pair".
- #200: the emblems, large and small.
- #201: every role the project has on is in the agent bar.

**Skills**

- #202: skills that ship with the app, with the hand check of how they
  are loaded.
- #203: the worker's skill and brief.
- #204: the reviewer's skill and brief.

**Planner**

- #205: the planner role and its skills.
- #206: Clarify starts the planner on one issue.
- #207: at the round limit the issue goes back to a planning round.

**Taskmaster**

- #208: the request command, to start or skip a step.
- #209: answering an agent with a message file.
- #210: the status command.
- #211: the taskmaster role and its skill. Start begins with it.
- #212: the taskmaster is woken when an agent fails, sends an issue
  back to planning, and needs you when it stays silent.
- #213: questions go to the taskmaster.

**Librarian**

- #214: the librarian role, the wiki skill and the wiki folder.
- #215: sign-offs.
- #216: a verdict goes to the agent that pushed the reviewed head.
- #217: the after step.
- #218: conflicts go to the role that wrote the conflicting files.
- #219: the taskmaster decides whether the librarian runs.
- #220: the taskmaster asks a librarian a question.

**After the round**

- #221: seed the wiki from the docs a repo has. For Hecaton: move this
  document into `docs/wiki/`. Written to be reused in other repos, and to be
  split by the planner first.
- #222: your own roles in an issue's path.
