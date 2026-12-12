import { mkdtempSync, readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { DEFAULT_PANE_WIDTHS, MIN_PANE_WIDTHS } from '../../shared/layout'
import { LayoutStore } from './store'

function tempFile(): string {
  return join(mkdtempSync(join(tmpdir(), 'hecaton-layout-')), 'layout.json')
}

describe('LayoutStore', () => {
  it('starts with the default widths when there is no file', async () => {
    const store = new LayoutStore(tempFile())
    expect(await store.load()).toEqual(DEFAULT_PANE_WIDTHS)
  })

  it('keeps widths across a restart', async () => {
    const file = tempFile()
    await new LayoutStore(file).setPaneWidths({ agents: 300, issues: 480 })
    expect(await new LayoutStore(file).load()).toEqual({ agents: 300, issues: 480 })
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
    expect(await new LayoutStore(file).load()).toEqual({
      agents: MIN_PANE_WIDTHS.agents,
      issues: 400
    })
  })

  it('sets an unreadable file aside, says so, and starts with the defaults', async () => {
    const file = tempFile()
    writeFileSync(file, '{ not json')
    const reports: string[] = []
    const store = new LayoutStore(file, (message) => reports.push(message))
    expect(await store.load()).toEqual(DEFAULT_PANE_WIDTHS)
    expect(reports).toHaveLength(1)
    const folder = join(file, '..')
    expect(readdirSync(folder).some((name) => name.startsWith('layout.json.broken-'))).toBe(true)
  })
})
