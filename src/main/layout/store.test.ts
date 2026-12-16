import { readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { tempFolder } from '../../../test/helpers/git'
import { DEFAULT_PANE_WIDTHS, MIN_PANE_WIDTHS } from '../../shared/layout'
import { LayoutStore } from './store'

let dir: { path: string; cleanup(): void }
beforeEach(() => {
  dir = tempFolder('hecaton-layout-')
})
afterEach(() => dir.cleanup())

function tempFile(): string {
  return join(dir.path, 'layout.json')
}

function stored(file: string): unknown {
  return JSON.parse(readFileSync(file, 'utf8'))
}

describe('LayoutStore', () => {
  it('starts with the default widths and the project box collapsed when there is no file', async () => {
    const store = new LayoutStore(tempFile())
    expect(await store.load()).toEqual({ paneWidths: DEFAULT_PANE_WIDTHS, projectBoxOpen: false })
  })

  it('keeps widths across a restart', async () => {
    const file = tempFile()
    await new LayoutStore(file).setPaneWidths({ agents: 300, issues: 480 })
    expect((await new LayoutStore(file).load()).paneWidths).toEqual({ agents: 300, issues: 480 })
    expect(statSync(file).mode & 0o777).toBe(0o600)
  })

  it('keeps the last widths when several writes overlap', async () => {
    const file = tempFile()
    const store = new LayoutStore(file)
    await Promise.all([
      store.setPaneWidths({ agents: 200, issues: 300 }),
      store.setPaneWidths({ agents: 250, issues: 350 }),
      store.setPaneWidths({ agents: 260, issues: 360 })
    ])
    expect(JSON.parse(readFileSync(file, 'utf8')).paneWidths).toEqual({ agents: 260, issues: 360 })
  })

  it('keeps stored widths within the limits', async () => {
    const file = tempFile()
    writeFileSync(file, JSON.stringify({ version: 1, paneWidths: { agents: 3, issues: 400.4 } }))
    expect((await new LayoutStore(file).load()).paneWidths).toEqual({
      agents: MIN_PANE_WIDTHS.agents,
      issues: 400
    })
  })

  it('sets an unreadable file aside, says so, and starts with the defaults', async () => {
    const file = tempFile()
    writeFileSync(file, '{ not json')
    const reports: string[] = []
    const store = new LayoutStore(file, (message) => reports.push(message))
    expect(await store.load()).toEqual({ paneWidths: DEFAULT_PANE_WIDTHS, projectBoxOpen: false })
    expect(reports).toHaveLength(1)
    const folder = join(file, '..')
    expect(readdirSync(folder).some((name) => name.startsWith('layout.json.broken-'))).toBe(true)
  })
})

describe('LayoutStore: the project box (#126)', () => {
  it('keeps the box open across a restart, next to the widths', async () => {
    const file = tempFile()
    const store = new LayoutStore(file)
    await store.setPaneWidths({ agents: 300, issues: 480 })
    expect(await store.setProjectBoxOpen(true)).toBe(true)
    expect(stored(file)).toEqual({
      version: 1,
      paneWidths: { agents: 300, issues: 480 },
      projectBoxOpen: true
    })
    expect(await new LayoutStore(file).load()).toEqual({
      paneWidths: { agents: 300, issues: 480 },
      projectBoxOpen: true
    })
  })

  it('keeps the box as it is when the widths change, and closes it again', async () => {
    const file = tempFile()
    const store = new LayoutStore(file)
    await store.setProjectBoxOpen(true)
    await store.setPaneWidths({ agents: 260, issues: 360 })
    expect((await new LayoutStore(file).load()).projectBoxOpen).toBe(true)
    await store.setProjectBoxOpen(false)
    expect(await new LayoutStore(file).load()).toEqual({
      paneWidths: { agents: 260, issues: 360 },
      projectBoxOpen: false
    })
  })

  it('reads a file without the choice, from before #126, as collapsed with its widths', async () => {
    const file = tempFile()
    writeFileSync(file, JSON.stringify({ version: 1, paneWidths: { agents: 300, issues: 480 } }))
    const reports: string[] = []
    expect(await new LayoutStore(file, (message) => reports.push(message)).load()).toEqual({
      paneWidths: { agents: 300, issues: 480 },
      projectBoxOpen: false
    })
    expect(reports).toEqual([])
  })

  it.each([
    ['a string', 'yes'],
    ['a number', 1],
    ['null', null],
    ['an object', { open: true }]
  ])('reads a choice that is %s as collapsed, and keeps the widths', async (_name, value) => {
    const file = tempFile()
    writeFileSync(
      file,
      JSON.stringify({
        version: 1,
        paneWidths: { agents: 300, issues: 480 },
        projectBoxOpen: value
      })
    )
    const reports: string[] = []
    expect(await new LayoutStore(file, (message) => reports.push(message)).load()).toEqual({
      paneWidths: { agents: 300, issues: 480 },
      projectBoxOpen: false
    })
    expect(reports).toEqual([])
    expect(readdirSync(join(file, '..'))).toEqual(['layout.json'])
  })
})
