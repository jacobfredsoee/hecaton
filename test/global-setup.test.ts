// The global setup of both test runs (#333): which temporary folders a run
// removes when it starts, and the check at its end that no test left one.

import { existsSync, mkdirSync, mkdtempSync, readdirSync, utimesSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import globalSetup, {
  leftBehind,
  removeStaleFolders,
  STALE_AFTER_MS,
  staleFolders
} from './global-setup'
import { GIT_REPO_VARIABLES, tempFolder } from './helpers/git'

const NOW = Date.UTC(2026, 11, 16, 12, 0)
const HOUR = 60 * 60 * 1000

describe('staleFolders', () => {
  it('picks the hecaton- folders that last changed more than a day ago', () => {
    expect(
      staleFolders(
        [
          { name: 'hecaton-e2e-Gn7efH', folder: true, modifiedMs: NOW - 25 * HOUR },
          { name: 'hecaton-run-AHlyUV', folder: true, modifiedMs: NOW - 30 * 24 * HOUR },
          { name: 'hecaton-h-0Ls11d', folder: true, modifiedMs: NOW - 23 * HOUR },
          { name: 'hecaton-fake-JfWxi0', folder: true, modifiedMs: NOW - STALE_AFTER_MS },
          { name: 'hecaton-fake-uL6n9s', folder: true, modifiedMs: NOW }
        ],
        NOW
      )
    ).toEqual(['hecaton-e2e-Gn7efH', 'hecaton-run-AHlyUV'])
  })

  it('leaves files and folders of other names alone, however old', () => {
    expect(
      staleFolders(
        [
          { name: 'hecaton-notes.txt', folder: false, modifiedMs: NOW - 48 * HOUR },
          { name: 'com.apple.thing', folder: true, modifiedMs: NOW - 48 * HOUR },
          { name: 'my-hecaton-copy', folder: true, modifiedMs: NOW - 48 * HOUR }
        ],
        NOW
      )
    ).toEqual([])
  })
})

describe('a run', () => {
  let base: { path: string; cleanup(): void }
  let before: string | undefined

  beforeEach(() => {
    base = tempFolder('hecaton-global-setup-')
    before = process.env['TMPDIR']
  })

  afterEach(() => {
    if (before === undefined) delete process.env['TMPDIR']
    else process.env['TMPDIR'] = before
    base.cleanup()
  })

  /** A folder in the base folder that last changed `hours` ago. */
  function folderAged(name: string, hours: number): void {
    const path = join(base.path, name)
    mkdirSync(path)
    writeFileSync(join(path, 'file'), 'x')
    const at = (Date.now() - hours * HOUR) / 1000
    utimesSync(path, at, at)
  }

  it('starts by removing hecaton- folders more than a day old, and leaves newer ones', () => {
    folderAged('hecaton-e2e-old123', 25)
    folderAged('hecaton-run-old456', 72)
    folderAged('hecaton-e2e-new789', 2)
    folderAged('other-old000', 72)
    process.env['TMPDIR'] = base.path

    const teardown = globalSetup()
    try {
      expect(readdirSync(base.path).sort()).toEqual([
        'hecaton-e2e-new789',
        expect.stringMatching(/^hecaton-run-/),
        'other-old000'
      ])
    } finally {
      teardown()
    }
  })

  it('removes the stale folders of the temp folder it is given', () => {
    folderAged('hecaton-pairs-h-abc123', 48)
    folderAged('hecaton-pairs-h-def456', 1)
    removeStaleFolders(base.path, Date.now())
    expect(readdirSync(base.path)).toEqual(['hecaton-pairs-h-def456'])
  })

  it('gives the run a temp folder of its own, and removes it at the end', () => {
    process.env['TMPDIR'] = base.path

    const teardown = globalSetup()
    const run = tmpdir()
    expect(run).toMatch(/hecaton-run-\w{6}$/)
    expect(existsSync(run)).toBe(true)
    // What the run makes goes in there, and is removed where it ends.
    const made = tempFolder('hecaton-made-')
    expect(made.path.startsWith(base.path)).toBe(true)
    made.cleanup()

    expect(() => teardown()).not.toThrow()
    expect(existsSync(run)).toBe(false)
    expect(tmpdir()).toBe(base.path)
  })

  it('fails at the end when a test left a folder behind, and still removes the run folder', () => {
    process.env['TMPDIR'] = base.path

    const teardown = globalSetup()
    const run = tmpdir()
    mkdtempSync(join(tmpdir(), 'hecaton-h-'))
    mkdtempSync(join(tmpdir(), 'hecaton-h-'))
    mkdtempSync(join(tmpdir(), 'hecaton-e2e-'))

    expect(() => teardown()).toThrow(
      'The tests left temporary folders behind: hecaton-e2e-* (1), hecaton-h-* (2).'
    )
    expect(existsSync(run)).toBe(false)
    expect(tmpdir()).toBe(base.path)
  })

  it('drops the variables that tell git where the repository is, for good (#508)', () => {
    for (const name of GIT_REPO_VARIABLES) process.env[name] = join(base.path, 'outer', '.git')
    process.env['TMPDIR'] = base.path

    const teardown = globalSetup()
    expect(GIT_REPO_VARIABLES.filter((name) => name in process.env)).toEqual([])
    teardown()
    expect(GIT_REPO_VARIABLES.filter((name) => name in process.env)).toEqual([])
  })
})

describe('leftBehind', () => {
  it('counts the folders by the prefix their test gave them', () => {
    expect(
      leftBehind(['hecaton-pairs-h-xY12ab', 'hecaton-h-0Ls11d', 'hecaton-pairs-h-Ab34cd'])
    ).toBe('hecaton-h-* (1), hecaton-pairs-h-* (2)')
  })
})
