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

The drawing, the project tabs and the status bar moved to
[`window.md`](wiki/window.md), the agent bar to
[`agent-bar.md`](wiki/agent-bar.md), the Wiki folder field of Settings to
[`project-settings.md`](wiki/project-settings.md), and the type icons, the
role emblems and their two sizes to
[`icons-and-emblems.md`](wiki/icons-and-emblems.md). What is still here
moves with #275.

- **Left:** agents grouped by issue, with a state badge each and a model line
  under it: the model and effort each runs, "Opus 5.5, high effort"
  ([`models-and-effort.md`](wiki/models-and-effort.md), #103). A team that
  clarifies its issue (#206) is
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
  saw its session stop ([`chats-and-talks.md`](wiki/chats-and-talks.md)), or,
  with no stop time, at
  its `startedAt` from the listing. Ties go by session name, so the order
  holds between polls. The pure `doneOrder` decides in the main process, and
  the view sends the order as `done`. A selected agent has **Model and effort**,
  which restarts it on another model or effort, and a chat, talk or role agent
  has **Stop**, or **Remove** once stopped. A selected chat also has
  **Rename**, and a double click on a chat's name does the same: the name turns
  into a text field with the name selected. Enter saves, and so does clicking
  away after a change. Escape, or clicking away without a change, cancels
  (#115, [`chats-and-talks.md`](wiki/chats-and-talks.md)). A stuck pair's
  heading says "stuck". A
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
  ([`round-limit.md`](wiki/round-limit.md)). The timeline shows each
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

**Keep awake (#114)** moved to [`keep-awake.md`](wiki/keep-awake.md).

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
([`led-teams.md`](wiki/led-teams.md)). `describePair` decides, with the same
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
([`questions.md`](wiki/questions.md)).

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
  a team of one planner on the issue ([`teams.md`](wiki/teams.md)), and
  its planner is selected, so its terminal shows in place of the issue. The
  same button is on the rows under Ready, Blocked and Has open PR
  ([`issue-list.md`](wiki/issue-list.md)). In the view it stays, disabled,
  while a team works on the issue or it is queued, with why under the
  actions: "Clarify: A team is working on this issue." or "Clarify: This
  issue is queued. Remove it from the queue first." A refused click says why
  where a refused Start does. With the planner off, **Talk about it** is as
  before, and talks already started stay in the agents pane.
- **Talk about it** is there for an open issue in any group. One click starts a
  talk ([`chats-and-talks.md`](wiki/chats-and-talks.md)): an agent that has read
  the issue and talks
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

**Contrast and selection (#83)** and **Light mode (#157)** moved to
[`colours-and-themes.md`](wiki/colours-and-themes.md), and **Label colours
(#125)** to [`label-colours.md`](wiki/label-colours.md).

## 17. Notifications

A system notification, a dock badge count and a badge on the project tab and
agent are raised when:

- an agent reports `needs-you` (the notification shows the question). In a
  team led by a taskmaster, a question that goes to the taskmaster raises
  none of these while it is with it (#213); it is raised when the question
  comes to you: passed on, after the wait, or because the taskmaster cannot
  act ([`question-wait.md`](wiki/question-wait.md))
- a session is waiting on a permission prompt
- a pair hits the round limit or the checks limit, fails, or its session
  vanishes. With a role at `before` on, the round limit is a planning round
  instead (#207): no round-limit notification, and the planner's questions
  are notified as any agent's
- a pair is stuck ([`stuck.md`](wiki/stuck.md)), or the default branch's
  failed run holds pairs back (once per failed run, for the project)
- a team's taskmaster stays silent at its decision for five minutes (#212,
  [`led-teams.md`](wiki/led-teams.md))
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
  [`agent-session-state.md`](wiki/agent-session-state.md)). A planner in a
  team that clarifies its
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
order, its badge and "deciding" in [section 16](#16-the-window). Being woken
when an agent fails, going back to planning later and the silent taskmaster
are built (#212): the failed line, going back to planning with a round the
taskmaster began, and the silent taskmaster in
[`led-teams.md`](wiki/led-teams.md) and
[`round-limit.md`](wiki/round-limit.md);
the brief's steps 6 and 7 in [`taskmaster.md`](wiki/taskmaster.md) and the
skill's "Going
back later" in [`skills.md`](wiki/skills.md); "planning" in
[section 16](#16-the-window); and
the `lead-silent` need, which opens the taskmaster's terminal, in
[section 17](#17-notifications). The team's questions are built (#213):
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
[`skills.md`](wiki/skills.md); the badges, the strip and the Questions list in
[section 16](#16-the-window); what still notifies you in
[section 17](#17-notifications); and the code in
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
taskmaster." in [section 16](#16-the-window) and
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
in section 16.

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
[`approval.md`](wiki/approval.md), [`merge-gates.md`](wiki/merge-gates.md)
and section 16 say what the app does.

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
