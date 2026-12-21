---
title: Hecaton wiki
summary: What Hecaton is, and one line per page of this wiki.
updated: 2026-12-21
---

# Hecaton

Hecaton is a desktop app that runs Claude Code sessions on your issues. You
pick an issue, it starts a team of agents on it, by default a taskmaster that
leads it, a planner, a worker, a reviewer and a librarian, they take the issue
to an approved pull request, and the app merges it. You watch and talk to
every session in a terminal inside the app.

The name is short for the Hecatoncheires, the hundred-handed giants of Greek
myth: many hands on the work at once.

The design was moved into this wiki from [`docs/design.md`](../design.md),
in 14 parts (#221). That file now leads from each of its old sections to the
pages that hold it, and [[moving-the-design]] says how the move was made.

## Pages

- [[goals-and-limits]]: what Hecaton is for, and the limits of its first version.
- [[glossary]]: the project's words, one term for one thing.
- [[decisions]]: the 43 numbered decisions and why, cited by number in code and issues.
- [[moving-the-design]]: how a part of `docs/design.md` was moved into this wiki, how the last part left the file, how a list of what is not built becomes issues, how a page the map gives a later part is written, where a row of the map goes when its topic has another page, how a page too long is split, and where a dated decision waits for a page not written yet.
- [[repointing-citations]]: what still points at text a part of the move takes out of the design or off a wiki page, in comments, the design, the wiki's citations of the design and its links between pages, and the searches that find each.
- [[waiting-decisions]]: where a dated decision waited during the move for a topic page not written yet; nothing waits there since #276.
- [[architecture]]: the main process and the window, the modules of the main process, how the window follows a view the main process keeps with `useMainView`, the code they and the agent commands share, such as the text helpers in `src/shared/agents.ts`, `counted` in `src/shared/words.ts` for a count and its noun, `errorMessage` in `src/shared/errors.ts`, `joinAnd` and `joinOr` in `src/shared/pairs.ts` and `pullRequestUrl` and `issueUrl` in `src/shared/issues.ts`, and the rules between them.
- [[forge]]: the `Forge` interface, the app's one way to GitHub: each method with what it answers, its `gh` call and who calls it, how a failed call becomes a `ForgeError`, an issue's author and `canPush`, and `FakeForge`.
- [[running-commands]]: how `run` fails with a `CommandError`, its five kinds, the one wording of a command that is missing or could not start, and `firstLine` for the first line of a command's output in a message.
- [[data-on-disk]]: the app's data folder, the two of them, every file in it, how each is written and read, the one reader and one writer of the data files, and how `projects.json` reads a file an older or newer build wrote.
- [[event-log]]: a team's event log, its lines, every event type an agent reports or the app writes with its words on the timeline, how the app reads and checks a line and which it rejects, and the order of the lines.
- [[project-settings]]: every setting of a project with its default, the settings dialog's Roles part with every built-in role on in a new project, the one-time save of older projects' switches and the taskmaster's choice of models and effort, its Merge gates part, keeping agents in their checkout, auto queue and the labels it leaves alone, and the wiki folder.
- [[projects-and-repos]]: how a base folder becomes a project, which of its folders are repos and why others cannot be used, the project box with the base folder, Rescan and the repos, and how the project tabs are ordered and moved.
- [[restart-and-reload]]: what the app keeps when it restarts, and how a terminal still shows its output after a reload of the window.
- [[keep-awake]]: how the keep-awake toggle keeps the Mac from sleeping with `caffeinate`, how it is drawn in the agent bar with its name and tooltip, and how it is kept across a restart.
- [[window]]: the window's layout from top to bottom with its drawing and the page of each part, why a bar must set `min-width: 0` in the window's grid, the status bar with the app's version, `ConfirmInline`, the one "are you sure?" of the window, and `useOneAtATime`, the one guard against a double click.
- [[project-tabs]]: the strip at the top of the window: the project tabs as folder tabs, `+`, the usage bars and Settings held at its right end, and how the row of tabs scrolls sideways as VS Code's editor tabs do, with a mouse wheel, a thin thumb and the selected tab kept in view.
- [[agent-bar]]: the bar that starts agents with one click: Generalist and every role the project has on, the Model and Effort fields with no labels, starting, the choices it keeps per project and icon, its room, and the toggles at its right end.
- [[icons-and-emblems]]: the emblems of Generalist, the five built-in roles and your own roles, the emblem button and its sizes, each emblem's large and small drawing, and how the main process decides an agent's emblem.
- [[colours-and-themes]]: the window's colours as variables, the contrast limits and how a selection is marked, their checks, light mode with View > Appearance and the appearance switch, and the terminals' themes.
- [[agents-pane]]: the left pane: each agent's row with its emblem, badge and second line, the order of a team's agents, a team's block, Queued, Done and its order, Rename, and scrolling in its own areas.
- [[project-activity]]: the mark on a project's tab while it has one or more open agents, a running team's or any from the agent bar, an idle chat too: a turning ring while one works, a smaller, still dot while none does, which agents count as open and as working, its words, and how the main process works it out for every project.
- [[badges]]: what a team agent's badge and the strip's words say: the session first and the last report second, once approved, with no review step, while the after step holds the merge, the taskmaster's, and a question with the taskmaster.
- [[terminal-pane]]: the middle of the window: the terminal or a stopped agent's Restart, the strip under a team's terminal with its questions and timeline, the panes' widths, and Shift+Enter.
- [[hidden-terminals]]: how a hidden terminal stays in the page, how xterm pauses its renderer, how a terminal shown again fits its pane and syncs its scrollbar once that renderer runs, with `whenRendererRuns` and `syncScrollbar`, and how a test makes xterm resume late.
- [[issue-view]]: the selected issue in the middle of the window: selecting it, what it shows, its actions with Clarify and Talk about it, and what is selected in the middle of each project.
- [[watching-a-folder]]: the one helper that reads a folder again after a change and on a poll, the two safeguards it always has, and the three services that use it.
- [[usage-bar]]: the bars of the subscription's session and weekly limits, from the status line's snapshots, and what they show when figures are missing, old or reset.
- [[notifications]]: what needs you across all projects, every item with its agent and title, a led team's questions, one notification per item, the counts and marks, and what a click opens.
- [[status-command]]: the status command, with which an agent reads where its issue stands, what it prints and when it fails, and the team's status file the app writes for it: what it holds and when it is written.
- [[sessions]]: how the app starts a Claude Code session, which sessions it lists and how, the terminal, an untrusted folder, the allow rules, settings and skills a session starts with, and the environment it starts in.
- [[session-names]]: the name the app gives each kind of session, the repo part, the numbers, how it knows whose a session is, and the names from before #140.
- [[chats-and-talks]]: chats, talks and agents from the agent bar once they stop, Done and when each stopped, and talks about an issue.
- [[chat-names]]: the name a chat shows, the one you give it with Rename and the one it gives itself with the chat-name command, which wins, and how each is kept and forgotten.
- [[typing-into-sessions]]: when the app types into a session, how a hand-off is typed only into an idle one, and the answer line and the sent-back line.
- [[models-and-effort]]: where an agent's model and effort come from, the taskmaster's choice among them, the Model and Effort fields, the model line, and a restart on another model or effort.
- [[new-team-agent]]: how a new agent is made in a team's record with `newTeamAgent`, its id, session name and token, and the four places that call it.
- [[agent-start]]: how `TeamAgentStarts` gives a team's agent its brief and its session, which starts in the base folder whatever its step, with the edit guard while the project keeps agents in their checkout, how `launch` starts it on the model and effort of `startsOn` and saves it with its start time, and the one place to change each.
- [[team-brief-values]]: where a team agent's brief values are built from the team's record, by its step and for a planner, and its report and request command lines from its report identity with `commandLines`.
- [[team-agent-starts]]: which method of `PairService` and of `TeamAgentStarts` starts a team's agent when, with which first prompt and who saves it: Start, Clarify, the steps of the path, a question librarian, Restart and a change of model; that a step's start reads the team's record again first; how a failed start is tried again after a minute; and which rules read when an agent was started.
- [[reconciler]]: the run that moves every team from Start to a cleaned-up merge: the states a team goes through, the seven steps, when a run happens and in what order, where your requests are carried out, with `acceptStart` for every start it accepts, and the clean-up after a merge.
- [[team-run]]: a running team's part of each reconciler run: how `advance` builds its `TeamState` and works out `decideTeam`, its twelve parts in order, and why a run does not see the lines it writes.
- [[queue]]: how a project runs at most "Teams at once" teams and queues the rest, when a queued team starts or leaves, how a team waiting for its blockers moves on or leaves, and which issues a team works on.
- [[auto-queue]]: the per-project switch that queues every open issue a team can take, also new ones: its five rules, when it looks, how it asks `PairService` like you do, whose issues it takes, how an issue is taken out and brought back, the labels it leaves alone, and the "auto" mark.
- [[teams]]: which roles make up a team, from role facts and never a name, what each fact decides, a team with no reviewer, and a team of one planner that clarifies its issue.
- [[hand-offs]]: step 3 of the reconciler: which hand-off is due when, who gets it with which fixed line, how a verdict finds the agent that pushed, and how each is delivered once.
- [[path]]: the five roles and the steps an issue goes through, which always run and which the taskmaster decides, the path with and without a taskmaster, and the after step, in which the librarian files what the issue taught before the merge.
- [[led-teams]]: how a team led by a taskmaster runs: the before decision and the build step, the line that wakes it when an agent fails, a silent taskmaster, and its decision about the after step.
- [[taskmaster]]: the built-in role that leads a team: its brief, its three commands, its steps and rules, its session, its two first prompts, the tools it starts with, what it asks the app for, among it the model and effort of its agents where the project lets it, and the dated decisions about the role itself.
- [[requests]]: how the taskmaster asks the app to start, bring back or skip a step, the rules that refuse a request in order with their reasons, what the app does with one it accepts, how each is answered once, and what reads the app's answers by their outcome.
- [[lead-choice]]: how the taskmaster chooses the model and effort of the agent at a step with a `choose` request, where the project lets it and only for what it leaves at Default, the rules that refuse a choice, where it is kept, and when it counts.
- [[answers]]: how the taskmaster answers another agent's question with an `answer` request, its text on standard input, the rules that refuse an answer, the message file the app saves and the line that points the agent at it.
- [[round-limit]]: how the rounds of requested changes are counted, what happens at the round limit, the planning round that brings the planner in, and how a planning round the taskmaster began differs.
- [[questions]]: where each question an agent of a team asks stands, worked out from the log by `teamQuestions`: with the taskmaster, with a librarian, answered, sent to planning or with you; and who reads it.
- [[question-holds]]: which open question holds a team back, its phase and auto-merge, as each question's `holds`: every one, but the taskmaster's own once the before step is settled, and which readers take `holds` and which `open`.
- [[question-wait]]: how a question with the taskmaster, or with a librarian it asked, still comes to you, at once or after the wait, and which line the wait starts on.
- [[asking-a-librarian]]: how the taskmaster's `ask-librarian` request starts a read-only question librarian at no step of the path, the rules that refuse the ask and the librarian's answer, the brief it gets, and how its one answer comes back.
- [[question-librarian]]: a question librarian once it runs: the steps and rules its brief gives it, how the app knows one from the log, how it is kept off the team's path, when the app stops it, and its restart.
- [[agent-session-state]]: the states a team agent's session can be in, when an unlisted one counts as gone (`pastGrace`), what a stopped one does to the team, which decision reads which state, and why a lead's five-minute waits count only while it is idle.
- [[fixes-and-conflicts]]: how the app brings an agent back when a pull request cannot merge, when a fix is due, the checks limit, and how a conflict goes to whoever wrote the files, with the trial merge, the docs redo and its hold.
- [[stuck]]: when a running team counts as stuck, the other reasons a running team needs you, and Restart of a stopped or gone session.
- [[approval]]: how an approval is given, with a review account or through the event log, who approves a team's pull request, and what changes when your click on Merge is the approval.
- [[merge-gates]]: the gates a pull request must pass before the app merges it, what each gate switch leaves out, and how the after step, or in a led team the taskmaster's decision about it, holds the merge.
- [[merging]]: the Merge button, auto-merge, what a merge records, and what follows it: clean-up, the watch on the default branch and the issue list fetched again.
- [[issue-list]]: how a project's open issues are grouped and sorted, where the list sits in the right pane with the Auto queue switch at its top, Clarify on a row, how a row's buttons sit on its line, and how a pair is matched to its row.
- [[issue-list-fetch]]: when a project's issue list is fetched: the selected project while the window is focused, a project with a running or queued team in the background, on focus, and the fetches outside that rule.
- [[label-filter]]: how the Filter control narrows the issue list by label, which groups it never touches, where it is kept, and how it differs from the labels a project hides.
- [[label-colours]]: the colour of each label's pill: fixed colours for labels with a meaning, a palette picked by a hash for the rest, and the text on the fill.
- [[blocked-by]]: how a "Blocked by" line names an issue's blockers, when a blocker counts as open, and how Start when unblocked queues an issue behind them.
- [[roles]]: the role library: where roles are loaded from, when they reload, how code finds a role, which roles each project has on, and a role started from the agent bar with no issue.
- [[role-files]]: the format of a role file and each of its facts, what makes one invalid, the built-in roles and their facts, the rules for your own roles, and the example in your roles folder.
- [[briefs]]: what a brief holds and leaves to skills, how it is filled in, its layout, the brief built for the agent bar, and the Wiki and Skills paragraphs the app adds.
- [[brief-values]]: the values filled into a brief: each built-in role's, the sentences that stand in for a condition, the messages folder, the request and status commands, and your own roles' three.
- [[skills]]: the skills that ship with the app as one plugin, how a role names one and how a typo is caught, skills of your own, and what each shipped skill holds.
- [[planner]]: the built-in role at the before step: from the agent bar, on an issue from Clarify or the taskmaster's request, and at the round limit, its brief and reports, and the six rules by which it updates an issue.
- [[worker]]: the built-in role at the build step: its brief and its eleven steps, the rules it shares with the reviewer and the librarian, the rule of three, and who runs the pre-PR checks.
- [[reviewer]]: the built-in role at the review step: its brief and its steps, the five rules that decide what each finding becomes, and how its verdict is posted.
- [[librarian]]: the built-in role at the after step that keeps the wiki: what it may change, its steps when it files what an issue taught, and how it is read-only from the agent bar and for a question.
- [[wiki]]: where a repo's knowledge lives and who changes it, what goes in the wiki and what stays in `CLAUDE.md`, other docs and Claude's memory, the shape of a page, the rules that keep it small and true, Known debt, how a wiki starts, several repos, and how this one was moved from `docs/design.md`.
- [[sign-off]]: what the worker and the reviewer leave on an approved pull request for the librarian: which briefs get the Sign-off section, its exact format, what each role does with it, and what the app reads of it.
- [[team-records]]: what the app keeps about a team, its assignment with the taskmaster's choice and when it is read, where a new team record is built, and what a queued team, a pair and a team that clarifies each add.
- [[checkout-slots]]: the working copies teams use, the slot saved on the team's record before its first agent starts, how one is prepared on an issue's branch, released after a merge or freed after a stop, and the trial merge.
- [[agent-commands]]: the commands an agent or a chat runs, and the edit guard Claude Code runs for a team's agent, where the rules of a request are, the opening and the flag reader they share, how the app writes their command lines and allow rules, and how they are built into shared chunks, shipped and tested.
- [[report-command]]: how an agent runs the report command from the line its brief gives, what the command checks before it appends a report, and what it leaves to the app.
- [[request-command]]: how the taskmaster, or a question librarian, runs the request command, its forms, what it checks, the request line, the app's two answer lines, what it prints and how long it waits.
- [[security]]: what keeps the window, the commands and your working copies safe: no port, a locked window, a strict content policy, links in the system browser, the one shell command line, text from GitHub drawn as text, no tokens on disk, and the decision to keep a team's agents in their checkout.
- [[edit-guard]]: how the edit guard keeps a team's agents in their checkout: the `PreToolUse` hook Claude Code runs before each Edit, Write and NotebookEdit, what it allows and refuses, what the agent and the timeline see, how it fails, and what it does not guard.
- [[stack-and-tooling]]: the tools the app is built with, the React Compiler lint rules in the window and the way through them, how the macOS app is packaged and installed, and how its version is worked out from git.
- [[testing]]: the three kinds of tests and what each covers, that every temporary folder a test makes is removed, who runs the pre-PR checks and which files they read, the fake programs and how they pick a rule, that the code under test runs commands with the run's environment, what keeps a test run started by git, such as `git bisect run`, off the repository it was started in, and where the tests are.
- [[failing-checks]]: how to tell a test that fails on `main`, on a Mac under load or on one that slept from a failure of your own change, how to run it on `main` when your brief makes other folders read-only, how to bisect over a fix that is not merged yet, which changes can fail an end-to-end test, the git error a passing unit run prints, and the specs that failed under load.
- [[test-folders]]: how a test's temporary folders are removed, passed or failed: the run folder each run gets as `TMPDIR`, which holds the test's project, the sweep of stale folders, the check that fails a run that left one, how a test makes and removes its own, and the git repository variables the same setup drops.
- [[test-helpers]]: the helpers tests share in `test/helpers/`, the one build of the agent commands, the one reader of a parse result and the one parsed role file, the builders that stay in their test file and when a copy becomes an issue, why a window test cannot import a helper, and how a test keeps a fake's rules when it changes them.
- [[team-test-builders]]: how the main-process tests build a team's data: the agents pane's view of a team and a question in it, the facts and pull request head of `team.test.ts`, and the service, team source and team agent of `agents.test.ts`, with their defaults.
- [[team-log-builders]]: how the main-process tests build a team's log in `test/helpers/events.ts`: a line of it with `agentEvent` and `appEvent`, the lead asking a librarian with `askedLibrarian`, a led team up to its approval with `ledApproval`, and the wrappers and clocks each test file keeps.
- [[pair-service-tests]]: how a test of `PairService` in `src/main/pairs/service.test.ts` starts, with the project and fakes each test gets and the logs read as the follower would, the builders of a report, pull request #12 at a head, green or failed checks and a team in review, and how a test makes an agent's start fail.
- [[skill-and-brief-tests]]: how a test reads a shipped skill with `shippedSkill` or cuts one step out of a brief with `stepOf`, what a shipped skill's test refuses, and the debt in both.
- [[end-to-end-tests]]: how the Playwright tests launch the real app with a window that is never shown, three files at a time, and remove what a launch made, the variables for tests, which spec covers what, and how to put screenshots of the window on a pull request.
- [[end-to-end-helpers]]: the helpers the end-to-end specs share in `e2e/`, what each file holds, `newChat` and `stopAgent`, which start a chat and stop an agent from the agents pane, `agentsPane`, `issuesPane`, `issueView` and `columnNames` for the window's panes and the agent bar's columns, where the helpers for a project's setup, the fake `gh`, the fake agents, the first team and the terminal are, `colours.ts` with its one colour probe and the View > Appearance helpers, and the copies in specs that should call them.
- [[end-to-end-setup]]: how an end-to-end spec makes a project with `setup` and removes it with the one `cleanup()` it returns, and adds a folder to the app with `addProject`, which leaves the worker and the reviewer on, or every role with `fullSuite`, through the one stub of the folder dialog that picks a folder.
- [[end-to-end-terminal-helpers]]: how an end-to-end spec finds the shown terminal and reads it with `shownTerminal` and `terminalText`, types a line with `typeLine`, writes through the app with `writeToTerminal`, also to a hidden terminal, opens a development terminal on the fake tty with `openFakeTerminal`, and types `window.hecaton` with `HecatonApi`.
- [[end-to-end-settings-helpers]]: the helpers the end-to-end specs open, change and save a project's settings with, `openSettings`, `saveSettings`, `autoMergeByDefault`, `switchRolesOn` and `switchRolesOff`, and the places that keep their own steps in the dialog.
- [[recording-notifications]]: how an end-to-end spec keeps the system notifications and the Dock badge off your screen with `recordNotifications`, reads what the app showed and clicks a notification, and the specs that do not call it yet.
- [[fake-agents]]: how the fake `claude` plays a team's agents, and a chat, in the end-to-end tests from a script, a chat that starts idle and how a spec stops it, the record it keeps of each request they ran, and `script`, `requests` and `typedByRole`, with which a spec writes the script and reads back what happened.
- [[fake-gh-helpers]]: how an end-to-end spec shows pull request #12 on the fake `gh` with `pullRequest` and `shownRules`, takes it to a merge with `mergeableRules` and reads the merges with `merges`, lists an issue with `ghIssue` and `ghLabels`, and the `github` rules for issue #3, `SHA1`, `SHA2` and `wikiConflict`, all in `e2e/fix-setup.ts`.
- [[first-team]]: how an end-to-end spec reads the selected project's id, its first team's record and the paths of the team's event log, pairs file and folder from the app's data folder, and runs the real report command as one of the team's agents, with `firstTeam` and `REPORT`, and the reads of the data folder that stay in specs.
- [[measuring-the-window]]: why an end-to-end test must not depend on the window's size, how a test measures the window with `boxOf` and `within` and no DOM types, and how it checks that something moves and stands still with reduce motion.
- [[claude-code-sessions]]: what was checked by hand about Claude Code's background sessions: starting, listing, attaching, stopping, resuming, a session's transcript, names, the trust prompt and the environment.
- [[claude-code-terminal]]: what was checked by hand about Claude Code in the app's terminals: the screen, typing, resizing, scrolling, the alternate screen of `claude attach`, Shift+Enter, `/theme` and the colour queries.
- [[claude-code-models-and-effort]]: what was checked by hand about `--model`, `/model`, a restart on the same conversation, `--effort` and `CLAUDE_EFFORT`.
- [[claude-code-status-line]]: what was checked by hand about the status line command, its JSON and the rate limits.
- [[claude-code-permissions]]: what was checked by hand about permission prompts: `--allowed-tools`, hand-offs typed by the app, a request on standard input, Read rules, a `PreToolUse` hook that refuses an edit, and how Claude Code reads a hook's exit.
- [[claude-code-plugins]]: what was checked by hand about loading the app's skills as one plugin folder with `--plugin-dir`.
