import { mkdtempSync, readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { AppearanceStore, DEFAULT_APPEARANCE, savedFile } from './store'

function tempFile(): string {
  return join(mkdtempSync(join(tmpdir(), 'hecaton-appearance-')), 'appearance.json')
}

function stored(file: string): unknown {
  return JSON.parse(readFileSync(file, 'utf8'))
}

describe('AppearanceStore (#157)', () => {
  it('follows the Mac when there is no file, and writes nothing until a choice', async () => {
    const file = tempFile()
    const store = new AppearanceStore(file)
    expect(DEFAULT_APPEARANCE).toBe('system')
    expect(await store.load()).toBe('system')
    expect(store.appearance()).toBe('system')
    expect(readdirSync(join(file, '..'))).toEqual([])
  })

  it.each(['light', 'dark', 'system'] as const)('keeps %s across a restart', async (choice) => {
    const file = tempFile()
    expect(await new AppearanceStore(file).set(choice)).toBe(choice)
    expect(stored(file)).toEqual({ version: 1, appearance: choice })
    expect(statSync(file).mode & 0o777).toBe(0o600)
    expect(await new AppearanceStore(file).load()).toBe(choice)
  })

  it('keeps the last choice when several writes overlap', async () => {
    const file = tempFile()
    const store = new AppearanceStore(file)
    await Promise.all([store.set('light'), store.set('dark'), store.set('light')])
    expect(store.appearance()).toBe('light')
    expect(stored(file)).toEqual(savedFile('light'))
  })

  it.each([
    ['not JSON', '{ not json'],
    ['an appearance it does not know', JSON.stringify({ version: 1, appearance: 'sepia' })],
    ['another version', JSON.stringify({ version: 2, appearance: 'light' })]
  ])('sets a file with %s aside, says so, and follows the Mac', async (_what, text) => {
    const file = tempFile()
    writeFileSync(file, text)
    const reports: string[] = []
    const store = new AppearanceStore(file, (message) => reports.push(message))
    expect(await store.load()).toBe('system')
    expect(reports).toHaveLength(1)
    expect(
      readdirSync(join(file, '..')).some((name) => name.startsWith('appearance.json.broken-'))
    ).toBe(true)
  })
})
