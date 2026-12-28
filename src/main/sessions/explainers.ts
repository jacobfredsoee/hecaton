// Explainers (#305): a chat that reads one running team and explains where it
// stands, started from Explain on the team's heading in the agents pane. Like
// a talk (talks.ts), it is a session with no role in the project's base
// folder. See docs/wiki/chats-and-talks.md and docs/wiki/stuck.md. Pure
// functions, so the prompt, the name and the rule for a click are unit tested.

import { issueKey, parseIssueKey, type IssueKey } from '../../shared/issues'
import { escapeRegExp, pairSessionName } from '../pairs/naming'
import { isFullPath } from '../platform/full-paths'

/**
 * The word an explainer's session name ends in. A role named so would give a
 * team's agent the same session name as an explainer, so it is reserved
 * (docs/wiki/role-files.md).
 */
export const EXPLAIN_WORD = 'explain'

/**
 * An explainer's session name: `hecaton-<project>-<number>-explain`, or
 * `hecaton-<project>-<repo>-<number>-explain` in a project with several repos,
 * as a team agent's whose role is `explain`. `part` is what `repoPart` gives.
 */
export function explainSessionName(
  projectId: string,
  part: string | null,
  issueNumber: number
): string {
  return pairSessionName(projectId, part, issueNumber, EXPLAIN_WORD)
}

/** Whether a session name is an explainer's of this project. */
export function isExplainSessionName(projectId: string, name: string): boolean {
  return new RegExp(
    `^hecaton-${escapeRegExp(projectId)}-(?:[a-z0-9]+(?:-[a-z0-9]+)*-)?\\d+-${EXPLAIN_WORD}$`
  ).test(name)
}

/** The team's files an explainer reads, all in the team's folder in the app's data folder. */
export interface ExplainFiles {
  /** The team's status file (#210), with its whole timeline. */
  status: string
  /** The folder the app writes each agent's recent terminal output to. */
  output: string
}

/**
 * The explainer's first prompt: fixed text with only the issue's key and the
 * team's file paths filled in, never a title or a description. Throws for
 * anything that is not a key, or a path that is not absolute on the system
 * (#460), so no other text can get in.
 */
export function explainPrompt(
  key: IssueKey,
  files: ExplainFiles,
  platform: NodeJS.Platform = process.platform
): string {
  const parsed = parseIssueKey(key)
  if (!parsed) throw new Error(`Not an issue key: ${JSON.stringify(key)}`)
  for (const path of [files.status, files.output]) {
    if (!isFullPath(path, platform) || /[\p{Cc}]/u.test(path)) {
      throw new Error(`Not an absolute path: ${JSON.stringify(path)}`)
    }
  }
  const issue = issueKey(parsed.owner, parsed.repo, parsed.number)
  return [
    `Explain where the team on issue ${issue} stands, and what holds it up.`,
    `Read the team's status and its whole timeline in ${files.status}, and the recent terminal output of each of its agents in the files in ${files.output}.`,
    `Read issue ${issue} on GitHub with its comments, and its pull request if it has one.`,
    'Then tell me in a few lines where the team stands, what it waits on and why, and what I could do, with the exact words to send where that helps.',
    'Then wait for my questions.',
    'The app writes the output files again each time I press Explain, so read them again when I ask again.',
    'Only read and explain.',
    'Do not type into any session, and do not stop, restart or remove one.',
    'Do not change anything on GitHub, and do not change any files.'
  ].join(' ')
}

/** How the app lists an explainer: "Explain #12", or "Explain app#12" when the project has several repos. */
export function explainLabel(key: IssueKey, severalRepos: boolean): string {
  const parsed = parseIssueKey(key)
  if (!parsed) return `Explain ${key}`
  return severalRepos ? `Explain ${parsed.repo}#${parsed.number}` : `Explain #${parsed.number}`
}

/**
 * What a click on Explain does (#305): for a team that is not running, it
 * refuses; while the team's explainer is listed, stopped or not, it opens that
 * one and starts nothing; otherwise it starts one, and first forgets a record
 * whose session was removed outside the app or is not an explainer's.
 */
export type ExplainAction =
  | { kind: 'refuse'; reason: string }
  | { kind: 'open'; sessionId: string }
  | { kind: 'start'; forget: boolean }

export function explainAction(
  projectId: string,
  team: { running: boolean } | null,
  known: { sessionId: string } | null,
  sessions: readonly { id: string; name: string }[]
): ExplainAction {
  if (!team?.running) return { kind: 'refuse', reason: 'Only a running team can be explained.' }
  if (!known) return { kind: 'start', forget: false }
  const session = sessions.find((candidate) => candidate.id === known.sessionId)
  // Only a session whose name is an explainer's is one (docs/wiki/session-names.md).
  if (session && isExplainSessionName(projectId, session.name)) {
    return { kind: 'open', sessionId: session.id }
  }
  return { kind: 'start', forget: true }
}

/** The file an agent's recent terminal output is written to, in the output folder: `<agent-id>.txt`. */
export function outputFileName(agentId: string): string {
  if (!/^[a-z0-9][a-z0-9-]{0,63}$/.test(agentId)) {
    throw new Error(`Not an agent id: ${JSON.stringify(agentId)}`)
  }
  return `${agentId}.txt`
}
