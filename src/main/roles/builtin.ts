// What the pair flow fills into the built-in worker and reviewer briefs
// (resources/roles/), the planner's for an issue (#205), the librarian's
// for the after step (#217) and the taskmaster's, which leads the issue
// (#211), their kickoff prompts, the planner's from Clarify (#206) and in a
// running team (#207), and the lines the app types (docs/wiki/hand-offs.md),
// the one for an agent a request brought back (#208), the one for an agent
// another answered (#209), the one that wakes the lead when an agent of its
// team failed (#212), the one that tells it of a question (#213) and the one
// that asks it whether the after step runs (#219) among them, the one that
// tells an agent whose turn broke off to continue (#518), and the first prompt
// of a librarian the lead asks a question (#220).

import { quote } from '../events/command'
import { writePrivateFile } from '../platform/files'
import { counted } from '../../shared/words'

export interface PairBriefContext {
  issue: { key: string; number: number; title: string; url: string }
  repo: { owner: string; name: string; defaultBranch: string }
  /** The checkout slot the pair works in. */
  checkout: string
  branch: string
  /** The report command line for this agent, from reportCommandLine. */
  report: string
  /** The team's messages folder (#209), where an answer to the agent's question is saved. */
  messages: string
  maxRounds: number
  /**
   * Whether the project has a role at the before step on as the brief is
   * written (#207): the round limit then starts a planning round with the
   * human, instead of asking the human to decide.
   */
  planning: boolean
  /**
   * The role of the team's agent at the lead step, which gets the agent's
   * question (#213), or null when the question goes to the human.
   */
  lead: string | null
}

/**
 * What the planner's brief for an issue is given (#205): the issue, its repo
 * and the repo's own folder, which it reads only, and its report command. It
 * has no checkout, branch or pull request.
 */
export interface PlannerBriefContext {
  issue: PairBriefContext['issue']
  repo: Pick<PairBriefContext['repo'], 'owner' | 'name'>
  /** The repo's own folder. */
  folder: string
  /** The report command line for this agent, from reportCommandLine. */
  report: string
}

/**
 * What the brief of the role that leads the issue is given (#211): the issue
 * and its repo, its report and request commands, and the team's messages
 * folder, where a librarian's answer to it is saved (#220). The status
 * command is the team's own value. It has no checkout, branch or pull
 * request: it reads where the issue stands with the status command.
 */
export interface LeadBriefContext {
  issue: PairBriefContext['issue']
  repo: Pick<PairBriefContext['repo'], 'owner' | 'name'>
  /** The report command line for this agent, from reportCommandLine. */
  report: string
  /** The request command line for this agent, from requestCommandLine (#208). */
  request: string
  /** The team's messages folder (#220). */
  messages: string
  /**
   * Whether the project lets it choose the model and effort of a role the
   * project leaves at Default (#432), as the brief is written.
   */
  chooses: boolean
  /**
   * The roles it may pick at each step of its path (#222), as the brief is
   * written: only the steps with a project role on, each with its built-in
   * role first.
   */
  picks: readonly PickStep[]
}

/** A role the lead may pick for a step (#222), as its brief lists it. */
export interface PickRole {
  name: string
  title: string
  description: string
}

/**
 * A step of the path the lead may pick a role for (#222): its built-in role,
 * then the project roles on at it.
 */
export interface PickStep {
  step: string
  builtIn: PickRole
  variants: readonly PickRole[]
}

/**
 * What the librarian's brief for the after step is given (#217), on top of
 * the team's: the pull request it files in, whether a reviewer reviews its
 * push, the team's event log, whose questions it reads, and the wiki's
 * folder in the team's checkout.
 */
export interface LibrarianBriefContext extends PairBriefContext {
  pr: number
  /** Whether the team has a role at the review step (#198). */
  reviewed: boolean
  /** The team's event log. */
  log: string
  /** The wiki's folder in the team's checkout, where it is or is to be made. */
  wikiFolder: string
}

/** How the reviewer posts its verdict (docs/wiki/approval.md). */
export type VerdictMode =
  { kind: 'review-account'; account: string; tokenFile: string } | { kind: 'comment' }

/** The issue and its repo, which every built-in brief names. */
function issueValues(
  context: Pick<PlannerBriefContext | LeadBriefContext, 'issue' | 'repo'>
): Record<string, string> {
  return {
    issue: context.issue.key,
    issueNumber: String(context.issue.number),
    issueUrl: context.issue.url,
    title: context.issue.title,
    repo: `${context.repo.owner}/${context.repo.name}`
  }
}

function common(context: PairBriefContext): Record<string, string> {
  return {
    ...issueValues(context),
    defaultBranch: context.repo.defaultBranch,
    checkout: context.checkout,
    branch: context.branch,
    report: context.report,
    messages: context.messages,
    maxRounds: String(context.maxRounds),
    roundLimit: roundLimitSentence(context.maxRounds, context.planning),
    whoAnswers: whoAnswersSentence(context.lead)
  }
}

/**
 * Who gets the agent's question in its team (#213): the role that leads the
 * issue, named by its role, or the human. A brief has no conditions, so this
 * is one more value.
 */
export function whoAnswersSentence(lead: string | null): string {
  return lead === null
    ? 'Your question goes to the human, who answers in your terminal.'
    : `In this team your question goes to the ${lead}, which leads the issue: it answers it, sends the issue back to planning, or passes it to the human.`
}

/**
 * What the worker's and the reviewer's briefs say about the round limit
 * (#207), as it is for the project when the brief is written: a planning
 * round with the human when a role at the before step is on, else no more
 * hand-offs. A brief has no conditions, so this is one more value.
 */
export function roundLimitSentence(maxRounds: number, planning: boolean): string {
  return planning
    ? `After ${maxRounds} rounds of requested changes the app starts a planning round with the human.`
    : `After ${maxRounds} rounds of requested changes the app sends no more hand-offs and asks the human.`
}

/** Who reviews the worker's pull request, said from its team and not from a name (#198). */
export const WHO_REVIEWS = {
  reviewed: 'A reviewer reviews the pull request.',
  unreviewed: 'Nobody reviews this pull request.'
} as const

/**
 * The worker's values. `reviewed` says whether its team has a role at the
 * review step (#198): its brief then says who reviews, with `{{whoReviews}}`.
 */
export function workerValues(
  context: PairBriefContext & { reviewed: boolean }
): Record<string, string> {
  return {
    ...common(context),
    whoReviews: context.reviewed ? WHO_REVIEWS.reviewed : WHO_REVIEWS.unreviewed
  }
}

/**
 * The librarian's values for the after step (#217). It reads the team's
 * questions with a fixed command: the event log's `needs-you` lines and
 * nothing else there. In a team with a lead it reads the answers too, which
 * are message files in the team's messages folder (#219).
 */
export function librarianValues(context: LibrarianBriefContext): Record<string, string> {
  return {
    ...common(context),
    whoReviews: context.reviewed ? WHO_REVIEWS.reviewed : WHO_REVIEWS.unreviewed,
    pr: String(context.pr),
    wikiFolder: context.wikiFolder,
    questionsCommand: `grep -F '"type":"needs-you"' ${quote(context.log)}`,
    answers: answersSentence(context.lead, context.messages)
  }
}

/**
 * Where the answers to the team's questions are, for the librarian (#219):
 * in a team with a lead, the message files the lead's answers were saved as
 * (#209), in the team's messages folder; else nowhere, since the human
 * answered in the agents' terminals. A question the lead asked a librarian
 * (#220) is a file of its own with no answer, and the librarian's answer
 * comes in a later one. A brief has no conditions, so this is one more value.
 */
export function answersSentence(lead: string | null, messages: string): string {
  return lead === null
    ? "The human answered them in the agents' terminals, so the log holds only the questions."
    : `In this team the ${lead} answers questions with message files, in your messages folder, \`${messages}\`. Read every file there too: each holds a question and its answer, except a question the ${lead} asked a librarian, which holds only the question. The librarian's answer is in a later file, with the question on its \`Question:\` line.`
}

/**
 * The values of the role that leads the issue (#211): the issue, its report
 * and request commands, and the team's messages folder (#220).
 */
export function leadValues(context: LeadBriefContext): Record<string, string> {
  return {
    ...issueValues(context),
    report: context.report,
    request: context.request,
    messages: context.messages,
    choosing: choosingSentence(context.chooses, context.request),
    picking: pickingSentence(context.picks, context.request)
  }
}

/**
 * What the brief of the role that leads the issue says about the roles that
 * run its steps (#222), as the project has them when the brief is written:
 * with project roles on, the request that picks one for a step, and at each
 * step that has any, the built-in role and those roles, each by its name,
 * title and description; else that every step runs its built-in role. A
 * brief has no conditions, so this is one more value, and one line, as every
 * value is: a description comes from a repo.
 */
export function pickingSentence(picks: readonly PickStep[], request: string): string {
  if (picks.length === 0) {
    return 'This project has no roles of its own: every step runs its built-in role.'
  }
  const role = (pick: PickRole, built: string): string =>
    `\`${pick.name}\` (${pick.title}${built}): ${pick.description.trim().replace(/\.$/, '')}`
  const steps = picks.map(
    ({ step, builtIn, variants }) =>
      `At the ${step} step: ${[role(builtIn, ', built in'), ...variants.map((variant) => role(variant, ''))].join('; ')}.`
  )
  return [
    'This project has roles of its own, each a variant of the built-in role at its step, with knowledge of its own.',
    'Decide, the way the skill says under "Roles of the project", which role runs each step listed here.',
    `For a step that is not to run its built-in role, ask for the one it runs before any other request, one request per step: \`${request} pick --step <step> --name <role>\`.`,
    'A step you pick nothing for runs its built-in role. In doubt, pick nothing.',
    ...steps
  ].join(' ')
}

/**
 * What the brief of the role that leads the issue says about the model and
 * effort of its team's agents (#432), as it is for the project when the brief
 * is written: with the project's option on, the request that chooses them
 * for a role left at Default, and when; else that the project's settings
 * choose them, and no request. A brief has no conditions, so this is one more
 * value.
 */
export function choosingSentence(chooses: boolean, request: string): string {
  return chooses
    ? `This project lets you choose the model and effort of the agent at a step whose role it leaves at Default. Decide, the way the skill says under "Models and effort", whether an agent of your team runs on less than the default, and if so, ask for it before your request of step 3, one request per step, with \`--model\`, \`--effort\` or both: \`${request} choose --step <before|build|review|after> --model <model> --effort <low|medium|high|xhigh|max>\`. An agent runs on what you chose from its first start, and the steps after the before step start by themselves, so choose for them now. The app refuses a role whose model or effort is set in this project. In doubt, choose nothing.`
    : "This project's settings choose the model and effort of every agent of your team."
}

/** The planner's values for its brief on an issue (#205). */
export function plannerValues(context: PlannerBriefContext): Record<string, string> {
  return { ...issueValues(context), folder: context.folder, report: context.report }
}

export function reviewerValues(
  context: PairBriefContext & { pr: number; verdict: VerdictMode }
): Record<string, string> {
  const repo = `${context.repo.owner}/${context.repo.name}`
  const pr = String(context.pr)
  const { verdict } = context
  if (verdict.kind === 'review-account') {
    // The token is read from its file inside the command. It is never in the
    // brief, and the session never needs to print it.
    const token = `GH_TOKEN="$(cat ${quote(verdict.tokenFile)})"`
    return {
      ...common(context),
      pr,
      verdictMode: `This project has a review account, ${verdict.account}: post your verdict as a formal review from that account, with the commands below. They read its token from a file. Never print the token.`,
      approveCommand: `${token} gh pr review ${pr} --repo ${repo} --approve --body-file -`,
      requestChangesCommand: `${token} gh pr review ${pr} --repo ${repo} --request-changes --body-file -`
    }
  }
  const comment = `gh pr comment ${pr} --repo ${repo} --body-file -`
  return {
    ...common(context),
    pr,
    verdictMode:
      'This project has no review account: post your verdict as a comment, with the commands below. The app reads your verdict from your report, so report exactly what you post.',
    approveCommand: comment,
    requestChangesCommand: comment
  }
}

/** The worker's first prompt. Its brief has the steps. */
export function workerKickoff(issueKey: string): string {
  return `Start on issue ${issueKey}. Your brief has the steps.`
}

/**
 * The first prompt of the role that leads the issue (#211): decide whether
 * the issue is planned first. Only the issue's key is filled in.
 */
export function leadKickoff(issueKey: string): string {
  return `Lead issue ${issueKey}. Read it and decide whether it is planned first. Your brief has the steps.`
}

/**
 * The first prompt of the role that leads the issue when it is started again
 * after its session was removed (#211): it reads where the issue stands with
 * the status command, not from a branch or a pull request.
 */
export function leadRestartKickoff(): string {
  return 'You were started again. Run the status command and continue from what is there. Your brief has the steps.'
}

/** The reviewer's first prompt. */
export function reviewerKickoff(pr: number, issueKey: string): string {
  return `Review pull request #${pr} for issue ${issueKey}. Your brief has the steps.`
}

/**
 * The librarian's first prompt at the after step (#217). Its pull request is
 * approved when the team has an agent whose approval counts, and signed off
 * either way.
 */
export function librarianKickoff(issueKey: string, pr: number, approved: boolean): string {
  return `File what issue ${issueKey} taught. Pull request #${pr} is ${approved ? 'approved and signed off' : 'signed off'}. Your brief has the steps.`
}

/**
 * The worker's first prompt when its issue branch already has work, from an
 * earlier pair on the issue (#64): carry on from it, and continue an open pull
 * request rather than opening a second one.
 */
export function continueKickoff(issueKey: string, branch: string): string {
  return `Continue on issue ${issueKey}. Its branch ${branch} already has work: read its commits and any open pull request from it, and carry on from there. If a pull request is open from it, continue that one and report pr-opened for it; do not open another. Your brief has the steps.`
}

/** The planner's first prompt on an issue, from Clarify (#206). Its brief has the steps. */
export function clarifyKickoff(issueKey: string): string {
  return `Clarify issue ${issueKey} with the human. Your brief has the steps.`
}

/**
 * The planner's first prompt when it is started again after its session was
 * removed (#206): it has no branch or pull request to read.
 */
export function clarifyRestartKickoff(issueKey: string): string {
  return `You were started again. Re-read issue ${issueKey} and its comments, and go on clarifying it with the human. Your brief has the steps.`
}

/**
 * The first prompt of a step's agent that a request of the team's lead
 * starts (#208): the planner's from Clarify at before, the worker's at
 * build, the reviewer's at review and the librarian's at after, which name
 * the pull request. Null for review or after with no pull request reported.
 * `approved` says whether the team has an agent whose approval counts.
 */
export function stepKickoff(
  step: 'before' | 'build' | 'review' | 'after',
  issueKey: string,
  pr: number | null,
  approved: boolean
): string | null {
  if (step === 'before') return clarifyKickoff(issueKey)
  if (step === 'build') return workerKickoff(issueKey)
  if (pr === null) return null
  return step === 'review'
    ? reviewerKickoff(pr, issueKey)
    : librarianKickoff(issueKey, pr, approved)
}

/**
 * The first prompt of a librarian the lead asked a question (#220): the fixed
 * line that names the message file the question is in. The question's own
 * text is never typed: the file's name is made by the app from a number and
 * two agent ids, so the line is one line of plain text.
 */
export function questionKickoff(file: string): string {
  return `Answer the question in ${file} in your messages folder. Your brief says how.`
}

/** The first prompt of a session started again after the old one was removed. */
export function restartKickoff(issueKey: string, pr: number | null): string {
  return pr === null
    ? `You were started again. Re-read issue ${issueKey} and your branch, and continue from what is there. Your brief has the steps.`
    : `You were started again. Re-read issue ${issueKey} and pull request #${pr}, and continue from what is there. Your brief has the steps.`
}

/**
 * The fixed line typed into a waiting session at a hand-off
 * (docs/wiki/hand-offs.md), worded from the role of the agent whose report it
 * passes on.
 */
export function handoffLine(event: 'pr-updated' | 'verdict', pr: number, fromRole: string): string {
  return event === 'pr-updated'
    ? `The ${fromRole} pushed new commits to PR #${pr}. Review the new head.`
    : `The ${fromRole} posted a verdict on PR #${pr}. Read it and continue.`
}

/**
 * The fixed line typed into the role that leads the issue when another agent
 * of its team reported that it failed (#212), worded from that agent's role.
 * It holds nothing of the reason, which the lead reads with the status
 * command: a role name is printable text already, so the line is one line of
 * plain text.
 */
export function failedLine(fromRole: string): string {
  return `The ${fromRole} failed. Run the status command and decide what to do.`
}

/**
 * The fixed line typed into the role that leads the issue when another agent
 * of its team asked a question (#213), worded from that agent's role. It
 * holds nothing of the question, which the lead reads with the status
 * command: a role name is printable text already, so the line is one line of
 * plain text.
 */
export function questionLine(fromRole: string): string {
  return `The ${fromRole} has a question. Run the status command and decide.`
}

/**
 * The fixed line typed into the role that leads the issue once the after
 * step is due (#219), worded from the role at that step. Its pull request is
 * approved when the team has an agent whose approval counts, and signed off
 * either way, as the first prompt of that role says. A number and a role name
 * are printable text already, so the line is one line of plain text.
 */
export function afterStepLine(pr: number, afterRole: string, approved: boolean): string {
  return `PR #${pr} is ${approved ? 'approved and signed off' : 'signed off'}. Run the status command and decide whether the ${afterRole} runs.`
}

/**
 * The fixed line typed into an agent whose question another agent of its
 * team answered (#209), worded from the role of the agent that answered. It
 * names the message file, never its full path, and holds nothing of the
 * answer: the role is a role name and the file's name is made by the app from
 * a number and two agent ids, so the line is one line of plain text.
 */
export function answerLine(fromRole: string, file: string): string {
  return `The ${fromRole} answered your question. Read ${file} in your messages folder and continue.`
}

/**
 * The fixed line typed into an agent whose turn ended before it reported
 * (#518), once it has sat idle the wait owing a report. Nothing in it is
 * filled in.
 */
export function continueLine(): string {
  return 'Your turn ended before you reported. Continue where you left off. Your brief has the steps.'
}

/**
 * The fixed line typed into an agent the team's lead brought back with a
 * request (#208). Only the issue's key is filled in, and it is printable
 * text already.
 */
export function sentBackLine(issueKey: string): string {
  return `Issue ${issueKey} was sent back to you. Read it again and continue.`
}

/**
 * Why the role at the before step is brought into a running team (#207): at
 * the round limit, after `rounds` rounds of requested changes on pull request
 * `pr`. The reason picks the agent's first prompt and the line that brings it
 * back; #208 and #211 add theirs.
 */
export type PlanningReason = { kind: 'round-limit'; pr: number; rounds: number }

/** The first prompt of the role at before when it is started in a running team (#207). */
export function planningKickoff(reason: PlanningReason, issueKey: string): string {
  switch (reason.kind) {
    case 'round-limit':
      return `Changes were requested ${counted(reason.rounds, 'time')} on pull request #${reason.pr} for issue ${issueKey}. Read the issue and the pull request, find what the worker and the reviewer disagree about, and settle it with the human. Your brief has the steps.`
  }
}

/**
 * The line typed into the team's agent at before when it is brought back for
 * another planning round (#207). Nothing in it comes from GitHub or an agent.
 */
export function planningLine(reason: PlanningReason): string {
  switch (reason.kind) {
    case 'round-limit':
      return `Changes were requested ${counted(reason.rounds, 'more time', 'more times')} on PR #${reason.pr}. Read the issue and the pull request again, and settle it with the human.`
  }
}

/**
 * The line typed to the agent that builds once a planning round is over
 * (#207), worded from the role whose `planned` report it passes on. With
 * `reviewOn`, after a round at the round limit, it also reads the latest
 * review on that pull request, whose verdict was held back. After a round a
 * request of the lead began (#212) it is typed without, and there may be no
 * pull request yet.
 */
export function plannedLine(issueKey: string, fromRole: string, reviewOn: number | null): string {
  return reviewOn !== null
    ? `The ${fromRole} updated issue ${issueKey}. Read it again, then the latest review on PR #${reviewOn}, and continue.`
    : `The ${fromRole} updated issue ${issueKey}. Read it again, and continue.`
}

/**
 * The fixes the app asks for when the head cannot merge (#88): its checks
 * failed, or it conflicts with the default branch. A conflict is worded by
 * who wrote the conflicting files (#218): `conflict` in code, or any
 * conflict before the librarian has pushed, to the worker; `docs-conflict`
 * to the librarian; `both-conflict` to the worker; and `docs-redo` to the
 * librarian once the worker's push for a conflict in both is approved.
 */
export type FixKind = 'checks-failed' | 'conflict' | 'docs-conflict' | 'both-conflict' | 'docs-redo'

/**
 * The fixed line typed for a fix the app asks for. Nothing in it comes from
 * GitHub or from another agent, and it names no file: the agent finds the
 * files with git.
 */
export function fixLine(kind: FixKind, pr: number, defaultBranch: string): string {
  switch (kind) {
    case 'checks-failed':
      return `Checks failed on PR #${pr}. Read them and fix.`
    case 'conflict':
      return `PR #${pr} conflicts with ${defaultBranch}. Update your branch and push.`
    case 'docs-conflict':
      return `PR #${pr} conflicts with ${defaultBranch} in the docs. Update the branch and push.`
    case 'both-conflict':
      return `PR #${pr} conflicts with ${defaultBranch} in code and in docs. Update your branch, take ${defaultBranch}'s side of the docs, and push.`
    case 'docs-redo':
      return `PR #${pr} was updated from ${defaultBranch}, and your changes to the docs were dropped where they conflicted. Redo them on the new head and push.`
  }
}

/** Writes a filled-in brief for `--append-system-prompt-file`. Readable by you only. */
export async function writeBrief(path: string, brief: string): Promise<void> {
  await writePrivateFile(path, `${brief}\n`)
}
