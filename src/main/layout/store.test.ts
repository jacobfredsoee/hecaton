import { readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { tempFolder } from '../../../test/helpers/git'
import { expectMode } from '../../../test/helpers/modes'
import {
  DEFAULT_PANE_WIDTHS,
  DEFAULT_STRIP_HEIGHT,
  MAX_STRIP_HEIGHT,
  MIN_PANE_WIDTHS,
  MIN_STRIP_HEIGHT
} from '../../shared/layout'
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
    expect(await store.load()).toEqual({
      paneWidths: DEFAULT_PANE_WIDTHS,
      stripHeight: DEFAULT_STRIP_HEIGHT,
      projectBoxOpen: false
    })
  })

  it('keeps widths across a restart', async () => {
    const file = tempFile()
    await new LayoutStore(file).setPaneWidths({ agents: 300, issues: 480 })
    expect((await new LayoutStore(file).load()).paneWidths).toEqual({ agents: 300, issues: 480 })
    expectMode(file, 0o600)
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
    expect(await store.load()).toEqual({
      paneWidths: DEFAULT_PANE_WIDTHS,
      stripHeight: DEFAULT_STRIP_HEIGHT,
      projectBoxOpen: false
    })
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
      stripHeight: DEFAULT_STRIP_HEIGHT,
      projectBoxOpen: true
    })
    expect(await new LayoutStore(file).load()).toEqual({
      paneWidths: { agents: 300, issues: 480 },
      stripHeight: DEFAULT_STRIP_HEIGHT,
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
      stripHeight: DEFAULT_STRIP_HEIGHT,
      projectBoxOpen: false
    })
  })

  it('reads a file without the choice, from before #126, as collapsed with its widths', async () => {
    const file = tempFile()
    writeFileSync(file, JSON.stringify({ version: 1, paneWidths: { agents: 300, issues: 480 } }))
    const reports: string[] = []
    expect(await new LayoutStore(file, (message) => reports.push(message)).load()).toEqual({
      paneWidths: { agents: 300, issues: 480 },
      stripHeight: DEFAULT_STRIP_HEIGHT,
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
      stripHeight: DEFAULT_STRIP_HEIGHT,
      projectBoxOpen: false
    })
    expect(reports).toEqual([])
    expect(readdirSync(join(file, '..'))).toEqual(['layout.json'])
  })
})

describe("LayoutStore: the strip under a team agent's terminal (#522)", () => {
  it('keeps the chosen height across a restart, next to the widths and the box', async () => {
    const file = tempFile()
    const store = new LayoutStore(file)
    await store.setPaneWidths({ agents: 300, issues: 480 })
    await store.setProjectBoxOpen(true)
    expect(await store.setStripHeight(360)).toBe(360)
    expect(stored(file)).toEqual({
      version: 1,
      paneWidths: { agents: 300, issues: 480 },
      stripHeight: 360,
      projectBoxOpen: true
    })
    expect(await new LayoutStore(file).load()).toEqual({
      paneWidths: { agents: 300, issues: 480 },
      stripHeight: 360,
      projectBoxOpen: true
    })
  })

  it('keeps the height as it is when the widths or the box change', async () => {
    const file = tempFile()
    const store = new LayoutStore(file)
    await store.setStripHeight(120)
    await store.setPaneWidths({ agents: 260, issues: 360 })
    await store.setProjectBoxOpen(true)
    expect((await new LayoutStore(file).load()).stripHeight).toBe(120)
  })

  it('keeps a height within the limits', async () => {
    const store = new LayoutStore(tempFile())
    expect(await store.setStripHeight(3)).toBe(MIN_STRIP_HEIGHT)
    expect(await store.setStripHeight(99_999)).toBe(MAX_STRIP_HEIGHT)
    expect(await store.setStripHeight(200.6)).toBe(201)
  })

  it('reads a file without the height, from before #522, as the default with its widths', async () => {
    const file = tempFile()
    writeFileSync(
      file,
      JSON.stringify({
        version: 1,
        paneWidths: { agents: 300, issues: 480 },
        projectBoxOpen: true
      })
    )
    const reports: string[] = []
    expect(await new LayoutStore(file, (message) => reports.push(message)).load()).toEqual({
      paneWidths: { agents: 300, issues: 480 },
      stripHeight: DEFAULT_STRIP_HEIGHT,
      projectBoxOpen: true
    })
    expect(reports).toEqual([])
  })

  it.each([
    ['a string', '300'],
    ['null', null],
    ['an object', { height: 300 }]
  ])('reads a height that is %s as the default, and keeps the rest', async (_name, value) => {
    const file = tempFile()
    writeFileSync(
      file,
      JSON.stringify({
        version: 1,
        paneWidths: { agents: 300, issues: 480 },
        stripHeight: value,
        projectBoxOpen: true
      })
    )
    const reports: string[] = []
    expect(await new LayoutStore(file, (message) => reports.push(message)).load()).toEqual({
      paneWidths: { agents: 300, issues: 480 },
      stripHeight: DEFAULT_STRIP_HEIGHT,
      projectBoxOpen: true
    })
    expect(reports).toEqual([])
    expect(readdirSync(join(file, '..'))).toEqual(['layout.json'])
  })

  it('keeps a stored height within the limits', async () => {
    const file = tempFile()
    writeFileSync(
      file,
      JSON.stringify({ version: 1, paneWidths: { agents: 300, issues: 480 }, stripHeight: 12 })
    )
    expect((await new LayoutStore(file).load()).stripHeight).toBe(MIN_STRIP_HEIGHT)
  })
})
