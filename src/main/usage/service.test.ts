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

  it('says until when the usage is used up, from the newest snapshot (#518)', async () => {
    const service = new UsageService({ dir: usage, onChange: () => {}, now: () => NOW })
    await service.refresh()
    expect(service.usedUpUntil()).toBeNull()
    snapshot('a.json', NOW - 10_000, 100)
    await service.refresh()
    expect(service.usedUpUntil()).toBe(later(2) * 1000)
    snapshot('b.json', NOW - 5_000, 40)
    await service.refresh()
    expect(service.usedUpUntil()).toBeNull()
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

  it('keeps the model each session runs, by its session id, and says when one changes (#39)', async () => {
    const onModels = vi.fn()
    const service = new UsageService({
      dir: usage,
      onChange: () => {},
      onModels,
      now: () => NOW,
      pollMs: 60_000
    })
    const model = (name: string, id: string, displayName: string) =>
      writeFileSync(
        join(usage, name),
        JSON.stringify({
          capturedAt: NOW,
          fiveHour: null,
          sevenDay: null,
          model: { id, displayName }
        })
      )
    model('s-1.json', 'claude-opus-5-5', 'Opus 5.5')
    await service.refresh()
    expect(service.runningModel('s-1')).toEqual({ id: 'claude-opus-5-5', displayName: 'Opus 5.5' })
    expect(service.runningModel('s-2')).toBeNull()
    // A snapshot with no rate limits does not blank the usage bars.
    expect(service.view().windows.every((window) => window.state !== 'ok')).toBe(true)
    expect(onModels).toHaveBeenCalledTimes(1)
    await service.refresh()
    expect(onModels).toHaveBeenCalledTimes(1)
    model('s-1.json', 'claude-sonnet-5-5', 'Sonnet 5.5')
    await service.refresh()
    expect(service.runningModel('s-1')?.displayName).toBe('Sonnet 5.5')
    expect(onModels).toHaveBeenCalledTimes(2)
  })

  it('keeps the effort each session runs at, and says when one changes (#103)', async () => {
    const onModels = vi.fn()
    const service = new UsageService({
      dir: usage,
      onChange: () => {},
      onModels,
      now: () => NOW,
      pollMs: 60_000
    })
    const snapshot = (name: string, effort: unknown) =>
      writeFileSync(
        join(usage, name),
        JSON.stringify({ capturedAt: NOW, fiveHour: null, sevenDay: null, model: null, effort })
      )
    snapshot('s-1.json', 'high')
    snapshot('s-2.json', null)
    snapshot('s-3.json', 'Not a level!')
    await service.refresh()
    expect(service.runningEffort('s-1')).toBe('high')
    expect(service.runningEffort('s-2')).toBeNull()
    expect(service.runningEffort('s-3')).toBeNull()
    expect(service.runningModel('s-1')).toBeNull()
    expect(onModels).toHaveBeenCalledTimes(1)
    snapshot('s-1.json', 'low')
    await service.refresh()
    expect(service.runningEffort('s-1')).toBe('low')
    expect(onModels).toHaveBeenCalledTimes(2)
  })
})
