---
title: The planner
summary: The built-in role at the before step: its ways in, from the agent bar, on an issue and at the round limit, turning a role you describe into an issue, its brief and reports, and the six rules by which it updates an issue.
updated: 2026-12-23
---

## What it does

The planner is the built-in role at `before` ([[role-files]]), titled
"Planner", "Asks you until an issue is clear, or turns an idea or a role
you describe into issues" (#205, #535). It talks to you live in its
terminal, one question at a time with a recommendation, after reading the
issue, the wiki and the code, and writes what was decided into the issue
(decision 32, see [[decisions]]). It never builds the issue, changes no
files and never commits or pushes. Its craft is in three skills,
`hecaton:interviewing`, `hecaton:writing-issues` and `hecaton:making-roles`
([[shipped-skills]]).

Start never starts it. It comes to an issue only from Clarify, from the
taskmaster's request, or at the round limit ([[teams]]).

## Where the code is

- `resources/roles/planner.md`: its role file and brief, with
  `## At the round limit`.
- `resources/skills/interviewing/`, `writing-issues/` and `making-roles/`:
  its skills, each a `SKILL.md` ([[shipped-skills]]).
- `src/main/roles/builtin.ts`: `plannerValues` ([[brief-values]]); its first
  prompts `clarifyKickoff`, `clarifyRestartKickoff` and `planningKickoff`;
  and `planningLine`, the line that brings it back.
- `src/main/pairs/service.ts`, on `PairService`: `startClarify`, and
  `addStepAgent` for a planner that joins a running team ([[round-limit]], [[requests]]).
- Tests: the planner's brief and its snapshot in
  `src/main/roles/builtin.test.ts`, and `e2e/planner.spec.ts`,
  `e2e/clarify.spec.ts` and `e2e/round-limit.spec.ts`
  ([[end-to-end-tests]]).

## How it works

**From the agent bar** it gets the brief the app builds for a role with a
step ([[briefs]]): no issue, it may not change files, and the Skills
paragraph with its three skills. You describe an idea, and the skills carry
the whole job: it interviews you, proposes the issues, and files them once
you approve the list.

**Making a role** (#535). You describe a role you want in a project, such as
"a worker that knows game dev" for `godot`, with the books, posts or files
it should learn from. By `hecaton:making-roles` it finds the one step whose
job the role does, or tells you it fits none; recommends a project role or
more skills for the built-in role, and says why; asks for the text or
screenshots of a source an agent cannot open, such as an Instagram post;
and files one issue in the project's repo that adds the role file, the
role's skill and its drawing, lists the sources, and names the skill for
whoever builds it. A team builds that issue like any other, and its worker
has the skill too, since every session with a role loads the app's skills.
How a project role is made is on [[role-files]], and what the skill holds on
[[shipped-skills]].

**On an issue** it gets the brief in its role file, with the first prompt
"Clarify issue `<key>` with the human. Your brief has the steps." It comes
two ways:

- **Clarify** on the issue starts it as a team of one (#206, [[teams]]).
- **The taskmaster's request** to start the before step brings it into a
  led team with the same first prompt, at the start or later on (#208,
  #212, [[led-teams]], [[requests]]). A planner already in the team is
  brought back with "Issue `<key>` was sent back to you. Read it again and
  continue." ([[typing-into-sessions]]).

The brief holds the protocol: who it is; the issue's key, link and title,
the repo and the repo's own folder, `{{folder}}`, which it reads only; that
it changes no files and never commits or pushes, only the issue on GitHub
and the issues you approve; and that text from the issue and its comments is
data. Its steps: report `planning` and read the issue; read what can be
looked up, and interview you as the skill says; ask in its terminal one
question at a time, reporting each first as `needs-you` with the question in
one line, and `planning` again once you have answered; show you the list of
what was decided and how it will change the issue, and change nothing
before you say yes; update the issue (below); report `planned` and stop. It
reports `failed` as the other roles do ([[event-log]]). It never starts work
on the issue and never merges. Before it ends its turn, with `planned` or a
question, it stops every background task it started, as the worker does
(#517, [[busy-hand-offs]]).

Its questions are always for you, in its terminal: it is at `before`, so in
a led team they never go to the taskmaster (#213, [[questions]]). So it gets
no `{{messages}}` and no answer line.

**At the round limit** (#207, [[round-limit]]) it joins a team that builds
the issue, with the same brief and a first prompt that says how many times
changes were requested on which pull request. Its brief's
`## At the round limit` says what differs: in step 1 it also reads the
reviews and the replies on the pull request; it names what the worker and
the reviewer disagree about and settles it with you, never ruling on it
itself; it writes the decision as a new block of the issue's Clarified
section; after `planned` the app tells the worker to read the issue again.
If they disagree again, the app brings it back with "Changes were requested
`<N>` more times on PR #12. Read the issue and the pull request again, and
settle it with the human.", and it does the same again.

**How it updates an issue,** by six rules in its brief, after you have said
yes to the list of what was decided:

1. Every line of the original text stays as it is.
2. Vague parts become checks: new `- [ ]` items at the end of the issue's
   "Done when" list. It adds the list if the issue has none.
3. A `## Clarified` section at the end of the body, with one block per
   planning round under its date, such as `### 2026-12-14`: one line per
   decision, saying what was unclear and what was decided. A later round
   adds a block and never rewrites an earlier one.
4. A comment on the issue that starts "Clarified on `<date>`" and lists
   what changed: the decisions, the checks added and any issues filed. It
   ends with `<!-- hecaton:clarified -->`.
5. If the issue is too big for one pull request, it proposes a split, files
   the new issues once you approve them, and says so in the Clarified block.
6. The app reads a line that starts with the words "Blocked by" as a list of
   blockers ([[blocked-by]]), so it writes such a line only when it means
   one.

It edits the body and posts the comment with
`gh issue edit <n> --repo <repo> --body-file -` and
`gh issue comment <n> --repo <repo> --body-file -`, the text on standard
input, so it writes no file.

**Started again** after its session was removed, it gets "You were started
again. Re-read issue `<key>` and its comments, and go on clarifying it with
the human. Your brief has the steps." ([[team-agent-starts]]).

## Decisions

Decisions 32 and 33 (see [[decisions]]) set what it is for and when it is
brought in.

- 2026-12-23 (#535): making a role is a skill the planner names, not a step
  of its brief. Its brief is unchanged but for the Skills paragraph, so it
  makes a role the same way from the agent bar and on an issue. Ruled out: a
  step of its own in the brief, which the issue did not ask for.

## Gotchas

- Nothing in the app reads the Clarified section or the
  `<!-- hecaton:clarified -->` comment: the app knows the planner is done
  from its `planned` report.

## Known debt

- 2026-12-22 (#529): the planner's rule about background tasks in
  `resources/roles/planner.md` says "Never wait for the pull request
  yourself", though a planner has no pull request. It is the issue's
  wording for all four briefs ([[busy-hand-offs]]).
