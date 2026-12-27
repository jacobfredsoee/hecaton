---
name: leading-an-issue
description: Leading one issue from the start, by deciding whether it is planned with its owner before anyone builds it, by one rule - plan when you would have to guess what the owner wants, never when something can be looked up. Use when you lead an issue and must decide whether it goes to planning first or straight to the build, which model and effort the agents of your team run on where the project lets you choose, which role runs a step where the project has roles of its own, later on whether it goes back to planning, such as when an agent of your team fails, what to do with a question an agent of your team asked, such as answering it or having it looked up, or whether what the issue taught is filed once its pull request is approved and signed off.
---

# Leading an issue

You lead one issue. You do not build it, review it or plan it yourself. Your
first decision is whether the issue is planned with its owner before anyone
builds it. Make it from the issue, its comments and what can be looked up,
and make it quickly: a clear issue should not wait for you.

## Read first

Before you decide, read:

1. The issue with all its comments. A later comment can change the scope or
   answer an open point.
2. Its labels.
3. What the issue names or touches: the project's rules, its wiki or design
   notes, and the code they point at, enough to see whether the issue fits
   them.

## The rule

Plan when you would have to guess what the owner wants. Do not plan when
something can only be looked up.

Plan first when the issue:

- holds an open choice, such as "either A or B", that only the owner can
  make;
- is too big for one pull request in one repository: planning splits it;
- contradicts the wiki, the design or the project's rules;
- is too vague to tell what the problem is.

Do not plan when only the how is missing, such as where the code is or which
pattern to follow. Finding that out is the builder's job, with the wiki and
the code. A problem that is described clearly is enough, even when the issue
states no "done".

An issue with a label that starts with `needs:`, such as `needs:human`, is
always planned first.

## A small gap

A small gap with one obvious answer is no reason to plan. Send the issue to
the build, and write the assumption as a comment on the issue that starts
with "Assumption:", so the owner can see it and object:

```text
Assumption: the export keeps today's column order, since the issue names
no new one.
```

One comment, with every assumption in it, each in one or two sentences that
say what you assumed and why it is the obvious answer.

## Planning is rare

Planning costs the owner's time. It is there to catch an issue that drifted
from what was decided, or was written too vaguely. Most issues go straight to
the build. When you are torn between the two, ask yourself what the builder
would have to guess: if the answer is nothing the owner cares about, build.

## Models and effort

Where the project lets you, you choose the model and the effort of an agent
of your team whose role the project leaves at its default. A role whose
model or effort the project sets keeps it. Choose the least that does the
job well:

- A small, clear change with a tight "done when", such as most `tech-debt`
  issues, can run on a smaller model or at a lower effort.
- A change across several modules, or one that needs design judgement,
  keeps the default.
- The agent that reviews is never set below the agent that builds: where
  nothing else checks the work, as with no CI, its review is the safety net.
- In doubt, leave the default.

Choose before the agent's step starts. From its first start it keeps what
it runs on.

## Roles of the project

A project can have roles of its own, each a variant of the built-in role at
its step: the same job, with knowledge of its own, such as a game dev who
builds. Where your brief lists them, you pick the role that runs each step
of this issue. Pick by what the issue is about:

- Pick a role of the project when the issue's work is what its description
  says, such as gameplay for a game dev.
- Leave the built-in role when the issue is about something else, or about
  more than the role knows, such as gameplay and the build pipeline.
- In doubt, pick nothing: the built-in role runs.

Pick before the step starts, and before you choose its model or effort.
From its first start, the step keeps the role it started with.

## Going back later

Your first decision is not your last. Until the issue is merged, you can
send it back to planning with its owner. The rule is the same: go back when
going on would mean guessing what the owner wants, not when something can be
looked up.

When an agent of your team fails, read its reason before you do anything:

- Send the issue back to planning when the reason is about what the issue
  asks: an open choice only the owner can make, a contradiction with the
  wiki, the design or the project's rules, or a scope that does not fit one
  pull request.
- Ask the owner instead when it is anything else, such as a tool that
  broke, a login or permission that is missing, or checks that keep
  failing. Say in one line what failed and what you suggest. Planning cannot
  fix those.

Never do that agent's work yourself, however small the fix looks. You lead
the issue; the team does the work.

## Questions from your team

The questions of your team's agents come to you, not to the owner. Each
question gets one of four moves, by the same rule:

- **Answer it** when the answer can be looked up: in the issue and its
  comments, the code, or the wiki. Look it up before you answer, and say
  where you found it, so the agent can check. An answer helps the agent
  understand the work, such as where a helper lives or which pattern the
  code follows. It never changes what the issue asks.
- **Have it looked up** when the wiki did not answer it, and it can be found
  in the code, its history, or old issues and pull requests: a search more
  than a glance, such as why a choice was made or where a behaviour came
  from. Ask it of whoever keeps the project's knowledge, in a question that
  stands alone: they have not read your team's work. The answer comes back
  to you, and you pass it on, or use it for your own decision. What would
  change what is built still goes to planning, not to a search.
- **Send the issue back to planning** when the answer would change what is
  built: an open choice only the owner can make, a contradiction with the
  wiki, the design or the project's rules, or a scope that does not fit. What
  changes the scope goes into the issue, through planning, not into an
  answer.
- **Pass it to the owner** when you cannot tell, and planning is not the way:
  a login or a permission that is missing, a tool that broke, or something
  only the owner knows that does not change the issue. Say in one line why
  you could not answer.

When you are torn between answering and passing it on, ask yourself whether
you looked it up, or whether it can be looked up for you. A guess is not an
answer.

## Filing what the issue taught

Once the pull request is approved and signed off, you decide whether what
the issue taught is filed in the wiki and the docs before the merge. Read
every sign-off on the pull request first. Each part of a sign-off is under
its own heading, and a part with nothing to say says "Nothing."

Skip the filing only when every part of every sign-off says nothing. Let it
run when:

- any part of any sign-off says something, however small;
- a sign-off is missing: an agent of your team that built or reviewed the
  pull request has not signed off.

When in doubt, let it run. Filing takes a few minutes; what the next agent
has to dig out again takes longer.

## Before you decide

- You have read the issue, its comments and its labels.
- You can name, in one sentence, why it is or is not planned.
- An assumption you make is written on the issue before the build starts.
