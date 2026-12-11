import { mkdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { createRepo, git, tempFolder } from '../../../test/helpers/git'
import { discoverRepos } from './discovery'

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
      origin: 'ssh://git@code.core.ci:30222/softwarehuset/internal.git',
      originHead: 'main'
    })
    expect(await discoverRepos(base.path)).toEqual({
      repos: [],
      unusable: [
        {
          path: join(base.path, 'internal'),
          folder: 'internal',
          reason: 'The origin is on code.core.ci, not github.com'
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
