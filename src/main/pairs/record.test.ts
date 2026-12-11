import { mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { tempFolder } from '../../../test/helpers/git'
import { PairStore } from './record'

let dir: { path: string; cleanup(): void }
beforeEach(() => {
  dir = tempFolder('hecaton-records-')
  mkdirSync(join(dir.path, 'pairs'))
})
afterEach(() => dir.cleanup())

describe('PairStore', () => {
  it('sets an unreadable file aside and says so, rather than replacing it', async () => {
    const path = join(dir.path, 'pairs', 'app.json')
    writeFileSync(path, JSON.stringify({ version: 1, next: 'x', pairs: 'nope' }))
    const reports: string[] = []
    const store = new PairStore(path, (message) => reports.push(message))
    await store.load()
    expect(store.all()).toEqual([])
    expect(reports).toEqual([
      expect.stringMatching(/^app\.json could not be read\. It was moved to /)
    ])
    const [aside] = readdirSync(join(dir.path, 'pairs')).filter((name) => name.includes('.broken-'))
    expect(readFileSync(join(dir.path, 'pairs', aside ?? ''), 'utf8')).toContain('"nope"')
  })

  it('starts empty, with nothing to report, when there is no file yet', async () => {
    const reports: string[] = []
    const store = new PairStore(join(dir.path, 'pairs', 'new.json'), (message) =>
      reports.push(message)
    )
    await store.load()
    expect(store.all()).toEqual([])
    expect(reports).toEqual([])
  })
})
