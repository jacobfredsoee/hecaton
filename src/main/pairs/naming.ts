// Names for a pair's sessions and agents. See docs/wiki/session-names.md.

import { slugify } from '../../shared/slug'

/**
 * The repo part of a session name (#140): none when the project has one repo,
 * so a name does not repeat the project. With several, the repo's slug, with
 * `<project>-` taken off its front when it starts with that. The full slug is
 * kept when what is left would be empty or the same as another repo's part,
 * shortened or not, so two repos never get the same part.
 *
 * `repos` are the names of the project's repos, this one among them.
 */
export function repoPart(projectId: string, repo: string, repos: readonly string[]): string | null {
  if (repos.length <= 1) return null
  const full = repoSlug(repo)
  const short = shorten(projectId, full)
  if (short === full) return full
  // Every part another repo could get: its full slug, or that shortened.
  const taken = repos
    .map(repoSlug)
    .filter((slug) => slug !== full)
    .flatMap((slug) => [slug, shorten(projectId, slug)])
  return short === '' || taken.includes(short) ? full : short
}

/**
 * `hecaton-<project>-<number>-<role>`, or `hecaton-<project>-<repo>-<number>-<role>`
 * with a repo part. `part` is what `repoPart` gives, already a slug. Lower case.
 */
export function pairSessionName(
  projectId: string,
  part: string | null,
  issueNumber: number,
  role: string
): string {
  return `hecaton-${projectId}-${part === null ? '' : `${part}-`}${issueNumber}-${role}`
}

/** The agent id within its team, such as `worker-1`. */
export function agentId(role: string, index: number): string {
  return `${role}-${index}`
}

/** Text as a regular expression matches it literally, such as a project id in a session name's pattern. */
export function escapeRegExp(text: string): string {
  return text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
}

function repoSlug(repo: string): string {
  return slugify(repo, 40) || 'repo'
}

function shorten(projectId: string, slug: string): string {
  const prefix = `${projectId}-`
  return slug.startsWith(prefix) ? slug.slice(prefix.length) : slug
}
