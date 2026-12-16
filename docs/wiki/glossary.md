---
title: Glossary
summary: The project's words, one term for one thing.
updated: 2026-12-16
---

The project's words. Use these terms in the pages, and add a term here when a
page needs a new one. A decision cited by its number is in [[decisions]].

| Term | Meaning |
| --- | --- |
| Project | A base folder you added to the app. Projects are isolated: they share nothing but the role library (decision 41). |
| Repo | A git repository in a project: the base folder itself, or a direct child folder. |
| Data folder | Where the app keeps everything it stores: `~/Library/Application Support/Hecaton/` on macOS, or `Hecaton Dev/` beside it for a run from the source folder. See [[data-on-disk]]. |
| Issue key | `owner/repo#number`. Unique across a project's repos. |
| Issue list | The open issues of every repo in a project, in five groups: Running, Queued, Ready, Blocked and Has open PR. See [[issue-list]]. |
| Blocker | An issue named on a "Blocked by" line of another issue's body. It is open until its issue is closed. See [[blocked-by]]. |
| Role | The job an agent has, defined by a role file: a few facts and a brief. Built in are the taskmaster, the planner, the worker, the reviewer and the librarian. You can add roles of your own. |
| Role library | Every role the app has loaded: the built-in ones and your own, as one list (decision 41). Kept by `RoleLibrary` in `src/main/roles/loader.ts`. See [[roles]]. |
| Skill | A Claude Code skill: a reusable piece of know-how. A role can list the skills it uses, and a project can give a role more. |
| Shipped skill | A skill that ships with the app, in `resources/skills/<name>/SKILL.md`. The folder is one Claude Code plugin, `hecaton`, so inside a session the skill is `hecaton:<name>` ([[claude-code-plugins]]), and a role names it that way ([`docs/design.md`](../design.md#13-roles), section 13). Tests read one with `shippedSkill(name)`: see [[test-helpers]]. |
| Session | One Claude Code background session, started and owned by the app. See [[sessions]]. |
| Chat | A session with no role that you start from the agent bar (Generalist). It names itself from what it is about, unless you rename it (#115, #144). See [[chats-and-talks]]. |
| Talk | A chat about one issue, started with **Talk about it** on the issue view (#123). See [[chats-and-talks]]. |
| Unlisted session | An agent's session that the app started, by its id, and that the session list does not have. The list includes stopped sessions, so the session was removed, has died, or was started a moment ago. See [[agent-session-state]]. |
| Grace | How long an unlisted session counts as just started: `UNLISTED_GRACE_MS`, 45 seconds from its start. `pastGrace` says when it is over. See [[agent-session-state]]. |
| Gone | An unlisted session past the grace. The window's agent state calls it `vanished`, and shows it as "session gone". See [[agent-session-state]]. |
| Session marker | An environment variable that marks a process as running inside a Claude Code session, such as `CLAUDECODE` or any `CLAUDE_CODE_*`. The app removes them before it runs `claude`. See [[claude-code-sessions]]. |
| Hand check | A check of how the real Claude Code behaves, made by hand with throwaway `hecaton-probe-*` sessions, as `CLAUDE.md` says. What it finds goes on the `claude-code-*` page it belongs to, with the Claude Code version and the date. |
| Team | The agents working on one issue, plus their checkout and event log. The window says "team" for any of them (#199). A team of one planner, started by **Clarify**, clarifies its issue and has no checkout (#206). See [[teams]]. |
| Pair | A team of one worker and one reviewer, or the worker alone in a project that has its reviewer switched off (#198). The code and the data on disk say "pair" for any team, a planner's from Clarify too (#206); the window says "team" (#199). |
| Team record | What the app keeps about one team, a `PairRecord`: its issue, repo, assignment, agents, slot, branch and status. A project's records are one file, `pairs/<project-id>.json`. Every new one starts from `newTeamRecord`. See [[team-records]]. |
| Queue | A project's teams waiting for a place under "Teams at once", first in, first out (#100), and those waiting for their blockers with **Start when unblocked**, which have no place in line (#117). See [[queue]]. |
| Assignment | What a team is made of: which roles take part, on which model and effort each, and which kind of checkout. |
| Checkout slot | A working copy a team uses: a git worktree, or the repo's main checkout. See [[checkout-slots]]. |
| Event log | An append-only file per team where agents and the app record what happened. |
| Status file | A team's `status.json` in its folder: where its issue stands, written by the app for the status command. See [[status-command]]. |
| Agent command | A command the app gives a session to run, built from `src/cli/`: the report, request, status and chat-name commands. They share one opening. See [[agent-commands]]. |
| Allow rule | A tool rule a session is started with, in `--allowed-tools`, so it runs one of the app's commands, or reads its messages folder, with no permission prompt. Built in `src/main/events/command.ts`. See [[claude-code-permissions]]. |
| Mistake of shape | Arguments an agent command cannot take: a flag missing or unknown, or a value of the wrong form. The command says what to fix, writes nothing and exits 2. See [[agent-commands]]. |
| Reconciler | The app's run that reads every team's record, log, sessions and pull request and takes its next step, in seven steps from Start to the clean-up after a merge (decision 6). It runs every 10 seconds and when something changes. See [[reconciler]]. |
| Hand-off | A fixed line the app types into an idle session to tell its agent to act: a pull request was opened or updated, a verdict was posted, the planner is done (also to an agent whose question went to planning, #213), the head cannot merge (failed checks, a conflict), a request brought the agent back, its question was answered, or, to a taskmaster, another agent of its team failed (#212), has a question (#213), or the pull request is approved and signed off and it decides whether the librarian runs (#219). `decideTeam` decides them; each is typed once, only into an idle session, and recorded as `handoff-delivered`, and one that waits for a stopped session shows "A hand-off is waiting", except the after step's line, which is not handed off to a lead that cannot act: the librarian runs instead. The line carries no text written by another agent (decision 19). Which is due when is on [[hand-offs]], and how it is typed on [[typing-into-sessions]]. |
| Gate | A condition that must hold before a merge. See [[merge-gates]]. |
| Merge hold | The wait of a team's merge for its role at the after step, the librarian, to report (#217). In a led team it waits first for the taskmaster, until the librarian is started or the taskmaster's skip of the after step lets it go (#219). It stands next to the gates but is not one: it has no switch. See [[merge-gates]]. |
| Gate switch | A project's setting that turns one merge gate on or off (#197, decision 29). See [[project-settings]]. |
| Approval that counts | A role whose file says `approval-counts: true`. The Approved gate reads the verdicts of the agents of such a role. Built in, only the reviewer has it. See [[approval]]. |
| Approvers | The agents of a team whose role's approval counts, or for a team not started yet, the roles it would start whose approval counts. What `whoApproves` takes as a number. |
| Who approves | `nobody`, `team` or `you`: the answer of `whoApproves`, and the type `Approver`. See [[approval]]. |
| Test folder | A temporary folder a test makes, whose name starts with `hecaton-`, such as `hecaton-e2e-XXXXXX`. Every one is removed, passed or failed, and a run that leaves one fails. See [[test-folders]]. |
| Run folder | The temp folder of its own that a test run, `npm run test` or `npm run e2e`, gets as `TMPDIR`: `hecaton-run-XXXXXX`, removed when the run ends. See [[test-folders]]. |
| Script step | One entry of the script from which the fake `claude` plays a team's agents, or a chat, in an end-to-end test, the type `Step` in `e2e/fix-setup.ts`: what one role reports and requests, or the name a chat gives itself (`chatName`), when its session starts or a line is typed into it. Not a step of the path. See [[fake-agents]]. |
| Request record | What the fake `claude` keeps of each request its agents ran, one line in `claude-requests.jsonl`: the session's `id`, `args`, `status`, `stdout` and `stderr`. A spec reads them with `requests`. See [[fake-agents]]. |
| Pre-PR checks | The checks in `CLAUDE.md`, which the worker runs before every push (#311). With no CI on GitHub (#158), they are the only gate. See [[testing]]. |
| Brief | The instructions in a role file, filled in for one session. The successor of the `duo` skill. A team's agent gets its brief as a file: see [[agent-start]]. |
| Kickoff | The first prompt a new session of an agent is started with, such as `workerKickoff` or `restartKickoff`. A session that resumes a conversation gets none. See [[team-agent-starts]]. |
| Path | The steps an issue goes through, in a fixed order: before, build, review, after, merge (decision 26). See [[path]]. |
| Step | One place in the path. A role file names the step its role works at with the fact `step`: `before`, `build`, `review`, `after`, or `lead` for the role that leads a team. A role with no step is started from the agent bar only. Not a numbered step of a brief, such as step 7 of the librarian's brief, which is one item under its `## Steps` heading ([[roles]]), nor a script step. |
| Taskmaster | The built-in role at the lead step (#211). It reads the issue, decides whether it is planned first (decision 34), and asks the app to start or skip the before step. It changes no files, never approves and carries no messages (decision 25). It is woken when another agent of its team fails, and may send the issue back to planning at any time before the merge (#212). The questions of its team's other agents go to it first: it answers them, asks a librarian (#220), sends the issue back to planning, or passes them on to you (#213). Once the pull request is approved and signed off, it reads the sign-offs and starts or skips the after step, so it decides whether the librarian runs (#219). On in a new project, as every built-in role is (#326), and it can be switched off. |
| Led team | A team with an agent at the lead step, the taskmaster. Start starts only its lead, and its agents at build wait until the lead has settled the before step (#211). Until the lead's request is carried out the team is "deciding", and a lead that sits idle five minutes without deciding needs you (#212). Its merge waits for the lead's decision about the after step, and a lead that sits idle five minutes after that line, or cannot act, lets the librarian run (#219). See [[led-teams]]. |
| Question | What an agent of a team asks by reporting `needs-you` with one line. In a led team, another agent's question goes to the taskmaster first (#213); the planner's and the taskmaster's own come to you. Where it stands: with the taskmaster, with a librarian the taskmaster asked (#220), answered, sent to planning, passed to you (by the taskmaster, with its note), with you (without being passed on), or closed, once the agent that asked reports again. A closed question keeps "answered", "sent to planning" or "passed to you". `teamQuestions` works it out. See [[questions]]. |
| Planning round | A run of the planner in a running team: at the round limit (#207), or begun by the taskmaster's request to start the before step (#212). The strip says "planning" while it runs, and the planner's `planned` ends it. Only one at the round limit starts the count of rounds over. `nextRounds` in `src/main/pairs/rounds.ts` reads it from the log; how it runs is in [`docs/design.md`](../design.md#11-pair-lifecycle), section 11, until #270 moves it. |
| Planner | The role that asks you until an issue is clear and writes the answer into the issue, or turns an idea into issues. |
| Librarian | The role that keeps the wiki. Started from the agent bar, or as a question librarian, it is read-only and answers questions (#214, #220). |
| Question librarian | An agent of a led team that the taskmaster's `ask-librarian` request started for one question (#220): read-only, in the base folder, at no step of the path, with the id `<role>-q<n>`, such as `librarian-q1`. It may make one request, its answer to the taskmaster, and the app stops it once it has answered or failed. Not the librarian at the after step, `librarian-1`. See [[asking-a-librarian]] and [[question-librarian]]. |
| Wiki | A repo's knowledge as linked Markdown pages in the repo, in `docs/wiki/` unless the project's settings name another folder (#214). The librarian keeps it and every agent reads it. |
| Sign-off | What a worker or a reviewer leaves on the pull request for the librarian when the issue is approved. In a led team the taskmaster reads them first, to decide whether the librarian runs (#219). |
