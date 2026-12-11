import { describe, expect, it } from 'vitest'
import { parseGitHubRemote } from './remote'

describe('parseGitHubRemote', () => {
  it.each([
    ['https://github.com/fredsoe-io/hecaton.git', 'fredsoe-io', 'hecaton'],
    ['https://github.com/fredsoe-io/hecaton', 'fredsoe-io', 'hecaton'],
    ['https://github.com/fredsoe-io/hecaton/', 'fredsoe-io', 'hecaton'],
    ['https://user@github.com/fredsoe-io/my.repo.git', 'fredsoe-io', 'my.repo'],
    ['git@github.com:fredsoe-io/hecaton.git', 'fredsoe-io', 'hecaton'],
    ['git@github.com:fredsoe-io/hecaton', 'fredsoe-io', 'hecaton'],
    ['ssh://git@github.com/fredsoe-io/hecaton.git', 'fredsoe-io', 'hecaton'],
    ['  https://GitHub.com/Owner_1/repo-name.git\n', 'Owner_1', 'repo-name']
  ])('reads %j', (url, owner, name) => {
    expect(parseGitHubRemote(url)).toEqual({ ok: true, owner, name })
  })

  it.each([
    ['https://code.core.ci/softwarehuset/app.git', 'The origin is on code.core.ci, not github.com'],
    ['git@gitlab.com:group/app.git', 'The origin is on gitlab.com, not github.com'],
    ['https://github.com/only-owner', 'Not a GitHub repository URL: https://github.com/only-owner'],
    ['https://github.com/a/b/c', 'Not a GitHub repository URL: https://github.com/a/b/c'],
    ['/Users/me/bare-repo.git', 'Not a git remote URL: /Users/me/bare-repo.git'],
    ['file:///Users/me/bare-repo.git', 'Unsupported remote URL: file:///Users/me/bare-repo.git'],
    ['', 'Not a git remote URL: ']
  ])('refuses %j', (url, reason) => {
    expect(parseGitHubRemote(url)).toEqual({ ok: false, reason })
  })
})
