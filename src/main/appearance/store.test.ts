import { mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { tempFolder } from '../../../test/helpers/git'
import { expectMode } from '../../../test/helpers/modes'
import { DEFAULT_APPEARANCE, type Appearance } from '../../shared/appearance'
import { AppearanceStore, savedFile } from './store'

let dir: { path: string; cleanup(): void }
beforeEach(() => {
  dir = tempFolder('hecaton-appearance-')
})
afterEach(() => dir.cleanup())

function tempFile(): string {
  return join(dir.path, 'appearance.json')
}

function stored(file: string): unknown {
  return JSON.parse(readFileSync(file, 'utf8'))
}

function storedOrNothing(file: string): unknown {
  try {
    return stored(file)
  } catch {
    return 'no file'
  }
}

describe('AppearanceStore (#157)', () => {
  it('follows the Mac when there is no file, and writes nothing until a choice', async () => {
    const file = tempFile()
    const store = new AppearanceStore({ file })
    expect(DEFAULT_APPEARANCE).toBe('system')
    expect(await store.load()).toBe('system')
    expect(store.appearance()).toBe('system')
    expect(readdirSync(join(file, '..'))).toEqual([])
  })

  it.each(['light', 'dark', 'system'] as const)('keeps %s across a restart', async (choice) => {
    const file = tempFile()
    expect(await new AppearanceStore({ file }).set(choice)).toBe(choice)
    expect(stored(file)).toEqual({ version: 1, appearance: choice })
    expectMode(file, 0o600)
    expect(await new AppearanceStore({ file }).load()).toBe(choice)
  })

  it('keeps the last choice when several writes overlap', async () => {
    const file = tempFile()
    const store = new AppearanceStore({ file })
    await Promise.all([store.set('light'), store.set('dark'), store.set('light')])
    expect(store.appearance()).toBe('light')
    expect(stored(file)).toEqual(savedFile('light'))
  })

  // #163: the menu and the switch are one choice, so every choice is said at
  // once, wherever it came from, and before it is saved.
  it('says every choice, in order, before it is saved', async () => {
    const file = tempFile()
    const said: { appearance: Appearance; saved: unknown }[] = []
    const store = new AppearanceStore({
      file,
      onChange: (appearance) => said.push({ appearance, saved: storedOrNothing(file) })
    })
    await store.load()
    expect(said).toEqual([])
    await store.set('dark')
    await store.set('light')
    expect(said).toEqual([
      { appearance: 'dark', saved: 'no file' },
      { appearance: 'light', saved: savedFile('dark') }
    ])
  })

  it('says the choice even when it cannot be saved', async () => {
    // A folder where the file should be: every save fails.
    const file = tempFile()
    mkdirSync(file)
    const said: Appearance[] = []
    const store = new AppearanceStore({ file, onChange: (appearance) => said.push(appearance) })
    await expect(store.set('dark')).rejects.toThrow()
    expect(said).toEqual(['dark'])
    expect(store.appearance()).toBe('dark')
  })

  it.each([
    ['not JSON', '{ not json'],
    ['an appearance it does not know', JSON.stringify({ version: 1, appearance: 'sepia' })],
    ['another version', JSON.stringify({ version: 2, appearance: 'light' })]
  ])('sets a file with %s aside, says so, and follows the Mac', async (_what, text) => {
    const file = tempFile()
    writeFileSync(file, text)
    const reports: string[] = []
    const store = new AppearanceStore({ file, report: (message) => reports.push(message) })
    expect(await store.load()).toBe('system')
    expect(reports).toHaveLength(1)
    expect(
      readdirSync(join(file, '..')).some((name) => name.startsWith('appearance.json.broken-'))
    ).toBe(true)
  })
})
