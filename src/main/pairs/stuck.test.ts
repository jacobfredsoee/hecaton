import { describe, expect, it } from 'vitest'
import type { Gate } from '../../shared/pairs'
import { decideStuck, STUCK_AFTER_MS, STUCK_IN_PROGRESS_MS, type StuckInput } from './stuck'

const NOW = Date.UTC(2026, 11, 12, 10, 52)
const MINUTE = 60_000

function gate(name: Gate['name'], open: boolean, change: Partial<Gate> = {}): Gate {
  const label = { approved: 'Approved', checks: 'Checks', blockers: 'Blockers' }[name as 'approved']
  return { name, label: label ?? 'Main healthy', open, reason: `${name} reason`, ...change }
}

function input(change: Partial<StuckInput> = {}): StuckInput {
  return {
    allIdle: true,
    needsYou: false,
    pullRequestOpen: true,
    gates: [
      { gate: gate('approved', true), closedSince: null },
      { gate: gate('checks', false, { reason: 'Failed: e2e.' }), closedSince: NOW - 20 * MINUTE },
      { gate: gate('blockers', true), closedSince: null },
      { gate: gate('main-healthy', true), closedSince: null }
    ],
    lastActivityAt: NOW - 10 * MINUTE,
    now: NOW,
    ...change
  }
}

describe('decideStuck', () => {
  it('is never stuck on a gate the project has off (#197)', () => {
    // Checks off: its failed checks are not in the list, and Conflicts is open.
    const conflicts = (open: boolean): Gate => ({
      name: 'conflicts',
      label: 'Conflicts',
      open,
      reason: open ? 'No conflicts with main.' : 'The pull request has conflicts.'
    })
    const withoutChecks = (open: boolean) => [
      { gate: gate('approved', true), closedSince: null },
      { gate: conflicts(open), closedSince: open ? null : NOW - 20 * MINUTE },
      { gate: gate('blockers', true), closedSince: null }
    ]
    expect(decideStuck(input({ gates: withoutChecks(true) }))).toBeNull()
    expect(decideStuck(input({ gates: withoutChecks(false) }))).toEqual({
      gate: 'conflicts',
      label: 'Conflicts',
      reason: 'The pull request has conflicts.',
      since: NOW - 10 * MINUTE
    })
  })

  it('is stuck when every agent is idle, the pull request is open, and a gate is closed with nobody acting', () => {
    expect(decideStuck(input())).toEqual({
      gate: 'checks',
      label: 'Checks',
      reason: 'Failed: e2e.',
      since: NOW - 10 * MINUTE
    })
  })

  it('is not stuck while an agent works, something needs you already, or the pull request is not open', () => {
    expect(decideStuck(input({ allIdle: false }))).toBeNull()
    expect(decideStuck(input({ needsYou: true }))).toBeNull()
    expect(decideStuck(input({ pullRequestOpen: false }))).toBeNull()
  })

  it('waits a few minutes from the last thing anyone did, or from when the gate closed', () => {
    const justActed = NOW - STUCK_AFTER_MS + 1
    expect(decideStuck(input({ lastActivityAt: justActed }))).toBeNull()
    expect(decideStuck(input({ lastActivityAt: NOW - STUCK_AFTER_MS }))).not.toBeNull()
    const gates = input().gates.map((entry) =>
      entry.gate.name === 'checks' ? { ...entry, closedSince: justActed } : entry
    )
    expect(decideStuck(input({ gates, lastActivityAt: 0 }))).toBeNull()
    // A test can shorten the wait.
    expect(decideStuck(input({ gates, lastActivityAt: 0, stuckAfterMs: 1000 }))).not.toBeNull()
  })

  it('is not stuck with every gate open', () => {
    const gates = input().gates.map((entry) => ({
      gate: { ...entry.gate, open: true },
      closedSince: null
    }))
    expect(decideStuck(input({ gates }))).toBeNull()
  })

  it('names the first closed gate, with the run to open for the default branch', () => {
    const link = 'https://github.com/o/app/actions/runs/42'
    const gates = input().gates.map((entry) =>
      entry.gate.name === 'checks'
        ? { gate: { ...entry.gate, open: true }, closedSince: null }
        : entry.gate.name === 'main-healthy'
          ? {
              gate: gate('main-healthy', false, { reason: 'The latest run on main failed.', link }),
              closedSince: NOW - 30 * MINUTE
            }
          : entry
    )
    expect(decideStuck(input({ gates }))).toEqual({
      gate: 'main-healthy',
      label: 'Main healthy',
      reason: 'The latest run on main failed.',
      since: NOW - 10 * MINUTE,
      link
    })
  })

  it('gives a gate that something still settles much longer, however short the wait is set', () => {
    const running = (since: number) =>
      input().gates.map((entry) =>
        entry.gate.name === 'checks'
          ? { gate: { ...entry.gate, inProgress: true as const }, closedSince: since }
          : entry
      )
    const old = { lastActivityAt: 0, stuckAfterMs: 1000 }
    expect(decideStuck(input({ gates: running(NOW - 20 * MINUTE), ...old }))).toBeNull()
    expect(
      decideStuck(input({ gates: running(NOW - STUCK_IN_PROGRESS_MS), ...old }))
    ).toMatchObject({ gate: 'checks' })
  })
})

// #217: the after step's hold counts like a closed gate, after the gates.
describe('decideStuck: the after step', () => {
  const hold = { role: 'librarian', reason: 'Waiting for the librarian.' }
  const allOpen = input().gates.map(({ gate: open }) => ({
    gate: { ...open, open: true },
    closedSince: null
  }))

  it('is stuck on the hold when every gate is open and nobody acts on it', () => {
    expect(
      decideStuck(input({ gates: allOpen, hold: { hold, since: NOW - 20 * MINUTE } }))
    ).toEqual({
      gate: 'after-step',
      label: 'After step',
      reason: 'Waiting for the librarian.',
      since: NOW - 10 * MINUTE
    })
  })

  it('names a closed gate before the hold', () => {
    expect(decideStuck(input({ hold: { hold, since: NOW - 20 * MINUTE } }))?.gate).toBe('checks')
  })

  it('waits the usual five minutes for the hold, from when it was first seen', () => {
    const since = NOW - STUCK_AFTER_MS + MINUTE
    expect(
      decideStuck(input({ gates: allOpen, hold: { hold, since }, lastActivityAt: 0 }))
    ).toBeNull()
  })

  it('is not stuck with nothing closed and no hold', () => {
    expect(decideStuck(input({ gates: allOpen, hold: null }))).toBeNull()
  })
})
