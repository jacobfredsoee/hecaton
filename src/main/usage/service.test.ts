import { mkdirSync, utimesSync, writeFileSync, existsSync } from 'node:fs'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { tempFolder } from '../../../test/helpers/git'
import { UsageService } from './service'

let dir: { path: string; cleanup(): void }
let usage: string
beforeEach(() => {
  dir = tempFolder('hecaton-usage-')
  usage = join(dir.path, 'usage')
  mkdirSync(usage)
})
afterEach(() => dir.cleanup())

const NOW = Date.UTC(2026, 11, 12, 15, 30)
const later = (hours: number) => (NOW + hours * 60 * 60_000) / 1000

function snapshot(name: string, capturedAt: number, five: number): void {
  writeFileSync(
    join(usage, name),
    JSON.stringify({
      capturedAt,
      fiveHour: { usedPercentage: five, resetsAt: later(2) },
      sevenDay: { usedPercentage: 29, resetsAt: later(50) }
    })
  )
}

describe('UsageService', () => {
  it('shows the newest snapshot from any session, and only says so when it changes', async () => {
    const onChange = vi.fn()
    const service = new UsageService({ dir: usage, onChange, now: () => NOW, pollMs: 60_000 })
    snapshot('a.json', NOW - 30_000, 70)
    snapshot('b.json', NOW - 10_000, 72)
    writeFileSync(join(usage, 'broken.json'), '{ not json')
    await service.refresh()
    expect(service.view().windows[0]).toMatchObject({ state: 'ok', percent: 72 })
    expect(onChange).toHaveBeenCalledTimes(1)
    await service.refresh()
    expect(onChange).toHaveBeenCalledTimes(1)
  })

  it('shows no data when no session has written figures yet', async () => {
    const service = new UsageService({ dir: usage, onChange: () => {}, now: () => NOW })
    await service.refresh()
    expect(service.view()).toEqual({ state: 'none', asOf: null, windows: [] })
  })

  it('deletes snapshots more than eight days old', async () => {
    snapshot('old.json', NOW - 9 * 24 * 60 * 60_000, 10)
    const old = (NOW - 9 * 24 * 60 * 60_000) / 1000
    utimesSync(join(usage, 'old.json'), old, old)
    const service = new UsageService({ dir: usage, onChange: () => {}, now: () => NOW })
    await service.refresh()
    expect(existsSync(join(usage, 'old.json'))).toBe(false)
    expect(service.view().state).toBe('none')
  })
})
