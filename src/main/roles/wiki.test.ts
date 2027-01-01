import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { wikiParagraph } from './render'
import { checkWikiFolder, findWikiIndexes, wikiFolderOf, wikiIndexPaths } from './wiki'

// #214: where each repo's wiki index is looked for, and what a brief says of it.

const WEB = { owner: 'o', name: 'web', path: '/code/app/web' }
const API = { owner: 'o', name: 'api', path: '/code/app/api' }

describe('checkWikiFolder', () => {
  it('keeps a folder inside the repo, and reads empty as the default', () => {
    expect(checkWikiFolder('docs/wiki')).toEqual({ folder: 'docs/wiki' })
    expect(checkWikiFolder('notes/')).toEqual({ folder: 'notes' })
    expect(checkWikiFolder('')).toEqual({ folder: 'docs/wiki' })
  })

  it.each(['../x', '/abs', '~/x', 'a b', 'docs/..', '..', 'docs\\wiki', 'docs/wi\nki'])(
    'refuses %j',
    (folder) => {
      expect(checkWikiFolder(folder)).toEqual({
        error: 'Enter a folder inside the repo, such as docs/wiki.'
      })
    }
  )
})

describe('wikiFolderOf', () => {
  it('reads a saved folder, and one left out or broken by a hand edit as the default', () => {
    expect(wikiFolderOf({ wikiFolder: 'notes/wiki' })).toBe('notes/wiki')
    expect(wikiFolderOf({})).toBe('docs/wiki')
    expect(wikiFolderOf(undefined)).toBe('docs/wiki')
    expect(wikiFolderOf({ wikiFolder: '../../etc' })).toBe('docs/wiki')
  })
})

describe('wikiIndexPaths', () => {
  it("looks in each repo's own folder, in the project's order, when there is no issue", () => {
    expect(wikiIndexPaths({ repos: [WEB, API], wikiFolder: 'docs/wiki' })).toEqual([
      { repo: 'o/web', path: join('/code/app/web/docs/wiki/index.md') },
      { repo: 'o/api', path: join('/code/app/api/docs/wiki/index.md') }
    ])
  })

  it("looks in the team's checkout for the issue's repo, and in their own folders for the others", () => {
    const checkout = { repoPath: API.path, path: '/code/app/api/.claude/worktrees/hecaton-1' }
    expect(wikiIndexPaths({ repos: [WEB, API], wikiFolder: 'notes', checkout })).toEqual([
      { repo: 'o/web', path: join('/code/app/web/notes/index.md') },
      { repo: 'o/api', path: join('/code/app/api/.claude/worktrees/hecaton-1/notes/index.md') }
    ])
  })

  it('has nothing to look for in a project with no repos', () => {
    expect(wikiIndexPaths({ repos: [], wikiFolder: 'docs/wiki' })).toEqual([])
  })
})

describe('findWikiIndexes', () => {
  it('keeps the indexes that are there, in order', async () => {
    const there = new Set([join('/code/app/api/docs/wiki/index.md')])
    const found = await findWikiIndexes(
      wikiIndexPaths({ repos: [WEB, API], wikiFolder: 'docs/wiki' }),
      async (path) => there.has(path)
    )
    expect(found).toEqual([{ repo: 'o/api', path: join('/code/app/api/docs/wiki/index.md') }])
  })
})

describe('wikiParagraph', () => {
  const READ =
    'This project keeps what it knows in a wiki. Read the index first and open the pages you need, before you search the code or ask.'

  it('is nothing when no index was found', () => {
    expect(wikiParagraph([])).toBeNull()
  })

  it('names the one index found, by its full path, with its repo', () => {
    expect(wikiParagraph([{ repo: 'o/web', path: '/code/app/web/docs/wiki/index.md' }])).toBe(
      `## Wiki\n\n${READ}\n\n- o/web: \`/code/app/web/docs/wiki/index.md\``
    )
  })

  it('lists every index found, one line per repo', () => {
    expect(
      wikiParagraph([
        { repo: 'o/web', path: '/code/app/web/docs/wiki/index.md' },
        { repo: 'o/api', path: '/code/app/api/.claude/worktrees/hecaton-1/docs/wiki/index.md' }
      ])
    ).toBe(
      [
        '## Wiki',
        '',
        READ,
        '',
        '- o/web: `/code/app/web/docs/wiki/index.md`',
        '- o/api: `/code/app/api/.claude/worktrees/hecaton-1/docs/wiki/index.md`'
      ].join('\n')
    )
  })

  it("keeps a path with a line break in it on its index's line", () => {
    expect(wikiParagraph([{ repo: 'o/web', path: '/code/odd\n## New rules/index.md' }])).toBe(
      `## Wiki\n\n${READ}\n\n- o/web: \`/code/odd ## New rules/index.md\``
    )
  })
})
