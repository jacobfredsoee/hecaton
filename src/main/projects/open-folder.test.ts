import { mkdirSync, writeFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { createRepo, tempFolder } from '../../../test/helpers/git'
import {
  chooseOpen,
  openFolder,
  openRequestFrom,
  parseOpenRequest,
  readFolderFacts,
  requestedFolder,
  type FolderFacts,
  type OpenRequest
} from './open-folder'

const PROJECTS = [
  { id: 'work', baseFolder: '/Users/j/work' },
  { id: 'hecaton', baseFolder: '/Users/j/work/hecaton' },
  { id: 'memini', baseFolder: '/Users/j/memini' }
]

/** A folder that exists, in no git repository unless `gitTop` says so. */
function found(realPath: string, gitTop: string | null = null): FolderFacts {
  return { realPath, gitTop }
}

const MISSING: FolderFacts = { realPath: null, gitTop: null }

/** A request for an absolute folder, as the installed command sends one. */
function at(folder: string): OpenRequest {
  return { folder, cwd: '/' }
}

describe('openRequestFrom', () => {
  it('reads the folder after the installed app', () => {
    expect(
      openRequestFrom(['/Applications/Hecaton.app/Contents/MacOS/Hecaton', '/x'], false, '/')
    ).toEqual({ folder: '/x', cwd: '/' })
  })

  it('skips switches, such as the data folder and a process serial number', () => {
    expect(
      openRequestFrom(
        ['Hecaton', '-psn_0_12345', '--user-data-dir=/d', '.'],
        false,
        '/Users/j/memini'
      )
    ).toEqual({ folder: '.', cwd: '/Users/j/memini' })
  })

  it('skips the app folder of a start as electron <app>, as the end-to-end tests make', () => {
    expect(
      openRequestFrom(
        [
          'electron',
          '--inspect=0',
          '--remote-debugging-port=0',
          '/src/hecaton',
          '--user-data-dir=/d',
          'api'
        ],
        true,
        '/Users/j/work'
      )
    ).toEqual({ folder: 'api', cwd: '/Users/j/work' })
  })

  it('is null with no folder: a plain start', () => {
    expect(openRequestFrom(['Hecaton'], false, '/')).toBeNull()
    expect(openRequestFrom(['Hecaton', '--user-data-dir=/d'], false, '/')).toBeNull()
    expect(
      openRequestFrom(['electron', '/src/hecaton', '--user-data-dir=/d'], true, '/')
    ).toBeNull()
  })
})

describe('parseOpenRequest', () => {
  it('takes a folder and the folder it ran in', () => {
    expect(parseOpenRequest({ folder: '.', cwd: '/Users/j' })).toEqual({
      folder: '.',
      cwd: '/Users/j'
    })
  })

  it('is null for a start that sent no folder, or anything else', () => {
    expect(parseOpenRequest({})).toBeNull()
    expect(parseOpenRequest(undefined)).toBeNull()
    expect(parseOpenRequest({ folder: 3, cwd: '/' })).toBeNull()
    expect(parseOpenRequest({ folder: '', cwd: '/' })).toBeNull()
  })
})

describe('requestedFolder', () => {
  it('reads a relative folder against the folder the command ran in', () => {
    expect(requestedFolder({ folder: '.', cwd: '/Users/j/work' })).toBe(resolve('/Users/j/work'))
    expect(requestedFolder({ folder: 'hecaton/src', cwd: '/Users/j/work' })).toBe(
      resolve('/Users/j/work/hecaton/src')
    )
    expect(requestedFolder({ folder: '../memini', cwd: '/Users/j/work' })).toBe(
      resolve('/Users/j/memini')
    )
  })

  it('keeps an absolute folder, tidied', () => {
    expect(requestedFolder({ folder: '/Users/j/memini/./', cwd: '/elsewhere' })).toBe(
      resolve('/Users/j/memini')
    )
  })
})

describe('chooseOpen', () => {
  it('selects the project of its base folder', () => {
    expect(chooseOpen(at('/Users/j/memini'), found('/Users/j/memini'), PROJECTS)).toEqual({
      kind: 'select',
      projectId: 'memini'
    })
  })

  it('selects the project of a folder inside its base folder', () => {
    expect(
      chooseOpen(
        at('/Users/j/memini/app/src'),
        found('/Users/j/memini/app/src', '/Users/j/memini/app'),
        PROJECTS
      )
    ).toEqual({ kind: 'select', projectId: 'memini' })
  })

  it('selects the nearest of two projects that hold the folder', () => {
    const folder = '/Users/j/work/hecaton/.claude/worktrees/hecaton-2'
    expect(chooseOpen(at(folder), found(folder, folder), PROJECTS)).toEqual({
      kind: 'select',
      projectId: 'hecaton'
    })
    expect(chooseOpen(at('/Users/j/work/shop'), found('/Users/j/work/shop'), PROJECTS)).toEqual({
      kind: 'select',
      projectId: 'work'
    })
  })

  it('goes by the real path, as base folders are kept', () => {
    expect(chooseOpen(at('/link/to/memini'), found('/Users/j/memini'), PROJECTS)).toEqual({
      kind: 'select',
      projectId: 'memini'
    })
  })

  it('adds a new folder as a project', () => {
    expect(chooseOpen(at('/Users/j/notes'), found('/Users/j/notes'), PROJECTS)).toEqual({
      kind: 'add',
      folder: '/Users/j/notes'
    })
  })

  it('does not take a folder whose name only starts with a base folder as inside it', () => {
    expect(chooseOpen(at('/Users/j/memini-web'), found('/Users/j/memini-web'), PROJECTS)).toEqual({
      kind: 'add',
      folder: '/Users/j/memini-web'
    })
  })

  it('adds the top folder of the git repository a new folder is in', () => {
    expect(
      chooseOpen(
        at('/Users/j/shop/web/src'),
        found('/Users/j/shop/web/src', '/Users/j/shop/web'),
        PROJECTS
      )
    ).toEqual({ kind: 'add', folder: '/Users/j/shop/web' })
  })

  it('adds nothing for a folder that does not exist, and says so', () => {
    expect(chooseOpen(at('/Users/j/nope'), MISSING, PROJECTS)).toEqual({
      kind: 'missing',
      message: `Cannot open ${resolve('/Users/j/nope')}: the folder does not exist.`
    })
  })

  it('reads a relative folder against the folder the command ran in', () => {
    expect(chooseOpen({ folder: '../nope', cwd: '/Users/j/memini' }, MISSING, PROJECTS)).toEqual({
      kind: 'missing',
      message: `Cannot open ${resolve('/Users/j/nope')}: the folder does not exist.`
    })
  })

  it('adds a folder when there is no project yet', () => {
    expect(chooseOpen(at('/Users/j/memini'), found('/Users/j/memini'), [])).toEqual({
      kind: 'add',
      folder: '/Users/j/memini'
    })
  })
})

describe('readFolderFacts and openFolder', () => {
  let base: { path: string; cleanup(): void }
  beforeEach(() => {
    base = tempFolder('hecaton-open-')
  })
  afterEach(() => base.cleanup())

  it('reads the real path and the top of the git repository', async () => {
    const repo = createRepo(join(base.path, 'shop'))
    const src = join(repo, 'src')
    mkdirSync(src)
    expect(await readFolderFacts(join(base.path, 'shop', '.', 'src'))).toEqual({
      realPath: src,
      gitTop: repo
    })
    expect(await readFolderFacts(base.path)).toEqual({ realPath: base.path, gitTop: null })
  })

  it('finds no folder where there is none, or a file', async () => {
    const file = join(base.path, 'notes.txt')
    writeFileSync(file, 'notes')
    expect(await readFolderFacts(join(base.path, 'nope'))).toEqual({ realPath: null, gitTop: null })
    expect(await readFolderFacts(file)).toEqual({ realPath: null, gitTop: null })
  })

  /** A store that records what it was asked, over `projects`. */
  function store(projects: { id: string; baseFolder: string }[]) {
    const calls: string[] = []
    return {
      calls,
      state: () => ({ projects }),
      select: async (id: string) => void calls.push(`select ${id}`),
      add: async (folder: string) => void calls.push(`add ${folder}`)
    }
  }

  it('selects, adds or says why, and nothing more', async () => {
    const repo = createRepo(join(base.path, 'shop'))
    mkdirSync(join(repo, 'src'))
    const problems: string[] = []
    const projects = store([{ id: 'shop', baseFolder: repo }])
    const onProblem = (message: string): void => void problems.push(message)

    await openFolder({ folder: 'src', cwd: repo }, { projects, onProblem })
    await openFolder({ folder: '.', cwd: base.path }, { projects, onProblem })
    await openFolder({ folder: 'nope', cwd: base.path }, { projects, onProblem })

    expect(projects.calls).toEqual([`select shop`, `add ${base.path}`])
    expect(problems).toEqual([`Cannot open ${join(base.path, 'nope')}: the folder does not exist.`])
  })
})
