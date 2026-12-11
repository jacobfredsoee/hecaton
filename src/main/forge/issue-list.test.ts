import { describe, expect, it, vi } from 'vitest'
import { FakeForge } from '../../../test/helpers/fake-forge'
import type { Repo } from '../../shared/projects'
import { ForgeError, type ForgeIssue } from './forge'
import { groupIssues, IssueListService } from './issue-list'

function issue(number: number, updatedAt: string, labels: string[] = []): ForgeIssue {
  return {
    number,
    title: `Issue ${number}`,
    body: '',
    labels,
    url: `https://github.com/o/app/issues/${number}`,
    updatedAt
  }
}

const app = { owner: 'o', name: 'app' }
const lib = { owner: 'o', name: 'lib' }

describe('groupIssues', () => {
  it('puts issues an open pull request closes under "Has open PR", the rest under "Ready"', () => {
    const { ready, hasOpenPr } = groupIssues(
      [
        {
          repo: app,
          issues: [issue(1, '2026-12-01T00:00:00Z'), issue(2, '2026-12-02T00:00:00Z')],
          pullRequests: [
            {
              number: 9,
              headBranch: 'b',
              url: 'https://github.com/o/app/pull/9',
              closes: ['o/app#2']
            }
          ]
        }
      ],
      []
    )
    expect(ready.map((row) => row.key)).toEqual(['o/app#1'])
    expect(hasOpenPr).toMatchObject([
      { key: 'o/app#2', pullRequest: { number: 9, url: 'https://github.com/o/app/pull/9' } }
    ])
  })

  it('lists the newest first across repos', () => {
    const { ready } = groupIssues(
      [
        {
          repo: app,
          issues: [issue(1, '2026-12-01T00:00:00Z'), issue(3, '2026-12-03T00:00:00Z')],
          pullRequests: []
        },
        { repo: lib, issues: [issue(1, '2026-12-02T00:00:00Z')], pullRequests: [] }
      ],
      []
    )
    expect(ready.map((row) => row.key)).toEqual(['o/app#3', 'o/lib#1', 'o/app#1'])
    expect(ready[1]).toMatchObject({ repo: 'o/lib', number: 1, title: 'Issue 1' })
  })

  it('leaves out issues with a hidden label', () => {
    const { ready } = groupIssues(
      [
        {
          repo: app,
          issues: [
            issue(1, '2026-12-01T00:00:00Z', ['needs:jacob']),
            issue(2, '2026-12-01T00:00:00Z', ['bug'])
          ],
          pullRequests: []
        }
      ],
      ['needs:jacob']
    )
    expect(ready.map((row) => row.number)).toEqual([2])
  })

  it('does not match a pull request in one repo to the same number in another', () => {
    const { hasOpenPr } = groupIssues(
      [
        { repo: app, issues: [issue(5, '2026-12-01T00:00:00Z')], pullRequests: [] },
        {
          repo: lib,
          issues: [],
          pullRequests: [{ number: 1, headBranch: 'b', url: 'u', closes: ['o/lib#5'] }]
        }
      ],
      []
    )
    expect(hasOpenPr).toEqual([])
  })
})

function repo(name: string): Repo {
  return { path: `/code/${name}`, folder: name, owner: 'o', name, defaultBranch: 'main' }
}

function setup(repos: Repo[] = [repo('app'), repo('lib')]) {
  const forge = new FakeForge()
  const onChange = vi.fn()
  const service = new IssueListService({
    forge,
    project: (id) => (id === 'p' ? { repos, hiddenLabels: ['needs:jacob'] } : null),
    onChange,
    now: () => 1000
  })
  return { forge, onChange, service }
}

describe('IssueListService', () => {
  it('fetches every repo and reports the grouped list', async () => {
    const { forge, onChange, service } = setup()
    forge.issues.set('o/app', [issue(1, '2026-12-01T00:00:00Z')])
    forge.issues.set('o/lib', [
      issue(2, '2026-12-02T00:00:00Z'),
      issue(3, '2026-12-03T00:00:00Z', ['needs:jacob'])
    ])

    expect(service.view('p').refreshedAt).toBeNull()
    await service.refresh('p')

    const view = service.view('p')
    expect(view).toMatchObject({
      projectId: 'p',
      showRepo: true,
      refreshedAt: 1000,
      repos: [
        { repo: 'o/app', loading: false, error: null },
        { repo: 'o/lib', loading: false, error: null }
      ]
    })
    expect(view.ready.map((row) => row.key)).toEqual(['o/lib#2', 'o/app#1'])
    expect(onChange).toHaveBeenLastCalledWith(view)
  })

  it('shows one failing repo with its reason and still lists the others', async () => {
    const { forge, service } = setup()
    forge.issues.set('o/app', [issue(1, '2026-12-01T00:00:00Z')])
    forge.failures.set('o/lib', new ForgeError('no-access', 'No access to this repository: o/lib'))
    await service.refresh('p')
    const view = service.view('p')
    expect(view.ready.map((row) => row.key)).toEqual(['o/app#1'])
    expect(view.repos[1]).toEqual({
      repo: 'o/lib',
      loading: false,
      error: { kind: 'no-access', message: 'No access to this repository: o/lib' }
    })
  })

  it('never runs two fetches of the same repo at once', async () => {
    const { forge, service } = setup([repo('app')])
    let open: () => void = () => {}
    forge.gate = new Promise((done) => (open = done))
    const first = service.refresh('p')
    const second = service.refresh('p')
    expect(service.view('p').repos[0]?.loading).toBe(true)
    open()
    await Promise.all([first, second])
    expect(forge.calls).toEqual(['listOpenIssues o/app', 'listOpenPullRequests o/app'])
  })

  it('shows the repo only when the project has more than one', async () => {
    const { service } = setup([repo('app')])
    expect(service.view('p').showRepo).toBe(false)
  })

  it('ignores a project that is gone', async () => {
    const { onChange, service } = setup()
    await service.refresh('gone')
    expect(onChange).not.toHaveBeenCalled()
  })
})
