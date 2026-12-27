import { mkdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { createRepo, git, tempFolder } from '../../../test/helpers/git'
import { discoverRepos, mapLimit } from './discovery'

let base: { path: string; cleanup(): void }
beforeEach(() => {
  base = tempFolder('hecaton-discovery-')
})
afterEach(() => base.cleanup())

describe('discoverRepos', () => {
  it('takes a base folder that is a repository as the only repo', async () => {
    createRepo(base.path, {
      origin: 'https://github.com/fredsoe-io/memini.git',
      originHead: 'main'
    })
    // A child repository inside it does not count.
    createRepo(join(base.path, 'vendor'), { origin: 'https://github.com/x/y.git' })

    expect(await discoverRepos(base.path)).toEqual({
      repos: [
        {
          path: base.path,
          folder: base.path.split('/').at(-1),
          owner: 'fredsoe-io',
          name: 'memini',
          defaultBranch: 'main'
        }
      ],
      unusable: []
    })
  })

  it('takes every child repository of a folder of several repos', async () => {
    createRepo(join(base.path, 'api'), {
      origin: 'git@github.com:fredsoe-io/finans-api.git',
      originHead: 'develop'
    })
    createRepo(join(base.path, 'web'), {
      origin: 'https://github.com/fredsoe-io/finans-web',
      originHead: 'main'
    })
    mkdirSync(join(base.path, 'notes'))
    writeFileSync(join(base.path, 'README.md'), 'not a repo')

    const { repos, unusable } = await discoverRepos(base.path)
    expect(repos).toEqual([
      {
        path: join(base.path, 'api'),
        folder: 'api',
        owner: 'fredsoe-io',
        name: 'finans-api',
        defaultBranch: 'develop'
      },
      {
        path: join(base.path, 'web'),
        folder: 'web',
        owner: 'fredsoe-io',
        name: 'finans-web',
        defaultBranch: 'main'
      }
    ])
    expect(unusable).toEqual([])
  })

  it('skips a child that is a linked worktree, and says why', async () => {
    const main = createRepo(join(base.path, 'app'), {
      origin: 'https://github.com/fredsoe-io/app.git',
      originHead: 'main',
      commit: true
    })
    git(main, 'worktree', 'add', '--quiet', join(base.path, 'app-feature'), '-b', 'feature')

    const { repos, unusable } = await discoverRepos(base.path)
    expect(repos.map((repo) => repo.folder)).toEqual(['app'])
    expect(unusable).toEqual([
      {
        path: join(base.path, 'app-feature'),
        folder: 'app-feature',
        reason: 'A linked worktree, not a repository of its own'
      }
    ])
  })

  it('lists a repo whose origin is not on GitHub, with the reason', async () => {
    createRepo(join(base.path, 'internal'), {
      origin: 'ssh://git@git.example.com:2222/example-org/internal.git',
      originHead: 'main'
    })
    expect(await discoverRepos(base.path)).toEqual({
      repos: [],
      unusable: [
        {
          path: join(base.path, 'internal'),
          folder: 'internal',
          reason: 'The origin is on git.example.com, not github.com'
        }
      ]
    })
  })

  it('lists a repo without an origin, with the reason', async () => {
    createRepo(join(base.path, 'scratch'))
    expect((await discoverRepos(base.path)).unusable).toEqual([
      { path: join(base.path, 'scratch'), folder: 'scratch', reason: 'It has no origin remote' }
    ])
  })

  it('falls back to origin/main or origin/master when origin/HEAD is not set', async () => {
    createRepo(join(base.path, 'a'), {
      origin: 'https://github.com/o/a.git',
      remoteBranches: ['master']
    })
    createRepo(join(base.path, 'b'), { origin: 'https://github.com/o/b.git' })

    const { repos, unusable } = await discoverRepos(base.path)
    expect(repos).toMatchObject([{ folder: 'a', defaultBranch: 'master' }])
    expect(unusable).toMatchObject([
      { folder: 'b', reason: expect.stringContaining('git remote set-head origin --auto') }
    ])
  })

  it('reports a base folder that does not exist', async () => {
    const missing = join(base.path, 'gone')
    expect(await discoverRepos(missing)).toEqual({
      repos: [],
      unusable: [{ path: missing, folder: 'gone', reason: 'The folder does not exist' }]
    })
  })
})

describe('discoverRepos when a repo fails', () => {
  it('keeps a token in the origin URL out of the reason', async () => {
    createRepo(join(base.path, 'leaky'), {
      origin: 'https://x-access-token:ghp_SECRET123@github.com/owner/repo/extra',
      originHead: 'main'
    })
    const { unusable } = await discoverRepos(base.path)
    expect(unusable).toHaveLength(1)
    expect(unusable[0]?.reason).toBe(
      'Not a GitHub repository URL: https://github.com/owner/repo/extra'
    )
  })

  it('shows what git said when it refuses a repo, and still reads the others', async () => {
    createRepo(join(base.path, 'good'), {
      origin: 'https://github.com/o/good.git',
      originHead: 'main'
    })
    // A .git folder git does not accept as a repository.
    mkdirSync(join(base.path, 'broken', '.git'), { recursive: true })

    const { repos, unusable } = await discoverRepos(base.path)
    expect(repos.map((repo) => repo.folder)).toEqual(['good'])
    expect(unusable).toEqual([
      {
        path: join(base.path, 'broken'),
        folder: 'broken',
        reason: expect.stringMatching(/^git: fatal: not a git repository/)
      }
    ])
  })

  it('lists each repo as unusable when git cannot run, instead of failing', async () => {
    createRepo(join(base.path, 'a'), { origin: 'https://github.com/o/a.git', originHead: 'main' })
    const path = process.env['PATH']
    process.env['PATH'] = base.path
    try {
      expect(await discoverRepos(base.path)).toEqual({
        repos: [],
        unusable: [{ path: join(base.path, 'a'), folder: 'a', reason: 'Command not found: git' }]
      })
    } finally {
      process.env['PATH'] = path
    }
  })
})

describe('mapLimit', () => {
  it('runs at most the limit at once and keeps the order', async () => {
    let running = 0
    let most = 0
    const results = await mapLimit([5, 1, 4, 2, 3, 0, 6, 7, 8, 9], 3, async (n) => {
      running++
      most = Math.max(most, running)
      await new Promise((done) => setTimeout(done, n))
      running--
      return n * 10
    })
    expect(results).toEqual([50, 10, 40, 20, 30, 0, 60, 70, 80, 90])
    expect(most).toBe(3)
  })

  it('handles an empty list', async () => {
    expect(await mapLimit([], 8, async () => 1)).toEqual([])
  })
})
