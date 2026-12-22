// The usage bars from the newest rate limit snapshot (docs/wiki/usage-bar.md).
// Pure: the snapshot and the time in, what the bars show out.

import type { UsageView, UsageWindowView } from '../../shared/usage'

/** One window as the status line command keeps it: resetsAt is Unix time in seconds. */
export interface RateWindow {
  usedPercentage: number
  resetsAt: number
}

export interface UsageSnapshot {
  /** When the status line command saw it, in milliseconds. */
  capturedAt: number
  fiveHour: RateWindow | null
  sevenDay: RateWindow | null
}

/** Figures older than this are shown with their time. */
export const STALE_AFTER_MS = 5 * 60_000
const FIVE_HOURS_MS = 5 * 60 * 60_000
const SEVEN_DAYS_MS = 7 * 24 * 60 * 60_000
const WEEKDAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday']

function clock(ms: number): string {
  const date = new Date(ms)
  return `${String(date.getHours()).padStart(2, '0')}:${String(date.getMinutes()).padStart(2, '0')}`
}

function windowView(
  label: string,
  short: string,
  window: RateWindow | null,
  lengthMs: number,
  resets: (resetsAtMs: number) => string,
  now: number
): UsageWindowView {
  if (!window) return { label, short, state: 'missing', percent: null, resets: null, elapsed: null }
  const resetsAtMs = window.resetsAt * 1000
  // A window whose reset time has passed shows as reset, not its old figure.
  if (now >= resetsAtMs)
    return { label, short, state: 'reset', percent: null, resets: null, elapsed: null }
  const start = resetsAtMs - lengthMs
  return {
    label,
    short,
    state: 'ok',
    percent: Math.round(Math.min(100, Math.max(0, window.usedPercentage))),
    resets: resets(resetsAtMs),
    elapsed: Math.min(1, Math.max(0, (now - start) / lengthMs))
  }
}

export function usageView(snapshot: UsageSnapshot | null, now: number): UsageView {
  if (!snapshot) return { state: 'none', asOf: null, windows: [] }
  return {
    state: 'ok',
    asOf: now - snapshot.capturedAt > STALE_AFTER_MS ? `as of ${clock(snapshot.capturedAt)}` : null,
    windows: [
      windowView(
        'Current session',
        'Session',
        snapshot.fiveHour,
        FIVE_HOURS_MS,
        (at) => `resets at ${clock(at)}`,
        now
      ),
      windowView(
        'This week',
        'Week',
        snapshot.sevenDay,
        SEVEN_DAYS_MS,
        (at) => `resets ${WEEKDAYS[new Date(at).getDay()]} ${clock(at)}`,
        now
      )
    ]
  }
}

/** The newest snapshot with any figures: the limits belong to the account, not to a session. */
export function newestSnapshot(snapshots: UsageSnapshot[]): UsageSnapshot | null {
  return (
    snapshots
      .filter((snapshot) => snapshot.fiveHour !== null || snapshot.sevenDay !== null)
      .sort((a, b) => b.capturedAt - a.capturedAt)[0] ?? null
  )
}

/**
 * While a window of the subscription is used up, when it resets, in
 * milliseconds: the later reset of the windows at 100% or more whose reset
 * is still ahead (#518). Null when none is, with no figures, or with that
 * window missing from the snapshot. A team's line that tells an agent to
 * continue waits for it.
 */
export function usedUpUntil(snapshot: UsageSnapshot | null, now: number): number | null {
  const resets = [snapshot?.fiveHour, snapshot?.sevenDay]
    .filter((window): window is RateWindow => !!window && window.usedPercentage >= 100)
    .map((window) => window.resetsAt * 1000)
    .filter((resetsAt) => resetsAt > now)
  return resets.length > 0 ? Math.max(...resets) : null
}
