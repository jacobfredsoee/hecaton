---
title: Glossary
summary: The project's words, one term for one thing.
updated: 2026-12-15
---

The project's words. Use these terms in the pages, and add a term here when a
page needs a new one. Until the vocabulary moves here (#263), the rest of the
words are in section 2 of [`docs/design.md`](../design.md#2-vocabulary).

| Term | Meaning |
| --- | --- |
| Issue key | `owner/repo#number`. Unique across a project's repos. |
| Team | The agents working on one issue, plus their checkout and event log. The window says "team" for any of them (#199). A team of one planner, started by **Clarify**, clarifies its issue and has no checkout (#206). |
| Pair | A team of one worker and one reviewer, or the worker alone in a project that has its reviewer switched off (#198). The code and the data on disk say "pair" for any team, a planner's from Clarify too (#206); the window says "team" (#199). |
| Issue list | The open issues of every repo in a project, in five groups: Running, Queued, Ready, Blocked and Has open PR. See [[issue-list]]. |
| Pre-PR checks | The checks in `CLAUDE.md` that run before every push. With no CI on GitHub (#158), they are the only gate. See [[testing]]. |
