// The failing default branches that hold teams back (docs/wiki/stuck.md, #88).
// Pure: the teams in, one failure per failed run out.

import type { MainFailureView, PairAgentsView } from '../../shared/agents'

/**
 * The teams held back by the Main healthy gate, grouped by failed run: one
 * failure per repo and run link, in the order its first team is listed, with
 * what it holds back as `PR #n` or `#n`. Only a running team is held back.
 */
export function mainFailures(pairs: readonly PairAgentsView[]): MainFailureView[] {
  const failures = new Map<string, MainFailureView>()
  for (const pair of pairs) {
    const stuck = pair.status === 'running' ? pair.merge?.stuck : undefined
    if (stuck?.gate !== 'main-healthy') continue
    const key = `${pair.repo} ${stuck.link ?? ''}`
    const failure = failures.get(key) ?? {
      key,
      repo: pair.repo,
      reason: stuck.reason,
      ...(stuck.link ? { link: stuck.link } : {}),
      held: []
    }
    failure.held.push(
      pair.merge?.pullRequest ? `PR #${pair.merge.pullRequest.number}` : `#${pair.issueNumber}`
    )
    failures.set(key, failure)
  }
  return [...failures.values()]
}
