import { describe, expect, it } from 'vitest'
import { appPaths, safeId } from './paths'

describe('appPaths', () => {
  const paths = appPaths('/data')

  it('lays out the data folder as in design section 6', () => {
    expect(paths.projectsFile).toBe('/data/projects.json')
    expect(paths.logsDir).toBe('/data/logs')
    expect(paths.pairsFile('memini')).toBe('/data/pairs/memini.json')
    expect(paths.eventsDir('memini')).toBe('/data/events/memini')
    expect(paths.eventLog('memini', 'pair-3')).toBe('/data/events/memini/pair-3.jsonl')
  })

  it('refuses ids that would leave the folder', () => {
    expect(() => paths.pairsFile('../outside')).toThrow('Invalid project id')
    expect(() => paths.eventLog('memini', '../../x')).toThrow('Invalid pair id')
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
