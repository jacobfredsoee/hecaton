import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { appPaths, safeId, sourceRunDataFolder } from './paths'

describe('appPaths', () => {
  const paths = appPaths('/data')

  it('lays out the data folder as in docs/wiki/data-on-disk.md', () => {
    expect(paths.projectsFile).toBe(join('/data/projects.json'))
    expect(paths.layoutFile).toBe(join('/data/layout.json'))
    expect(paths.keepAwakeFile).toBe(join('/data/keep-awake.json'))
    expect(paths.appearanceFile).toBe(join('/data/appearance.json'))
    expect(paths.rolesDir).toBe(join('/data/roles'))
    expect(paths.pairsFile('memini')).toBe(join('/data/pairs/memini.json'))
    expect(paths.eventLog('memini', 'pair-3')).toBe(join('/data/events/memini/pair-3.jsonl'))
    expect(paths.teamDir('memini', 'pair-3')).toBe(join('/data/teams/memini/pair-3'))
    expect(paths.messagesDir('memini', 'pair-3')).toBe(join('/data/teams/memini/pair-3/messages'))
    expect(paths.teamStatusFile('memini', 'pair-3')).toBe(
      join('/data/teams/memini/pair-3/status.json')
    )
    expect(paths.agentBriefFile('memini', 'hecaton-memini-chat-2')).toBe(
      join('/data/briefs/memini/hecaton-memini-chat-2.md')
    )
    expect(paths.chatNamesDir).toBe(join('/data/chat-names'))
    expect(paths.chatNameFile('0123456789abcdef0123456789abcdef')).toBe(
      join('/data/chat-names/0123456789abcdef0123456789abcdef.json')
    )
  })

  it('refuses ids that would leave the folder', () => {
    expect(() => paths.pairsFile('../outside')).toThrow('Invalid project id')
    expect(() => paths.eventLog('memini', '../../x')).toThrow('Invalid pair id')
    expect(() => paths.teamDir('../x', 'pair-3')).toThrow('Invalid project id')
    expect(() => paths.teamDir('memini', '..')).toThrow('Invalid pair id')
    expect(() => paths.messagesDir('memini', '../x')).toThrow('Invalid pair id')
    expect(() => paths.teamStatusFile('memini', '../x')).toThrow('Invalid pair id')
    expect(() => paths.chatNameFile('../x')).toThrow('Invalid chat key')
  })
})

describe('safeId', () => {
  it.each(['memini', 'finansberegner', 'hecaton-3', 'a_b', 'A1'])('accepts %j', (id) => {
    expect(safeId(id)).toBe(id)
  })

  it.each(['', '.', '..', '.hidden', 'a/b', 'a\\b', '-flag', 'a b', 'x'.repeat(101), 'a.b'])(
    'refuses %j',
    (id) => {
      expect(() => safeId(id)).toThrow()
    }
  )
})

describe('sourceRunDataFolder', () => {
  const appData = '/Users/me/Library/Application Support'

  it('gives a run from the source folder its own data folder', () => {
    expect(sourceRunDataFolder({ packaged: false, explicitFolder: false, appData })).toBe(
      join(appData, 'Hecaton Dev')
    )
  })

  it('leaves the packaged app, and a folder given with --user-data-dir, as they are', () => {
    expect(sourceRunDataFolder({ packaged: true, explicitFolder: false, appData })).toBeNull()
    expect(sourceRunDataFolder({ packaged: false, explicitFolder: true, appData })).toBeNull()
    expect(sourceRunDataFolder({ packaged: true, explicitFolder: true, appData })).toBeNull()
  })
})
