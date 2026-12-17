// The subscription's usage limits, as the top bar shows them (docs/wiki/usage-bar.md).

export interface UsageWindowView {
  /** `Current session` or `This week`. */
  label: string
  /** The label the bar draws on the meter: `Session` or `Week`. */
  short: string
  /** ok: the figures below. reset: its reset time has passed. missing: not in the data. */
  state: 'ok' | 'reset' | 'missing'
  /** Percent used, 0 to 100, when ok. */
  percent: number | null
  /** For example `resets at 19:00` or `resets Monday 12:00`. */
  resets: string | null
  /** How far through the window the clock is, 0 to 1, when ok. */
  elapsed: number | null
}

export interface UsageView {
  /** none: no session has answered since the app started. */
  state: 'none' | 'ok'
  /** `as of 14:32` when the newest figures are a few minutes old, else null. */
  asOf: string | null
  windows: UsageWindowView[]
}
