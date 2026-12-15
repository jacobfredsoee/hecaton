---
title: Glossary
summary: The project's words, one term for one thing.
updated: 2026-12-15
---

The project's words. Use these terms in the pages, and add a term here when a
page needs a new one. The words of the design are in
[`docs/design.md`](../design.md#2-vocabulary), section 2, until #263 moves them
here.

| Term | Meaning |
| --- | --- |
| Issue key | `owner/repo#number`. Unique across a project's repos. |
| Team | The agents working on one issue, plus their checkout and event log. The window says "team" for any of them (#199). A team of one planner, started by **Clarify**, clarifies its issue and has no checkout (#206). |
| Pair | A team of one worker and one reviewer, or the worker alone in a project that has its reviewer switched off (#198). The code and the data on disk say "pair" for any team, a planner's from Clarify too (#206); the window says "team" (#199). |
| Issue list | The open issues of every repo in a project, in five groups: Running, Queued, Ready, Blocked and Has open PR. See [[issue-list]]. |
| Pre-PR checks | The checks in `CLAUDE.md` that run before every push. With no CI on GitHub (#158), they are the only gate. See [[testing]]. |
| Role library | Every role the app has loaded: the built-in ones and your own, as one list (decision 41). Kept by `RoleLibrary` in `src/main/roles/loader.ts`. See [[roles]]. |
| Approval that counts | A role whose file says `approval-counts: true`. The Approved gate reads the verdicts of the agents of such a role. Built in, only the reviewer has it. See [[approval]]. |
| Approvers | The agents of a team whose role's approval counts, or for a team not started yet, the roles it would start whose approval counts. What `whoApproves` takes as a number. |
| Who approves | `nobody`, `team` or `you`: the answer of `whoApproves`, and the type `Approver`. See [[approval]]. |
| Gate switch | A project's setting that turns one merge gate on or off (#197, decision 29). |
| Shipped skill | A skill that ships with the app, in `resources/skills/<name>/SKILL.md`. The folder is one Claude Code plugin, `hecaton`, so a role names the skill as `hecaton:<name>` ([`docs/design.md`](../design.md), sections 4 and 13). Tests read one with `shippedSkill(name)`: see [[testing]]. |
