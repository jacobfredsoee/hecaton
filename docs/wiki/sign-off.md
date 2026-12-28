---
title: Sign-off
summary: What the worker and the reviewer leave on an approved pull request for the librarian: which briefs get the Sign-off section and why, its exact format, what each of the two roles does with it, and what the app reads of it.
updated: 2026-12-28
---

## What it does

In a team with a role at `after` (the librarian), the worker and the
reviewer end an approved issue with a sign-off on the pull request, and the
librarian files what they say in the wiki (#215, decision 38, see [[decisions]]). Nits
and debt go into the wiki as Known debt, not into issues. In a led team the
taskmaster reads the sign-offs first, to decide whether the librarian runs
(#219, [[led-teams]]).

What asks for a sign-off is a section of the brief, `## Sign-off`, which the
app adds to the brief of the role at `build` and of each role at `review`. A
team with no role at `after` asks nobody for one.

## Where the code is

- `src/main/roles/sign-off.ts`: `chooseSignOff`, which section a brief gets,
  as a `SignOff`; and `SIGN_OFF_PARTS`, the headings in order with what goes
  under each.
- `src/main/roles/render.ts`: `signOffParagraph`, next to `skillsParagraph`,
  writes the section, and `conflictInBoth` its part about a conflict in code
  and in docs; `renderBrief` puts it after the brief's own text ([[briefs]]).
- `src/main/pairs/agent-start.ts`, on `TeamAgentStarts`: the private
  `signOff`, which calls `chooseSignOff` with the team's roles, for every
  `fromBrief` ([[team-brief-values]]), Start's included (#408).
- Tests: `src/main/roles/sign-off.test.ts`, `render.test.ts`, the snapshots
  in `builtin.test.ts`, and `e2e/sign-off.spec.ts` ([[end-to-end-tests]]).

## How it works

**Which briefs get the section.** `chooseSignOff` reads the team's roles'
facts, never the name `librarian`: with a role at `after` among them, the
role at `build` gets the worker's section and each role at `review` the
reviewer's, by the role's step. Roles at other steps, every role started
from the agent bar, and a question librarian ([[asking-a-librarian]]) get
none, and a question librarian's role does not count as one at `after`. A
project role the taskmaster picked for build or review gets that step's
section, with its own name in the marker, such as `role=game-dev`
([[lead-pick]], #222); `TeamAgentStarts.signOff` reads the team's roles from
the project's, so it is found.
`renderBrief` puts the section right after the brief's own text, before the
Wiki and Skills paragraphs: a format block is more than one line, so it
cannot come in through a placeholder.

A team keeps the roles it started with (#198, [[teams]]), so since #217 the
team decides, not the project's switch when each agent starts. Switching
the librarian on or off changes the teams started after that, for the
worker at Start, the agents at review and an agent started again alike. So
a team that asks for sign-offs always has a librarian to read them. In a
team without one, the worker keeps the docs ([[worker]]).

**The format,** exactly, with the role's name in the marker:

    ## Sign-off

    <!-- hecaton:signoff role=reviewer -->

    ### What changed and why

    ### Decisions

    ### Wiki gaps

    ### Wiki errors

    ### Debt and nits

The headings are always there, in this order, and one with nothing to say
says "Nothing." Under them: what changed and why, in the project's terms
and not as a list of files; the choices made on the way and why, with what
was tried and dropped; what had to be dug out or asked because the wiki did
not say; what in the wiki or the docs turned out to be wrong; and what the
reviewer saw and let go. "Debt and nits" is the reviewer's only: the
worker's sign-off, marked `role=worker`, has the first four.

**The worker's** sign-off is a comment on the pull request, posted with
`gh pr comment <n> --repo <repo> --body-file -` and the text on standard
input. It then reports `signed-off --pr <n>` and stops.

- **When:** told of a verdict that approves. In a team where no agent's
  approval counts, none comes, so it signs off right after it reports the
  pull request, before `waiting`. Once per pull request: told of a later
  approval, it just stops.
- **Who keeps the docs** (#217, decision 37): "The librarian keeps the wiki
  and the docs. Leave them to it, and say in your sign-off what they need.
  Only when this issue is itself about the docs or the wiki are they your
  work."
- **A conflict in code and in docs** (#218, [[fixes-and-conflicts]]): once
  the librarian has pushed, one only in the docs goes to the librarian, one
  only in code to the worker, and one in both to the worker with "PR #12
  conflicts with main in code and in docs. Update your branch, take main's
  side of the docs, and push." It merges as in its step 9, resolves the
  code, and takes the default branch's side of each conflicting doc
  (`git checkout --theirs` and `git add`, or `git rm` where it was
  deleted). A doc is a file in the wiki folder or in `docs/`, or a Markdown
  file in the repo's top folder; everything else is code. Then the checks,
  the push, and a reply with which passed on the new head (#311). The
  librarian redoes its changes after that.

This is in the section, not in the worker's role file, so a worker in a team
without a librarian reads nothing about one.

**The reviewer's** sign-off is the last part of its approving verdict, after
the findings and "Also closes", just before the verdict's closing line,
which stays the very last line ([[reviewer]]). A verdict that requests
changes has none.

- **Debt and nits** go under its "Debt and nits", not among the findings. A
  verdict that requests changes leaves them out until the sign-off.
- **A finding about the wiki or the docs** never requests changes of the
  worker, also one the change made untrue (#290, decision 37). It goes under
  "Wiki errors", the librarian fixes it before the merge, and a verdict that
  requests changes for something else leaves it out until the sign-off.
  Only when the issue is itself about the wiki or the docs are they the
  worker's, and the filing bar applies as usual. On a head the librarian
  pushed they are the librarian's, and such a finding requests changes.
- **Approving again** after a later push by the worker, its new sign-off
  says only what is new since its last one, or "Nothing."
- **A head the librarian pushed** (#217): told "The librarian pushed new
  commits to PR #12. Review the new head.", it starts again at step 1,
  checks that what the wiki and the docs now say is true of the code in this
  pull request, and gives a verdict as usual. Approving it needs no
  sign-off.
- **The checks on that head** (#311): a push of the docs only runs none, so
  the worker's word on the head before it still holds. One that merges the
  default branch runs them, and the librarian's own word says which passed.

**What the app reads of it.** The steps in the role files say "if your
brief has a Sign-off section", so a brief without one reads as before. The
app does not read or check a sign-off's text: it trusts the `signed-off`
report, as it trusts a verdict posted as a comment ([[event-log]]). The
report of the agent that reported the pull request is what lets the after
step start ([[path]]).

## Decisions

- 2026-12-15 (#290): decision 37 changed. In a team with a librarian, a
  finding about the wiki or the docs never requests changes of the worker,
  also one the change made untrue, unless the issue is itself about the wiki
  or the docs: it goes under "Wiki errors" in the reviewer's sign-off, and
  the librarian fixes it before the merge. On #287 a review that asked the
  worker for two wiki lines could not end: the worker leaves the wiki to the
  librarian, and the librarian starts only after the approval. On a head the
  librarian pushed, such a finding requests changes of the librarian as
  usual. Ruled out: "never requests changes" alone, which also stopped the
  review of the librarian's push; and a change to the filing bar of the
  `reviewing` skill, which would have reached teams without a librarian.
- 2026-12-15 (#311): the reviewer's rule for the checks on a head the
  librarian pushed is a bullet of its Sign-off section, not of its role
  file, so a reviewer in a team without a librarian reads nothing about
  one. Without it, a reviewer would request changes on every push of only
  the docs, since no checks ran on that head. Ruled out: "no check reads
  them" in that bullet, since the built-in roles serve every project and
  another repo's checks may read its docs.
- 2026-12-15 (#311): an issue whose "What to build" names a doc outside
  the wiki, such as `CLAUDE.md` or a section of `docs/design.md` not moved
  yet, is about that doc, so the worker changes it in its pull request. The
  wiki stays the librarian's. #311 named both, and the reviewer approved
  the worker's change to them. Ruled out: leaving them to the librarian, as
  the worker's brief does with the docs of an issue not about them.

## Gotchas

- A brief without a Sign-off section must not contain `## Sign-off`,
  `hecaton:signoff`, `signed-off` or "librarian": "leaves both briefs
  without a Sign-off section with the librarian off" in
  `src/main/roles/builtin.test.ts` checks the worker's and the reviewer's,
  and the reviewer's never says `signed-off`, since it reports no sign-off of
  its own. So a rule of the worker or the reviewer that lists reports, such
  as the one about background tasks (#517, [[busy-hand-offs]]), does not
  name `signed-off`.
- Whether an issue is "itself about the docs", so that its worker changes
  them (#311 above), is the worker's and the reviewer's call. #462 named the
  README's Windows section in its "What to build" and its "Done when", but
  both took it for an issue about building, so the worker left the section
  to the librarian, as in #303, whose librarian wrote the README's part.
  Either way the section is in the pull request before the merge: the
  reviewer lists what it needs under "Wiki errors".

## Known debt

Nothing yet.
