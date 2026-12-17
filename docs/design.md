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
| [6](#6-data-on-disk) | Data folders and files | [`data-on-disk.md`](wiki/data-on-disk.md), and the team records in [`team-records.md`](wiki/team-records.md); the order of an event log in [`event-log.md`](wiki/event-log.md) since #271 | Moved (#265) |
| 6 | After a restart, after a reload | [`restart-and-reload.md`](wiki/restart-and-reload.md) | Moved (#265) |
| 6 | The team's status file | [`status-command.md`](wiki/status-command.md) | Moved (#265) |
| 6 | Per-project settings, the agent bar's choices, the wiki folder | [`project-settings.md`](wiki/project-settings.md); the agent bar's choices in [`agent-bar.md`](wiki/agent-bar.md) since #274 | Moved (#265) |
| [7](#7-projects-and-repos) | All of it, with moving the tabs | [`projects-and-repos.md`](wiki/projects-and-repos.md) | Moved (#266) |
| [8](#8-issues-and-blocked-by) | Groups, Clarify, filtering, selecting | [`issue-list.md`](wiki/issue-list.md), and the filter in [`label-filter.md`](wiki/label-filter.md) | Moved (#266) |
| 8 | "Blocked by" lines, start when unblocked | [`blocked-by.md`](wiki/blocked-by.md) | Moved (#266) |
| [9](#9-sessions) | Starting a session, names, state, terminal, environment | [`sessions.md`](wiki/sessions.md), and the names in [`session-names.md`](wiki/session-names.md) | Moved (#268) |
| 9 | The taskmaster's session | [`taskmaster.md`](wiki/taskmaster.md), filled in by #273 | Moved (#268) |
| 9 | A question librarian's session | [`asking-a-librarian.md`](wiki/asking-a-librarian.md), filled in | Moved (#268) |
| 9 | Stopped chats, chat names, talks | [`chats-and-talks.md`](wiki/chats-and-talks.md), and the chat names in [`chat-names.md`](wiki/chat-names.md) since #271 | Moved (#268) |
| 9 | Typing into a session, an answer, sent back to you, and the known gap | [`typing-into-sessions.md`](wiki/typing-into-sessions.md) | Moved (#268) |
| 9 | Models and effort | [`models-and-effort.md`](wiki/models-and-effort.md) | Moved (#268) |
| [10](#10-checkout-slots) | All of it, with the trial merge | [`checkout-slots.md`](wiki/checkout-slots.md) | Moved (#266) |
| [11](#11-pair-lifecycle) | The opening, the reconciler, how step 7 runs, how steps 2 to 4 run | [`reconciler.md`](wiki/reconciler.md), and step 3 with the delivery of hand-offs in [`hand-offs.md`](wiki/hand-offs.md) | Moved (#269) |
| 11 | The queue, waiting for blockers | [`queue.md`](wiki/queue.md) | Moved (#269) |
| 11 | Built for teams, no reviewer, a team that clarifies | [`teams.md`](wiki/teams.md); a team led by a taskmaster in [`led-teams.md`](wiki/led-teams.md), and its questions in [`questions.md`](wiki/questions.md) | Moved (#269) |
| 11 | The after step | [`path.md`](wiki/path.md), which #276 fills in | Moved (#269) |
| 11 | Requests | [`requests.md`](wiki/requests.md), and what the taskmaster asks for in [`taskmaster.md`](wiki/taskmaster.md) | Moved (#270) |
| 11 | Answers | [`answers.md`](wiki/answers.md) | Moved (#270) |
| 11 | A question for a librarian | [`asking-a-librarian.md`](wiki/asking-a-librarian.md), filled in | Moved (#270) |
| 11 | Fixes and conflicts | [`fixes-and-conflicts.md`](wiki/fixes-and-conflicts.md), with when a fix is due, which was on [`hand-offs.md`](wiki/hand-offs.md) | Moved (#270) |
| 11 | A planning round at the round limit, a planning round the taskmaster began | [`round-limit.md`](wiki/round-limit.md) | Moved (#270) |
| 11 | Stuck | [`stuck.md`](wiki/stuck.md), with Restart; why an unlisted session counts as gone in [`agent-session-state.md`](wiki/agent-session-state.md) | Moved (#270) |
| [12](#12-event-log-and-the-report-command) | The log and its event types | [`event-log.md`](wiki/event-log.md) | Moved (#271) |
| 12 | The report command | [`report-command.md`](wiki/report-command.md) | Moved (#271) |
| 12 | A question passed on | [`questions.md`](wiki/questions.md), which held it already | Moved (#271) |
| 12 | The request command | [`request-command.md`](wiki/request-command.md), split off [`requests.md`](wiki/requests.md), which it would have taken past 200 lines | Moved (#271) |
| 12 | An answer | [`answers.md`](wiki/answers.md) | Moved (#271) |
| 12 | A question for a librarian | [`asking-a-librarian.md`](wiki/asking-a-librarian.md), filled in | Moved (#271) |
| 12 | The status command | [`status-command.md`](wiki/status-command.md) | Moved (#271) |
| 12 | The chat-name command | [`chat-names.md`](wiki/chat-names.md), split off [`chats-and-talks.md`](wiki/chats-and-talks.md) with the names of chats | Moved (#271) |
| [13](#13-roles) | Role files, built-in roles, your own roles, switches, started from the agent bar, the roles folder | [`roles.md`](wiki/roles.md), and the role files with their facts, the built-in roles, your own and the roles folder's example in [`role-files.md`](wiki/role-files.md), split off it | Moved (#272) |
| 13 | Briefs, their values, the wiki paragraph | [`briefs.md`](wiki/briefs.md), with the layout of a brief and the agent bar's brief, which were on [`roles.md`](wiki/roles.md); the values in [`brief-values.md`](wiki/brief-values.md), split off it | Moved (#272) |
| 13 | Skills | [`skills.md`](wiki/skills.md) | Moved (#272) |
| 13 | Who runs the pre-PR checks, rules for both roles, worker | [`worker.md`](wiki/worker.md) | Moved (#273) |
| 13 | Reviewer | [`reviewer.md`](wiki/reviewer.md) | Moved (#273) |
| 13 | The planner | [`planner.md`](wiki/planner.md) | Moved (#273) |
| 13 | The librarian | [`librarian.md`](wiki/librarian.md) | Moved (#273) |
| 13 | A question librarian | [`asking-a-librarian.md`](wiki/asking-a-librarian.md), and its steps in [`question-librarian.md`](wiki/question-librarian.md), both filled in | Moved (#273) |
| 13 | Sign-off | [`sign-off.md`](wiki/sign-off.md) | Moved (#273) |
| 13 | The taskmaster, from #211 to #220 | [`taskmaster.md`](wiki/taskmaster.md), filled in | Moved (#273) |
| [14](#14-whose-approval-counts) | All of it, with who approves | [`approval.md`](wiki/approval.md) | Moved (#266) |
| [15](#15-merging) | Gates, a gate switched off, the after step holds the merge | [`merge-gates.md`](wiki/merge-gates.md) | Moved (#266) |
| 15 | Merge, the Merge button, after a merge, auto-merge | [`merging.md`](wiki/merging.md) | Moved (#266) |
| [16](#16-the-window) | The drawing, project tabs, status bar | [`window.md`](wiki/window.md) | Moved (#274) |
| 16 | The agent bar | [`agent-bar.md`](wiki/agent-bar.md), with the agent bar's choices, which were on [`project-settings.md`](wiki/project-settings.md) | Moved (#274) |
| 16 | Settings, its Wiki folder field | [`project-settings.md`](wiki/project-settings.md), which held most of it | Moved (#274) |
| 16 | Icons and emblems | [`icons-and-emblems.md`](wiki/icons-and-emblems.md) | Moved (#274) |
| 16 | Keep awake | [`keep-awake.md`](wiki/keep-awake.md), filled in | Moved (#274) |
| 16 | Contrast, light mode, label colours | [`colours-and-themes.md`](wiki/colours-and-themes.md), and the label colours in [`label-colours.md`](wiki/label-colours.md), split off it | Moved (#274) |
| 16 | The agents pane, what runs where | [`agents-pane.md`](wiki/agents-pane.md) | Moved (#275) |
| 16 | Badges, with those of a led team and of its questions | [`badges.md`](wiki/badges.md) | Moved (#275) |
| 16 | The issue view | [`issue-view.md`](wiki/issue-view.md), with selecting an issue, which was on [`issue-list.md`](wiki/issue-list.md) | Moved (#275) |
| 16 | The terminal pane with the strip and its questions, pane widths, a terminal shown again, Shift+Enter | [`terminal-pane.md`](wiki/terminal-pane.md) | Moved (#275) |
| 16 | The right pane, when the list is fetched | [`issue-list.md`](wiki/issue-list.md), and the project box in [`projects-and-repos.md`](wiki/projects-and-repos.md), which held its code; when the list is fetched in [`issue-list-fetch.md`](wiki/issue-list-fetch.md), split off `issue-list.md`, which it would have taken past 200 lines | Moved (#275) |
| 16 | The usage bar | [`usage-bar.md`](wiki/usage-bar.md) | Moved (#275) |
| [17](#17-notifications) | All of it, with how a led team's questions are notified | [`notifications.md`](wiki/notifications.md) | Moved (#275) |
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
[`project-settings.md`](wiki/project-settings.md), with the order of an
event log in [`event-log.md`](wiki/event-log.md).

## 7. Projects and repos

Moved to [`docs/wiki/projects-and-repos.md`](wiki/projects-and-repos.md).

## 8. Issues and "Blocked by"

Moved to three pages of the wiki: [`issue-list.md`](wiki/issue-list.md),
[`label-filter.md`](wiki/label-filter.md) and
[`blocked-by.md`](wiki/blocked-by.md).

## 9. Sessions

Moved to eight pages of the wiki: [`sessions.md`](wiki/sessions.md),
[`session-names.md`](wiki/session-names.md),
[`chats-and-talks.md`](wiki/chats-and-talks.md),
[`chat-names.md`](wiki/chat-names.md),
[`typing-into-sessions.md`](wiki/typing-into-sessions.md) and
[`models-and-effort.md`](wiki/models-and-effort.md), with the taskmaster's
session in [`taskmaster.md`](wiki/taskmaster.md) and a question librarian's
in [`asking-a-librarian.md`](wiki/asking-a-librarian.md).

## 10. Checkout slots

Moved to [`docs/wiki/checkout-slots.md`](wiki/checkout-slots.md).

## 11. Pair lifecycle

Moved to fifteen pages of the wiki: [`reconciler.md`](wiki/reconciler.md),
[`hand-offs.md`](wiki/hand-offs.md), [`queue.md`](wiki/queue.md),
[`teams.md`](wiki/teams.md), [`led-teams.md`](wiki/led-teams.md),
[`path.md`](wiki/path.md), [`requests.md`](wiki/requests.md),
[`answers.md`](wiki/answers.md),
[`fixes-and-conflicts.md`](wiki/fixes-and-conflicts.md),
[`round-limit.md`](wiki/round-limit.md) and [`stuck.md`](wiki/stuck.md),
with a team's questions in [`questions.md`](wiki/questions.md), a question
for a librarian in [`asking-a-librarian.md`](wiki/asking-a-librarian.md),
what the taskmaster asks for in [`taskmaster.md`](wiki/taskmaster.md), and
why an unlisted session counts as gone in
[`agent-session-state.md`](wiki/agent-session-state.md).

## 12. Event log and the report command

Moved to seven pages of the wiki: [`event-log.md`](wiki/event-log.md),
[`report-command.md`](wiki/report-command.md),
[`request-command.md`](wiki/request-command.md),
[`answers.md`](wiki/answers.md),
[`asking-a-librarian.md`](wiki/asking-a-librarian.md),
[`status-command.md`](wiki/status-command.md) and
[`chat-names.md`](wiki/chat-names.md), with a question passed on in
[`questions.md`](wiki/questions.md).

## 13. Roles

Moved to thirteen pages of the wiki: [`roles.md`](wiki/roles.md),
[`role-files.md`](wiki/role-files.md), [`briefs.md`](wiki/briefs.md),
[`brief-values.md`](wiki/brief-values.md) and [`skills.md`](wiki/skills.md),
and one page per built-in role, [`taskmaster.md`](wiki/taskmaster.md),
[`planner.md`](wiki/planner.md), [`worker.md`](wiki/worker.md), with the
rules it shares and who runs the pre-PR checks,
[`reviewer.md`](wiki/reviewer.md) and [`librarian.md`](wiki/librarian.md),
with sign-offs in [`sign-off.md`](wiki/sign-off.md) and a question
librarian's brief in [`asking-a-librarian.md`](wiki/asking-a-librarian.md)
and [`question-librarian.md`](wiki/question-librarian.md).

## 14. Whose approval counts

Moved to [`docs/wiki/approval.md`](wiki/approval.md).

## 15. Merging

Moved to two pages of the wiki: [`merge-gates.md`](wiki/merge-gates.md) and
[`merging.md`](wiki/merging.md).

## 16. The window

Moved to fifteen pages of the wiki: [`window.md`](wiki/window.md),
[`agent-bar.md`](wiki/agent-bar.md),
[`icons-and-emblems.md`](wiki/icons-and-emblems.md),
[`colours-and-themes.md`](wiki/colours-and-themes.md),
[`label-colours.md`](wiki/label-colours.md),
[`agents-pane.md`](wiki/agents-pane.md), [`badges.md`](wiki/badges.md),
[`terminal-pane.md`](wiki/terminal-pane.md),
[`issue-view.md`](wiki/issue-view.md),
[`issue-list-fetch.md`](wiki/issue-list-fetch.md) and
[`usage-bar.md`](wiki/usage-bar.md), with the Wiki folder field in
[`project-settings.md`](wiki/project-settings.md), keep awake in
[`keep-awake.md`](wiki/keep-awake.md), the issue list in the right pane in
[`issue-list.md`](wiki/issue-list.md) and the project box on top of it in
[`projects-and-repos.md`](wiki/projects-and-repos.md).

## 17. Notifications

Moved to [`docs/wiki/notifications.md`](wiki/notifications.md).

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
switched on or off per project. A new project has all five on (#326), since the
taskmaster is complete. Until then it had the worker and the reviewer on, the
pair the app ran before the roles round.

### The path

An issue's path is a fixed order of steps:

```
before (planner) -> build (worker) -> review (reviewer) -> after (librarian) -> merge
```

- A role file names its step with the fact `step`: `lead`, `before`,
  `build`, `review` or `after` ([`role-files.md`](wiki/role-files.md), #194).
  A role with no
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
([`request-command.md`](wiki/request-command.md)). A request is a line in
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
two answers are in [`request-command.md`](wiki/request-command.md), the
rules and what the app does in [`requests.md`](wiki/requests.md), the
"sent back to you" line in
[`typing-into-sessions.md`](wiki/typing-into-sessions.md), the allowed tool in
[`sessions.md`](wiki/sessions.md), the `{{request}}` value in
[`brief-values.md`](wiki/brief-values.md), and the team's folder in
[`data-on-disk.md`](wiki/data-on-disk.md). Answering an agent is built too
(#209): the
`answer` request, its rules and how it is delivered in
[`answers.md`](wiki/answers.md), the answer line in
[`typing-into-sessions.md`](wiki/typing-into-sessions.md), the rule to read
the messages folder in [`sessions.md`](wiki/sessions.md), the message files in
[`data-on-disk.md`](wiki/data-on-disk.md), and the `{{messages}}`
value in [`brief-values.md`](wiki/brief-values.md) and the step for the line
in [`worker.md`](wiki/worker.md). The taskmaster itself is
built (#211): its session and its two first prompts in
[`taskmaster.md`](wiki/taskmaster.md); Start with it, the before decision, the
worker
waiting for it and the skip with no planner on in
[`led-teams.md`](wiki/led-teams.md) and [`requests.md`](wiki/requests.md);
`build-step-started` in
[`event-log.md`](wiki/event-log.md); the role and its brief in
[`taskmaster.md`](wiki/taskmaster.md), its values in
[`brief-values.md`](wiki/brief-values.md)
and its skill in [`skills.md`](wiki/skills.md); and the pane in path
order in [`agents-pane.md`](wiki/agents-pane.md), its badge in
[`badges.md`](wiki/badges.md) and "deciding" in
[`terminal-pane.md`](wiki/terminal-pane.md). Being woken
when an agent fails, going back to planning later and the silent taskmaster
are built (#212): the failed line, going back to planning with a round the
taskmaster began, and the silent taskmaster in
[`led-teams.md`](wiki/led-teams.md) and
[`round-limit.md`](wiki/round-limit.md);
the brief's steps 6 and 7 in [`taskmaster.md`](wiki/taskmaster.md) and the
skill's "Going
back later" in [`skills.md`](wiki/skills.md); "planning" in
[`terminal-pane.md`](wiki/terminal-pane.md); and
the `lead-silent` need, which opens the taskmaster's terminal, in
[`notifications.md`](wiki/notifications.md). The team's questions are built
(#213):
where a question goes, the line, the three moves, how it still reaches you
and `teamQuestions` in [`questions.md`](wiki/questions.md) and
[`question-wait.md`](wiki/question-wait.md), with the question line in
[`hand-offs.md`](wiki/hand-offs.md); how a passed-on
question is read from the log, and "Open questions" in the status command,
in [`questions.md`](wiki/questions.md) and
[`status-command.md`](wiki/status-command.md); `{{whoAnswers}}` in
[`brief-values.md`](wiki/brief-values.md), the brief's step 8 in
[`taskmaster.md`](wiki/taskmaster.md) and the skill's "Questions from your
team" in
[`skills.md`](wiki/skills.md); the badges in [`badges.md`](wiki/badges.md),
the strip and the Questions list in
[`terminal-pane.md`](wiki/terminal-pane.md); what still notifies you in
[`notifications.md`](wiki/notifications.md); and the code in
[`questions.md`](wiki/questions.md). Deciding whether the librarian runs is
built (#219): the line, the five minutes and `afterStepCall` in
[`led-teams.md`](wiki/led-teams.md), with the line in
[`hand-offs.md`](wiki/hand-offs.md); skipping `after` and its three rules in
[`requests.md`](wiki/requests.md); `after-step-started` with
`undecided`, and how the history shows
it and the line, in [`event-log.md`](wiki/event-log.md); the
brief's step 9 in [`taskmaster.md`](wiki/taskmaster.md), the skill's "Filing
what the
issue taught" in [`skills.md`](wiki/skills.md) and the librarian's
`{{answers}}` in [`brief-values.md`](wiki/brief-values.md); and "Waiting for the
taskmaster." in [`terminal-pane.md`](wiki/terminal-pane.md) and
[`merge-gates.md`](wiki/merge-gates.md). Asking a librarian is built
(#220): the request, its refusals, the exception for the librarian's one
answer, its message files, its stop and the code in
[`asking-a-librarian.md`](wiki/asking-a-librarian.md) and
[`question-librarian.md`](wiki/question-librarian.md); `ask-librarian` and
`agent-stopped` in [`asking-a-librarian.md`](wiki/asking-a-librarian.md) and
[`event-log.md`](wiki/event-log.md); the taskmaster's fourth move and step 10,
in [`taskmaster.md`](wiki/taskmaster.md), and the question librarian's brief
in [`asking-a-librarian.md`](wiki/asking-a-librarian.md) and
[`question-librarian.md`](wiki/question-librarian.md); and "with a librarian"
in [`terminal-pane.md`](wiki/terminal-pane.md).

The status command is built (#210): the command, what it prints, the team's
status file and when the app writes it in
[`status-command.md`](wiki/status-command.md), the
allowed tool
in [`sessions.md`](wiki/sessions.md), and the `{{status}}` value in
[`brief-values.md`](wiki/brief-values.md).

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
  [`questions.md`](wiki/questions.md) and
  [`asking-a-librarian.md`](wiki/asking-a-librarian.md). The planner's and
  the taskmaster's own questions come to you.
- **Without a taskmaster** it comes to you, as today.
- **An answer is a message file** in the team's folder. The app types a fixed
  line into the agent that asked, such as "The taskmaster answered your
  question. Read `<file>` and continue." No agent's text is typed (decisions
  19 and 31). Built in #209: [`answers.md`](wiki/answers.md).
- **What changes the scope goes into the issue,** through the planner. A
  message file holds help with understanding, such as where a helper lives.
- Every question and answer is in the event log and shown on the team, so you
  can follow what was decided without being asked: the Questions list (#213,
  [`terminal-pane.md`](wiki/terminal-pane.md)). A question the wiki could not
  answer is a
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
Wiki paragraph in every brief in [`briefs.md`](wiki/briefs.md), and the `wiki`
skill, which holds these rules, in [`skills.md`](wiki/skills.md).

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

Built by #214: the role file and the `read-only-from-bar` fact in
[`role-files.md`](wiki/role-files.md), the read-only start from the agent bar
in [`briefs.md`](wiki/briefs.md), and its brief in
[`librarian.md`](wiki/librarian.md). The
after
step by #217: its start, the hold on the merge and the librarian's steps, in
[`path.md`](wiki/path.md), [`librarian.md`](wiki/librarian.md) and
[`merge-gates.md`](wiki/merge-gates.md). The taskmaster deciding whether it
runs, and the librarian reading its answers, by #219, in
[`led-teams.md`](wiki/led-teams.md), [`librarian.md`](wiki/librarian.md),
[`brief-values.md`](wiki/brief-values.md) and `merge-gates.md`.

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
for the worker and the reviewer, in [`sign-off.md`](wiki/sign-off.md), and
the
`signed-off` report, in [`event-log.md`](wiki/event-log.md).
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
[`fixes-and-conflicts.md`](wiki/fixes-and-conflicts.md).

### What the worker and the reviewer do well

Their briefs keep the protocol of [`worker.md`](wiki/worker.md) and
[`reviewer.md`](wiki/reviewer.md). The craft moves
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
([`sign-off.md`](wiki/sign-off.md), #290).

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
  [`sessions.md`](wiki/sessions.md), the `skills` fact in
  [`role-files.md`](wiki/role-files.md), and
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
  [`briefs.md`](wiki/briefs.md) for the brief.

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

Built in #197: [`project-settings.md`](wiki/project-settings.md),
[`reconciler.md`](wiki/reconciler.md), [`hand-offs.md`](wiki/hand-offs.md),
[`approval.md`](wiki/approval.md), [`merge-gates.md`](wiki/merge-gates.md),
[`badges.md`](wiki/badges.md) and [`terminal-pane.md`](wiki/terminal-pane.md)
say what the app does.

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
  ([`icons-and-emblems.md`](wiki/icons-and-emblems.md), #131), in two sizes:
  the large one in the bar,
  and a small one next to each agent of that role in the left pane, where it
  shows at a glance what is running. Your own roles share one emblem that
  carries the first letter of the role's title. They are drawn in
  [`icons-and-emblems.md`](wiki/icons-and-emblems.md) (#200).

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
