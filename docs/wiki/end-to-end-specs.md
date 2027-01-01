---
title: End-to-end specs
summary: Which end-to-end spec covers what, why a check through the real app is made in one spec, what does not count as a copy, and how to find a check elsewhere before a test goes.
updated: 2027-01-01
---

## What it does

`e2e/` has a spec for each part of the app. This page is the map of the
specs that cover the flow and the cases a unit test cannot show, and the
rule that keeps the suite from making one check twice. How a spec launches
the app, the variables for tests and how to run them are on
[[end-to-end-tests]].

## Where the code is

- `e2e/*.spec.ts`: the specs, run by `npm run e2e` ([[end-to-end-tests]]).
- `e2e/launch.ts`, `e2e/pair-setup.ts`, `e2e/fix-setup.ts` and
  `e2e/colours.ts`: the helpers they share ([[end-to-end-helpers]]).

## How it works

**Which spec covers what.** These cover the flow and the cases a unit test
cannot show:

| Spec | What it covers |
| --- | --- |
| `flow.spec.ts` | The whole flow: the button path through a round of changes, the auto path held back by a blocker in another repo, still with no merge 12 s on and merged once it closes, and the after step with the librarian, with something to file and with nothing |
| `worker-only.spec.ts` | The reviewer switched off: one agent, merged through the button (#198) |
| `fixes.spec.ts` | Failed checks after an approval, and a conflict in a wiki page that goes to the librarian |
| `stuck.spec.ts` | A stuck team, and a failing default branch that holds an approved team |
| `explain.spec.ts` | **Explain** on a running team: a double click starts one explainer with the fixed first prompt and the Read rule for the team's folder, on your default model, with the worker's output written; it is listed with the chats, "Explain #3" on its second line, and the next click opens it and starts no other (#305, [[explainers]]) |
| `early-output.spec.ts` | A terminal that prints before the window listens (#97) |
| `reload.spec.ts` | A reload while a chat's answer is on its way: each line shows once (#118), and the new terminal does not answer the old one's queries (#127) |
| `shift-enter.spec.ts` | Shift+Enter sends a new line, not a carriage return, and Enter still sends one (#147) |
| `chat-name.spec.ts` | A new chat names itself after your first request, and a name from **Rename** wins (#144) |
| `agent-name.spec.ts` | Every agent names itself (#532, [[chat-names]]). An agent from the bar starts with the naming part and its allow rule, names itself after your first request with its role on the line under its name, keeps the name across a stop and a restart from Done and a restart of the app, and **Remove** forgets it and deletes its name file. A team's worker names its own part of the work, shown under the team's heading with "Worker" on the line under it and in the terminal title, what needs you calls it "Worker (Mirror test plan)", and **Stop** deletes the team's name files |
| `status.spec.ts` | The built status command on a team's status file, in review and after the approval (#210) |
| `keep-in-checkout.spec.ts` | The edit guard (#300): **Keep agents in their checkout** on by default with its text, a team's worker started with the `PreToolUse` hook for its checkout, whose command, run by the spec through `/bin/sh` with a Write to a file in your home folder, outside the checkout and every temp folder (#616), refuses it and puts "Blocked an edit outside the checkout" on the timeline under the worker; with the setting off, the worker starts with no hook ([[edit-guard]]) |
| `keep-awake.spec.ts` | Keep awake on and off against the fake `caffeinate`, which, like the real one with `-w`, ends when the app does, and kept across a restart (#114) |
| `appearance.spec.ts`, `appearance-switch.spec.ts` | View > Appearance and the Light, System and Dark switch, with an open terminal and across a restart (#157, #163, #171) |
| `project-tabs.spec.ts` | The selected project tab joined to the agent bar, in light and dark, and a tab under the pointer (#182). With projects added until the row overflows, at the window's minimum size: `+`, both usage bars and **Settings** inside the window, the wheel and a sideways swipe, the thin thumb, and the selected tab kept in view after a selection, a click and a move from the keyboard, and a drag on the scrolled row (#485) |
| `activity.spec.ts` | The mark on a tab that is not selected (#495, #502, #510): a running team's turning ring and its words while an agent works, standing still with reduce motion, the still dot while every agent waits, next to the count of what needs you, and gone on the merge; and an idle chat's still dot, gone once the chat is stopped ([[project-activity]]) |
| `agent-bar.spec.ts`, `effort.spec.ts` | The Effort field looks like the Model field, in the agent bar, in **Model and effort** and in the settings (#179) |
| `scrollbar.spec.ts` | A terminal shown again after it was hidden follows its output and scrolls with its scrollbar (#188), also when xterm resumes its renderer late, after a switch of projects and after the window shrank while it was hidden (#500, [[hidden-terminals]]) |
| `taskmaster.spec.ts` | A new project's team begins with the taskmaster alone on Start (#326). A led team (#211): the taskmaster alone while the strip says "deciding", a skip of the before step through the worker, the reviewer and Merge to a cleaned-up team, and a start of it whose planner asks you before the worker starts, each with the pane's order and the timeline. A worker that fails wakes the taskmaster, which sends the issue back to planning, and the worker reads it again when the planner is done; a taskmaster that makes no request needs you until it decides (#212). Once the pull request is approved and signed off, the taskmaster gets its line once and Merge waits for it: a skip of the after step merges with no librarian, and a start brings the librarian in, which files before the merge (#219). With the taskmaster's choice switched on in the settings dialog and the worker at Default, the taskmaster chooses `sonnet` and `high`, and the worker starts with `--model sonnet --effort high`, which its row and the timeline show (#432, [[lead-choice]]) |
| `questions.spec.ts` | A led team's questions (#213): the taskmaster answers the worker's first question with the real request command and passes the second on. Only the second needs you, on the taskmaster (#544), with one notification, the team's only needs-you mark, the tab count and the Dock badge, and its click opens the taskmaster's terminal. You answer there, the taskmaster passes your words on with the answer request, and the Questions list says "answered" with them. It checks the badges, the strip, the Questions list and exactly what the app typed. A second test leaves a question unanswered past the shortened wait, and it comes to you on the worker with "The taskmaster did not answer." |
| `ask-librarian.spec.ts` | A led team's question looked up (#220): the worker asks the taskmaster, which asks a librarian with the real request command; the app saves the question's file, starts `librarian-q1`, which answers the taskmaster, types the answer's line to it and stops the librarian, and the taskmaster passes the answer on. It checks the files, the strip's "with a librarian" and what the librarian found, the librarian stopped with Restart, the timeline, that nothing needs you, and exactly what the app typed |
| `project-roles.spec.ts` | Project roles (#533): a repo's role is listed in its project only, on, and starts from the bar on its step's brief while an issue's team stays built in. A led team's taskmaster picks one, `gamedev`, at build with the real request command; it builds the issue on the worker's brief with its own skill, shows by its title with its own emblem, is reviewed and merged, is stopped in the clean-up, and no worker ever starts (#222, [[lead-pick]]). In a base folder of two repos, a bar start of a project role passes the app's skills and then its repo skills plugin, only a manifest and a link to its own repo's skills, while the worker gets the app's alone (#538, [[skills]]). Its own icon, kept to simple shapes, in the bar and on its tile, and its letter with the reason when its drawing is wrongly sized (#534, [[role-drawings]]) |
| `role-packs.spec.ts` | Role packs (#600, [[role-packs]]): two role files picked at once with Load role…, a role file picked twice kept once, a file that is no role a row with its reason, and Remove before Save; no "Roles from other projects:" and no Add, the two buttons and the note under them; a loaded role in the bar with its icon, the skills of the folder above its file linked into its session, nowhere in the project whose repo holds the file, loaded by a third project with a file outside any git repo, a change reaching both projects, kept across a restart, its row with the reason once its file is gone and back with the file, and Remove saved. A led team's taskmaster has the loaded role in its brief, its pick is accepted, and a pick of one whose file is gone or that the project never loaded is refused |
| `auto-queue.spec.ts` | Auto queue (#430) against the fake `gh`: with the switch on, a Ready issue starts and a Blocked one waits for it with the "auto" mark, an `idea` issue and one from someone who cannot push are left alone, the team's log starts with `auto-queued`, an issue that appears later is queued after the next fetch, and turning it off leaves the queue as it is ([[auto-queue]]) |
| `clarify.spec.ts` | Clarify starts a planner alone on an issue, which asks you and updates it (#206), and Start and Clarify sit one gap apart at the right of a row with a short title ([[issue-list]], #310) |
| `open-folder.spec.ts` | `hecaton <folder>` (#303), as a launch with `args` and as a second start with `startAgain` while the app is open: a subfolder of a repo in a folder of repos selects that project, a base folder inside another project's selects the nearer project, and a base folder its own; a folder that is no project is added, at its git repository's top folder at start and as it is in the open app; a plain second start changes nothing; and a missing folder adds nothing and shows its message, also when it was sent before the window loaded ([[hecaton-command]]) |


How the window should look, which these specs check, is on [[window]],
[[project-tabs]], [[agent-bar]], [[icons-and-emblems]], [[keep-awake]], [[colours-and-themes]]
and [[label-colours]], and the panes on [[agents-pane]], [[badges]],
[[terminal-pane]], [[issue-view]], [[issue-list]] and [[usage-bar]]. How a
spec measures it is on [[measuring-the-window]].

**A check through the real app is made in one spec (#593).** Launches of
the app, and waits on its timers, are what make the suite slow. So a test
goes when each of its checks is already made elsewhere: by another spec
through the real app, or by a unit test where another spec already runs the
same wiring, as `e2e/answer.spec.ts` runs the request command's refusal. A
check that only the test going made moves into the spec that stays.

**What is not a copy** (#590): a unit test and an end-to-end test of the
same behaviour, when the end-to-end test checks the wiring (the IPC, the
window, the report command or the fakes through the real app); tests that
look alike on purpose, one case each; tests that skip on one system and run
on the other ([[tests-on-windows]]); and a slow test that is the only check
of what it checks.

## Decisions

- 2027-01-01 (#593): five end-to-end tests went, and `automerge.spec.ts`
  and `requests.spec.ts` with them, since another spec makes each of their
  checks through the real app: the "needing you" test of `flow.spec.ts`
  (`strip`, `needs`, `round-limit`, `clarify` and `questions`), both tests
  of `automerge.spec.ts` (`gate-switches`, flow's auto path and the merge
  specs), the "Planner off" test of `planner.spec.ts`, and
  `requests.spec.ts` (`answer`, with the rest unit tested). The Planner test
  was written for #205's "off in a new project", which #326 replaced, and
  passed only because `addProject` switches the Planner off
  ([[end-to-end-setup]]). The one check automerge made on its own, a 12 s
  wait before "nothing merged" while a blocker is open, moved into flow's
  auto path. `appearance.spec.ts` lost its restart, which
  `appearance-switch.spec.ts` makes. Ruled out: keeping them, six launches
  of the app with waits of 6 s and 12 s and two tests with a 90 s timeout,
  for no check of their own.

## Gotchas

- **Before a test goes, find each of its checks in a spec that stays**, by
  file and test name, and read the assertion there. #593 said
  `e2e/roles-settings.spec.ts` checks the Planner's description and skills
  in its row under Roles; it checks only "Built-in" and the switch (Known
  debt).
- **A check that something did not happen waits past a look of the
  reconciler**, which runs every 10 seconds ([[reconciler]]). The auto path
  of `e2e/flow.spec.ts` waits 12 s before it checks that nothing merged.
  That is 40% of a test's 30-second limit on the Mac, so the test sets
  `test.setTimeout(90_000)`.

## Known debt

- 2027-01-01 (#601): no end-to-end test shows the Planner's description or
  its "Skills of the role" line in its row under Roles:
  `e2e/roles-settings.spec.ts` checks only "Built-in" and the switch for
  the Planner. It was let go: the description is unit tested in
  `src/main/roles/builtin.test.ts`, the skills reach the brief in
  `e2e/planner.spec.ts`, and the row shows both for other roles in
  `roles-settings.spec.ts`, `settings.spec.ts` and `librarian.spec.ts`.
