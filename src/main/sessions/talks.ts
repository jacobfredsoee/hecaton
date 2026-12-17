// Talks (#123): a chat about one issue, started from the issue view with a
// first prompt that points it at the issue. See docs/wiki/chats-and-talks.md
// and docs/wiki/issue-view.md. Pure functions, so the prompt and the session
// name are unit tested.

import { issueKey, parseIssueKey, type IssueKey } from '../../shared/issues'
import { pairSessionName } from '../pairs/naming'

/**
 * The word a talk's session name ends in. A role named so would give a pair
 * agent the same session name as a talk, so it is reserved
 * (docs/wiki/role-files.md).
 */
export const TALK_WORD = 'talk'

/**
 * A talk's session name: `hecaton-<project>-<number>-talk`, or
 * `hecaton-<project>-<repo>-<number>-talk` in a project with several repos,
 * as a pair agent's whose role is `talk`. `part` is what `repoPart` gives.
 * It ends in a word, so it is never a chat's (`hecaton-<project>-chat-<n>`) or
 * an agent from the agent bar's (`hecaton-<project>-<role>-<n>`), which end in a number.
 */
export function talkSessionName(
  projectId: string,
  part: string | null,
  issueNumber: number
): string {
  return pairSessionName(projectId, part, issueNumber, TALK_WORD)
}

/**
 * Whether a session name is a talk's of this project. The repo part is
 * optional, so a talk started before #140, which always has one, is still one.
 */
export function isTalkSessionName(projectId: string, name: string): boolean {
  return new RegExp(
    `^hecaton-${escape(projectId)}-(?:[a-z0-9]+(?:-[a-z0-9]+)*-)?\\d+-${TALK_WORD}$`
  ).test(name)
}

/**
 * The talk's first prompt: fixed text with only the issue's key filled in,
 * never its title or description. The agent reads the issue itself. Throws
 * for anything that is not a key, so no other text can get in.
 */
export function talkPrompt(key: IssueKey): string {
  const parsed = parseIssueKey(key)
  if (!parsed) throw new Error(`Not an issue key: ${JSON.stringify(key)}`)
  const issue = issueKey(parsed.owner, parsed.repo, parsed.number)
  return [
    `Read issue ${issue} on GitHub, with its comments and any issues it links to.`,
    'Then tell me in a few lines what it asks for and what looks unclear or missing, and ask what I want to do with it.',
    'We may refine it, split it, or just talk it through.',
    'Do not change the issue or file new ones until I say so, and show me the change before you make it.',
    'Do not change any files.'
  ].join(' ')
}

/** How the app lists a talk: "Talk #12", or "Talk app#12" when the project has several repos. */
export function talkLabel(key: IssueKey, severalRepos: boolean): string {
  const parsed = parseIssueKey(key)
  if (!parsed) return `Talk ${key}`
  return severalRepos ? `Talk ${parsed.repo}#${parsed.number}` : `Talk #${parsed.number}`
}

function escape(text: string): string {
  return text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
}
