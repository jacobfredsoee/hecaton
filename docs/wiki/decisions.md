---
title: Decisions
summary: The 43 numbered decisions of the design and why, cited by number in code and issues.
updated: 2026-12-19
---

The numbered decisions of Hecaton's design, each with its reason. Code
comments, issues and the pages of this wiki cite them by number, such as
"decision 19", so a number never changes. Decisions 1 to 24 date from
2026-12-11, when the app was designed, and 25 to 43 from the roles round on
2026-12-14 (#193). A row that a later one changes names it. The project's
words are in [[glossary]].

How this page is kept:

- A change to a numbered decision rewrites its row here, and is dated under
  Decisions on its topic page, with its issue.
- A decision made after the move into this wiki (#221) gets no number. It goes
  under Decisions on its topic page, dated, with its issue.
- During the move, a dated entry whose topic page was not written yet waited
  in [[waiting-decisions]]. Since #276 every page is written.

| # | Decision | Why |
| --- | --- | --- |
| 1 | The app manages the machine it runs on. Only the laptop is built now. | Memini's reviewer needs the simulators, which only exist there. |
| 2 | A project is a base folder. Its repos are the folder itself or its direct children. All sessions start in the base folder. | Sessions then get the base folder's memory and settings, and can read every repo. |
| 3 | One pair takes one issue in one repo and opens one pull request. Other repos are read-only context. | The whole protocol (verdict, CI, merge) is defined per pull request. |
| 4 | A worker that needs a change in another repo files an issue there, adds a "Blocked by" line to its own issue, reports it, and stops. | Keeps every pair inside one repo. |
| 5 | "Blocked by" always locks the merge. It also locks the start, with a "start anyway" override. Changed by decision 29. | Merging early breaks production in projects that deploy on merge; starting early only risks rework. |
| 6 | The app is the controller: it starts sessions, delivers hand-offs, merges and cleans up. | The merge gate belongs in code, and the reviewer stays independent because the worker never briefs it. |
| 7 | No supervisor agent. | A timer over the event log finds the same stalls without a third session. Left out to reduce scope. |
| 8 | Agents report their state through a small command into an event log. | An idle session is ambiguous: it may be waiting for its peer or for you. Reports remove the ambiguity and carry the question. |
| 9 | Every session is shown in a real terminal inside the app, with a way to switch between them. | You need to talk to them, and rebuilding Claude Code's interface would be large and brittle. |
| 10 | Merging is a button plus an auto setting: a per-project default (off) and a per-pair switch. The same gates apply to both. There is no "merge anyway". Changed by decision 29. | Projects carry different risk. Every merge the app makes has passed every gate. |
| 11 | Per project: "teams at once" (default 1). Each running pair has its own checkout. Worktrees are created only when needed and are reused. A project can let the first pair use the main checkout. | Fresh worktrees are slow and large in projects with native builds. |
| 12 | Worker and reviewer share the pair's checkout, in turns. | They strictly alternate, so the reviewer builds from what the worker pushed without a second install. |
| 13 | Approval counts when it comes from the project's review account, or else from the reviewer session's token-bound report. | Stops a worker from approving its own pull request by accident where no bot account exists. |
| 14 | After three rounds of requested changes the pair stops and asks you. Refined by decision 33. | A worker and reviewer that disagree must not loop forever. |
| 15 | This computer only. The app opens no network port. | The window contains live terminals running as you. |
| 16 | Electron with TypeScript throughout. | A real app with no port, the most proven embedded-terminal stack, one language, and Playwright can drive the real app in tests. |
| 17 | Sessions the app starts use your normal permission mode (currently `auto`). No mode is bypassed. Only the app's own commands, and the reading of a team's message files, are allowed to run with no prompt (`--allowed-tools`). | Same trust level as the sessions you start by hand. An agent must not stop on a prompt to run the app's commands or to read an answer. |
| 18 | The app stores only what it needs per project. Project rules stay in each repo's `CLAUDE.md` and in Claude's memory. Refined by decision 36. | One place for rules such as "check both simulators when reviewing". |
| 19 | Hand-offs are delivered by the app as a fixed line typed into the waiting session. | Deterministic, testable, and cannot be lost. The line carries no text written by the other agent. See the note below. |
| 20 | Every agent has a role, and a role is one file: a few facts and a brief. In the beta an issue's path is fixed: worker, reviewer, merge. Since the roles round the path is decision 26. | Each agent starts with the instructions for its job, and adding a role means adding a file. A configurable path can come later without a rewrite. |
| 21 | The beta loads the built-in roles plus your own roles from a roles folder. Your own roles can be started and talked to, but cannot take part in an issue's path. Since #201 they start from the agent bar, while a project has them on (decision 43); from #139 until then the window did not start them. Completed by decision 42. | A planner or a taskmaster can be tried as a plain file. Roles in the path change whose approval counts, which needs more design. |
| 22 | The app does not use the `duo` skill. The skill stays installed, and built the beta. | The roles replace it. Nothing is deleted. |
| 23 | A team's make-up is an assignment: the roles, a model and an effort for each, and the kind of checkout. The app writes a default assignment: in the beta worker and reviewer, since #198 the roles the project has on. The controller carries out assignments and reads role facts, never role names. Narrowed by decision 35: the taskmaster decides which steps run, and, in a project that lets it, the model and effort of a role left at Default (#432). | The endgame is a taskmaster that writes the assignment per issue (#211). Carrying it out is then unchanged. |
| 24 | Agents never start other agents themselves. An agent that wants one started asks the app, which checks the request against your limits and starts it. | Every agent stays a visible session with its own terminal, a confused agent cannot start ten others or skip the reviewer, and the merge gates stay in code. |
| 25 | A team with a taskmaster is led by it, but the taskmaster carries no messages. The app still delivers the routine hand-offs, and worker and reviewer talk through the pull request. The taskmaster starts the steps and makes the judgement calls. | An agent as a relay costs a turn for every hand-off, may soften what the reviewer said, and stops the whole issue when it stalls. |
| 26 | An issue's path has a fixed order of steps: before (planner), build (worker), review (reviewer), after (librarian), merge. A role file names its step. The taskmaster may skip a step that is optional, and may go back to an earlier one. | The order and the gates stay in code, where no agent can talk around them, and the app stays one state machine that can be tested. Going back covers a worker's question that needs planning. |
| 27 | Start begins with the taskmaster when the project has that role on. Otherwise it runs the steps the project has on, without the planner. | No second button and no question at every start. A project can keep the plain pair, and the planner and the librarian are useful before the taskmaster exists. |
| 28 | The worker is the one role every project has. Every other role is switched on or off per project. Since #326 a new project has every built-in role on and your own off, and the projects added before keep the switches they had ([[project-settings]]). | An issue always needs someone to do the work. Nothing else is needed by every project. |
| 29 | Each merge gate has a switch per project, all on by default. With the Approved gate on and no role whose approval counts, pressing Merge is the approval and auto-merge is not offered. With it off, a worker-only project can merge by itself on green checks. | Projects carry different risk, and Jacob wants a project that needs no review. Changes decisions 5 and 10: a gate can be switched off for a project, but a gate that is on can still not be bypassed. |
| 30 | In a team with a taskmaster, a question from any agent goes to the taskmaster. It answers it, asks a librarian, brings in the planner, or passes it to you. | Most questions do not need you. The ones that change what is built end up in the issue. |
| 31 | An answer from one agent to another is a message file, and the app types a fixed line that points at it. | Decision 19 holds: no text written by an agent is typed into a terminal. |
| 32 | The planner talks to you live in its terminal, one question at a time with a recommendation, after reading the issue, the wiki and the code. It writes the outcome into the issue. Started from the agent bar it turns an idea into issues. There is no separate role for planning a feature. | A question often depends on the last answer, so a round trip on GitHub for each is slow. Making an issue clear and making issues from an idea are one job. The role was first called the refiner, then the interviewer. |
| 33 | After `maxRounds` rounds of requested changes the issue goes back to a planning round with you, and the count starts over. The taskmaster does not rule between worker and reviewer. | A deadlock means the issue was not well defined. Refines decision 14: with the planner on, "asks you" is a planning round. |
| 34 | The taskmaster plans when it would have to guess what you want, not when something can be looked up. A problem that is described clearly is enough, even with no stated "done". An issue labelled `needs:jacob` is always planned first. | Planning costs your time. It is there to catch an issue that drifted or was written too vaguely, and should be rare. |
| 35 | The taskmaster does not choose models, effort or the checkout. The project's settings hold. Since 2026-12-17 (#432) a project can let it choose the model and effort of a role the project leaves at Default, before that role's agent first starts; off by default, and a role with its model or effort set keeps it ([[lead-choice]]). | Defaults are to be respected, and the default model on a small issue costs little. The exception: the `tech-debt` issues are many and small, and the strongest model at the highest effort on each spends more than they need. Narrows decision 23: the taskmaster's part of an assignment is which steps run, and where the project lets it, the model and effort of a role left at Default. |
| 36 | A repo's knowledge lives in a wiki in the repo, `docs/wiki/` unless the project's settings name another folder (#214): linked Markdown pages that Obsidian can open and that do not depend on it. `CLAUDE.md` holds the short rules and points at the wiki. Claude's memory is yours, per computer, and no part of it. | One home for knowledge, written for agents and people, reviewed like code and shared with whoever clones the repo. Refines decision 18. |
| 37 | As part of an issue only the librarian writes the wiki, in the issue's own pull request, and the reviewer signs it off. Every change to the wiki goes through the librarian, also a small fix during a review: a finding about the wiki or the docs goes under "Wiki errors" in the reviewer's sign-off and never requests changes of the worker (#290). An issue that is about the wiki is the worker's work like any other. | A wrong note spreads to every agent that reads it, so it is reviewed. Wiki and code never disagree on the default branch. A review that asked the worker for a wiki fix would never end: the worker leaves the wiki to the librarian, and the librarian starts only after the approval. |
| 38 | Worker and reviewer end an approved issue with a sign-off on the pull request, and the librarian files it. Nits and debt go into the wiki as known debt, not into issues. The one exception is duplication that meets the rule of three: a third copy is filed as an issue labelled `tech-debt` (#236). | The setup gets better with every issue, and the list of open issues stays short. Clearing debt is a job you start. A third copy is the moment to share the logic, and the sharing gets a review of its own instead of riding along in another issue's pull request. |
| 39 | A conflict in code is the worker's to resolve, a conflict in the docs the librarian's. The app looks at which files conflict before it brings anyone back. | Each role resolves what it wrote. |
| 40 | A brief is a role's identity and protocol, and names the skills to reach for. Skills hold the craft. The app ships the skills of its built-in roles and loads them into its own sessions only. | The protocol changes with the app; craft can be reused. Your own skills and your other sessions are not touched. |
| 41 | There is one library of roles for all projects: the built-in roles and your own. A built-in role cannot be edited, but a project can give it more skills. | A copied and edited brief would keep an old protocol when the app changes. More skills give a project its tailoring without that risk. |
| 42 | Every role a project has on is in the agent bar and starts with one click, with no issue. Its emblem is also shown small next to each of its agents. | You can talk to any role, such as a reviewer about how it would review, and you see at a glance what is running. Completes decision 21. |
| 43 | Your own roles start from the agent bar only, for now. The path is built on role facts, so they can join it later. | Jacob has no role of his own yet, and two roles at one step raise questions that are easier to answer with a real case. |

**Note on decision 19.** The interview first settled on worker and reviewer
messaging each other directly. Writing the design down showed a better fit with
decisions 6 and 8: the event log already records every hand-off, so the app can
deliver it. Jacob confirmed this on 2026-12-11. The agents may still message
each other to clarify something, but nothing depends on it.
