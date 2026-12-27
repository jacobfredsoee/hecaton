import { describe, expect, it } from 'vitest'
import { parseGitHubRemote, withoutCredentials } from './remote'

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
    [
      'https://git.example.com/example-org/app.git',
      'The origin is on git.example.com, not github.com'
    ],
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

describe('credentials in remote URLs', () => {
  it.each([
    'https://x-access-token:ghp_SECRET123@github.com/owner/repo/extra',
    'https://ghp_SECRET123@github.com/owner',
    'ftp://user:ghp_SECRET123@host.example/x',
    'https://user:ghp_SECRET123@gitlab.com/group/app.git',
    'not a url //user:ghp_SECRET123@host/x',
    'https://user:ghp_SECRET123@github.com/owner/%E0%A4%A'
  ])('never puts them in a reason: %s', (url) => {
    const result = parseGitHubRemote(url)
    expect(result.ok).toBe(false)
    if (!result.ok) expect(result.reason).not.toContain('SECRET123')
  })

  it('reads owner and name from a credentialed GitHub URL without keeping the token', () => {
    expect(parseGitHubRemote('https://x-access-token:ghp_SECRET123@github.com/o/r.git')).toEqual({
      ok: true,
      owner: 'o',
      name: 'r'
    })
  })

  it.each([
    ['https://user:pw@github.com/o/r', 'https://github.com/o/r'],
    ['https://token@github.com/o/r', 'https://github.com/o/r'],
    ['https://github.com/o/r', 'https://github.com/o/r'],
    ['token@github.com:o/r.git', 'github.com:o/r.git'],
    ['/local/path.git', '/local/path.git']
  ])('withoutCredentials(%j) is %j', (url, expected) => {
    expect(withoutCredentials(url)).toBe(expected)
  })
})
