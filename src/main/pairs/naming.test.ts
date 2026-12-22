import { describe, expect, it } from 'vitest'
import { chatNumber, roleAgentNumber } from '../sessions/agents'
import { isTalkSessionName, talkSessionName } from '../sessions/talks'
import { escapeRegExp, pairSessionName, repoPart } from './naming'

describe('repoPart (#140)', () => {
  it('is none when the project has one repo', () => {
    expect(repoPart('hecaton', 'hecaton', ['hecaton'])).toBeNull()
    expect(repoPart('memini', 'memini', ['memini'])).toBeNull()
    expect(repoPart('app', 'web', ['web'])).toBeNull()
  })

  it("takes the project's name off the front of a repo that starts with it", () => {
    const repos = ['finansberegner-backend', 'finansberegner-app']
    expect(repoPart('finansberegner', 'finansberegner-backend', repos)).toBe('backend')
    expect(repoPart('finansberegner', 'finansberegner-app', repos)).toBe('app')
  })

  it("keeps a repo that does not start with the project's name", () => {
    const repos = ['oracle-api', 'oracle-web']
    expect(repoPart('boardgame-rag', 'oracle-api', repos)).toBe('oracle-api')
    // Only a whole word comes off: "memini" is not "mem-".
    expect(repoPart('mem', 'memini', ['memini', 'mem-web'])).toBe('memini')
  })

  it("keeps a repo that is the project's name", () => {
    const repos = ['memini', 'memini-backend']
    expect(repoPart('memini', 'memini', repos)).toBe('memini')
    expect(repoPart('memini', 'memini-backend', repos)).toBe('backend')
  })

  it('keeps the full slug of a repo that would shorten to the same part as another', () => {
    // "app-web" would be "web", which the repo "web" is.
    expect(repoPart('app', 'app-web', ['app-web', 'web'])).toBe('app-web')
    expect(repoPart('app', 'web', ['app-web', 'web'])).toBe('web')
    // "app-app-web" would be "app-web", the full slug of another repo.
    expect(repoPart('app', 'app-app-web', ['app-app-web', 'app-web'])).toBe('app-app-web')
    expect(repoPart('app', 'app-web', ['app-app-web', 'app-web'])).toBe('web')
  })

  it('never gives two repos of a project the same part', () => {
    const projects = ['app', 'my-app', 'a1']
    const names = [
      'app',
      'web',
      'app-web',
      'app-app-web',
      'my-app-web',
      'Web.JS',
      'app-12',
      '12',
      'a1-x'
    ]
    for (const project of projects) {
      // Every two of them, every three in a row, and all of them.
      const sets = [
        ...names.flatMap((a, i) => names.slice(i + 1).map((b) => [a, b])),
        ...names.slice(0, -2).map((name, i) => [name, names[i + 1], names[i + 2]]),
        names
      ] as string[][]
      for (const repos of sets) {
        const parts = repos.map((repo) => repoPart(project, repo, repos))
        expect(new Set(parts).size, `${project}: ${repos.join(', ')}`).toBe(repos.length)
        expect(parts).not.toContain(null)
        expect(parts).not.toContain('')
      }
    }
  })

  it('is a slug, whatever the repo is called', () => {
    expect(repoPart('app', 'Lib.JS', ['Lib.JS', 'web'])).toBe('lib-js')
    expect(repoPart('app', 'App.Web', ['App.Web', 'web2'])).toBe('web')
    expect(repoPart('app', '...', ['...', 'web'])).toBe('repo')
  })
})

describe('pairSessionName (#140)', () => {
  const name = (project: string, repo: string, repos: string[], issue: number, role: string) =>
    pairSessionName(project, repoPart(project, repo, repos), issue, role)

  it('leaves the repo out when it only repeats the project', () => {
    expect(name('hecaton', 'hecaton', ['hecaton'], 131, 'worker')).toBe(
      'hecaton-hecaton-131-worker'
    )
    expect(name('memini', 'memini', ['memini'], 12, 'reviewer')).toBe('hecaton-memini-12-reviewer')
  })

  it('shortens the repo in a project with several', () => {
    const repos = ['finansberegner-backend', 'finansberegner-app']
    expect(name('finansberegner', 'finansberegner-backend', repos, 12, 'worker')).toBe(
      'hecaton-finansberegner-backend-12-worker'
    )
    expect(name('boardgame-rag', 'oracle-api', ['oracle-api', 'oracle-web'], 3, 'worker')).toBe(
      'hecaton-boardgame-rag-oracle-api-3-worker'
    )
  })

  it('names a talk the same way', () => {
    expect(talkSessionName('memini', repoPart('memini', 'memini', ['memini']), 12)).toBe(
      'hecaton-memini-12-talk'
    )
    const repos = ['finansberegner-backend', 'finansberegner-app']
    expect(
      talkSessionName('finansberegner', repoPart('finansberegner', 'finansberegner-app', repos), 7)
    ).toBe('hecaton-finansberegner-app-7-talk')
  })
})

describe('session names of one project (#140)', () => {
  // Own roles may be any lower-case letters, digits and dashes but the
  // built-in and reserved names, so some look like a number or a pair's tail.
  const ownRoles = [
    'planner',
    'x',
    'r2d2',
    '12',
    '3-worker',
    'worker-2',
    'web-12',
    '12-talk',
    'talk-web',
    'chat-1'
  ]
  const builtIn = ['worker', 'reviewer']
  const parts = [null, 'web', 'web-12', '12', 'chat', 'talk', 'worker']
  const issues = [1, 12]
  const numbers = [1, 2, 12]

  type Kind = { kind: 'pair' } | { kind: 'talk' } | { kind: 'chat' } | { kind: 'own'; role: string }

  function names(project: string): { name: string; is: Kind }[] {
    return [
      ...parts.flatMap((part) =>
        issues.flatMap((issue) => [
          ...builtIn.map((role) => ({
            name: pairSessionName(project, part, issue, role),
            is: { kind: 'pair' } as Kind
          })),
          { name: talkSessionName(project, part, issue), is: { kind: 'talk' } as Kind }
        ])
      ),
      ...numbers.map((n) => ({
        name: `hecaton-${project}-chat-${n}`,
        is: { kind: 'chat' } as Kind
      })),
      ...ownRoles.flatMap((role) =>
        numbers.map((n) => ({
          name: `hecaton-${project}-${role}-${n}`,
          is: { kind: 'own', role } as Kind
        }))
      )
    ]
  }

  it('never gives a pair agent, a talk, a chat and an own-role agent the same name', () => {
    for (const project of ['app', 'my-app', 'a1', 'hecaton']) {
      const all = names(project).map(({ name }) => name)
      expect(new Set(all).size, project).toBe(all.length)
    }
  })

  it('never takes a name of one kind for another', () => {
    for (const project of ['app', 'my-app', 'a1', 'hecaton']) {
      for (const { name, is } of names(project)) {
        expect(isTalkSessionName(project, name), name).toBe(is.kind === 'talk')
        expect(chatNumber(project, name) !== null, name).toBe(is.kind === 'chat')
        for (const role of ownRoles) {
          expect(roleAgentNumber(project, role, name) !== null, `${role}: ${name}`).toBe(
            is.kind === 'own' && is.role === role
          )
        }
      }
    }
  })
})

describe('escapeRegExp (#519)', () => {
  it('escapes every character a pattern treats as special', () => {
    for (const char of '.*+?^${}()|[]\\') {
      expect(new RegExp(`^${escapeRegExp(char)}$`).test(char)).toBe(true)
    }
    expect(escapeRegExp('a.p')).toBe('a\\.p')
  })

  it('makes a project id such as a.p match only itself', () => {
    const pattern = new RegExp(`^${escapeRegExp('a.p')}$`)
    expect(pattern.test('a.p')).toBe(true)
    expect(pattern.test('axp')).toBe(false)
  })
})
