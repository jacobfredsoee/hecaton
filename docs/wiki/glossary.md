---
title: Glossary
summary: The project's words, one term for one thing.
updated: 2026-12-15
---

The project's words. Use these terms in the pages, and add a term here when a
page needs a new one. The words of the design are in
[`docs/design.md`](../design.md), section 2, until #263 moves them here.

| Term | Meaning |
| --- | --- |
| Role library | Every role the app has loaded: the built-in ones and your own, as one list (decision 41). Kept by `RoleLibrary` in `src/main/roles/loader.ts`. See [[roles]]. |
| Approval that counts | A role whose file says `approval-counts: true`. The Approved gate reads the verdicts of the agents of such a role. Built in, only the reviewer has it. See [[approval]]. |
| Approvers | The agents of a team whose role's approval counts, or for a team not started yet, the roles it would start whose approval counts. What `whoApproves` takes as a number. |
| Who approves | `nobody`, `team` or `you`: the answer of `whoApproves`, and the type `Approver`. See [[approval]]. |
| Gate switch | A project's setting that turns one merge gate on or off (#197, decision 29). |
| Shipped skill | A skill that ships with the app, in `resources/skills/<name>/SKILL.md`. The folder is one Claude Code plugin, `hecaton`, so a role names the skill as `hecaton:<name>` ([`docs/design.md`](../design.md), section 13). Tests read one with `shippedSkill(name)`: see [[testing]]. |
