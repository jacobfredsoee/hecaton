import { beforeAll, describe, expect, it } from 'vitest'
import { newestSnapshot, usageView, usedUpUntil, type UsageSnapshot } from './view'

// Times read in Copenhagen, whatever the machine's own zone.
beforeAll(() => {
  process.env.TZ = 'Europe/Copenhagen'
})

const local = (iso: string) => new Date(iso).getTime()
// Saturday 12 December 2026, 16:30 in Copenhagen.
const NOW = local('2026-12-12T15:30:00Z')
const seconds = (ms: number) => ms / 1000

function snapshot(change: Partial<UsageSnapshot> = {}): UsageSnapshot {
  return {
    capturedAt: NOW - 60_000,
    // Resets at 19:00 local, so it started at 14:00: 2.5 of 5 hours have gone.
    fiveHour: { usedPercentage: 70, resetsAt: seconds(local('2026-12-12T18:00:00Z')) },
    // Resets Monday 12:00 local, so it started the Monday before.
    sevenDay: { usedPercentage: 29.4, resetsAt: seconds(local('2026-12-14T11:00:00Z')) },
    ...change
  }
}

describe('usageView', () => {
  it('shows both windows, with their reset times and how far through them the clock is', () => {
    expect(usageView(snapshot(), NOW)).toEqual({
      state: 'ok',
      asOf: null,
      windows: [
        {
          label: 'Current session',
          short: 'Session',
          state: 'ok',
          percent: 70,
          resets: 'resets at 19:00',
          elapsed: 0.5
        },
        {
          label: 'This week',
          short: 'Week',
          state: 'ok',
          percent: 29,
          resets: 'resets Monday 12:00',
          elapsed: (5 * 24 + 4.5) / (7 * 24)
        }
      ]
    })
  })

  it('says so when no session has answered yet', () => {
    expect(usageView(null, NOW)).toEqual({ state: 'none', asOf: null, windows: [] })
  })

  it('shows the time of figures that are more than a few minutes old', () => {
    expect(usageView(snapshot({ capturedAt: NOW - 4 * 60_000 }), NOW).asOf).toBeNull()
    expect(usageView(snapshot({ capturedAt: local('2026-12-12T13:32:00Z') }), NOW).asOf).toBe(
      'as of 14:32'
    )
  })

  it('shows a window whose reset time has passed as reset, not its old figure', () => {
    const passed = snapshot({ fiveHour: { usedPercentage: 95, resetsAt: seconds(NOW - 1000) } })
    expect(usageView(passed, NOW).windows[0]).toEqual({
      label: 'Current session',
      short: 'Session',
      state: 'reset',
      percent: null,
      resets: null,
      elapsed: null
    })
  })

  it('shows a window missing from the data as missing', () => {
    expect(usageView(snapshot({ sevenDay: null }), NOW).windows[1]).toEqual({
      label: 'This week',
      short: 'Week',
      state: 'missing',
      percent: null,
      resets: null,
      elapsed: null
    })
  })

  it('puts the tick at the start and end of the window, and keeps percents within 0 to 100', () => {
    const justStarted = snapshot({
      fiveHour: { usedPercentage: 104, resetsAt: seconds(NOW + 5 * 60 * 60_000) }
    })
    expect(usageView(justStarted, NOW).windows[0]).toMatchObject({ percent: 100, elapsed: 0 })
    const nearlyOver = snapshot({ fiveHour: { usedPercentage: -2, resetsAt: seconds(NOW + 1) } })
    expect(usageView(nearlyOver, NOW).windows[0]?.percent).toBe(0)
    expect(usageView(nearlyOver, NOW).windows[0]?.elapsed).toBeCloseTo(1, 4)
  })
})

describe('newestSnapshot', () => {
  it('takes the newest snapshot that has figures, from any session', () => {
    const older = snapshot({ capturedAt: NOW - 10_000 })
    const newer = snapshot({ capturedAt: NOW - 5_000 })
    const empty = snapshot({ capturedAt: NOW, fiveHour: null, sevenDay: null })
    expect(newestSnapshot([older, empty, newer])).toBe(newer)
    expect(newestSnapshot([empty])).toBeNull()
    expect(newestSnapshot([])).toBeNull()
  })
})

describe('usedUpUntil (#518)', () => {
  const FIVE_RESETS = local('2026-12-12T18:00:00Z')
  const WEEK_RESETS = local('2026-12-14T11:00:00Z')

  it('is null while no window is used up, and with no figures', () => {
    expect(usedUpUntil(snapshot(), NOW)).toBeNull()
    expect(usedUpUntil(null, NOW)).toBeNull()
    expect(usedUpUntil(snapshot({ fiveHour: null, sevenDay: null }), NOW)).toBeNull()
  })

  it('is the reset of a window at 100% or more, with its reset still ahead', () => {
    const session = snapshot({ fiveHour: { usedPercentage: 100, resetsAt: seconds(FIVE_RESETS) } })
    expect(usedUpUntil(session, NOW)).toBe(FIVE_RESETS)
    const week = snapshot({ sevenDay: { usedPercentage: 103, resetsAt: seconds(WEEK_RESETS) } })
    expect(usedUpUntil(week, NOW)).toBe(WEEK_RESETS)
    // Past its reset, it is used up no more.
    expect(usedUpUntil(session, FIVE_RESETS)).toBeNull()
  })

  it('is the later reset when both windows are used up', () => {
    const both = snapshot({
      fiveHour: { usedPercentage: 100, resetsAt: seconds(FIVE_RESETS) },
      sevenDay: { usedPercentage: 100, resetsAt: seconds(WEEK_RESETS) }
    })
    expect(usedUpUntil(both, NOW)).toBe(WEEK_RESETS)
  })
})
