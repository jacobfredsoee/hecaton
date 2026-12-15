// hecaton-statusline: Claude Code runs it as each session's status line
// command and pipes the session's state to it as JSON (see
// docs/wiki/claude-code-status-line.md). It keeps only the subscription's rate
// limits and the model and effort the session runs (#39, #103) for the app:
// they are written, with the time they were seen, to
// <dir>/<session id>.json, atomically and readable by you only. Nothing else
// from the JSON is kept. It prints one short line and always exits 0, so a
// status line never disturbs a session.

import { existsSync, readFileSync, renameSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

interface Window {
  used_percentage?: unknown
  resets_at?: unknown
}

function windowOf(value: unknown): { usedPercentage: number; resetsAt: number } | undefined {
  const window = value as Window | undefined
  if (typeof window?.used_percentage !== 'number' || typeof window.resets_at !== 'number') {
    return undefined
  }
  return { usedPercentage: window.used_percentage, resetsAt: window.resets_at }
}

function main(argv: string[]): string {
  const at = argv.indexOf('--dir')
  const dir = at === -1 ? undefined : argv[at + 1]
  let input: {
    session_id?: unknown
    rate_limits?: { five_hour?: unknown; seven_day?: unknown }
    model?: { id?: unknown; display_name?: unknown }
    effort?: { level?: unknown }
  }
  try {
    input = JSON.parse(readFileSync(0, 'utf8'))
  } catch {
    return 'Hecaton'
  }
  const fiveHour = windowOf(input.rate_limits?.five_hour)
  const sevenDay = windowOf(input.rate_limits?.seven_day)
  const sessionId = typeof input.session_id === 'string' ? input.session_id : ''
  // The model the session is really running, as Claude Code names it.
  const model =
    typeof input.model?.id === 'string' && typeof input.model.display_name === 'string'
      ? { id: input.model.id.slice(0, 100), displayName: input.model.display_name.slice(0, 100) }
      : null
  // The effort it runs at, as Claude Code names the level, such as `high` (#103).
  const level = input.effort?.level
  const effort = typeof level === 'string' && /^[a-z]{1,20}$/.test(level) ? level : null
  if (
    dir &&
    existsSync(dir) &&
    /^[A-Za-z0-9-]{1,100}$/.test(sessionId) &&
    (input.rate_limits || model || effort)
  ) {
    const file = join(dir, `${sessionId}.json`)
    const temporary = `${file}.${process.pid}.tmp`
    const snapshot = {
      capturedAt: Date.now(),
      fiveHour: fiveHour ?? null,
      sevenDay: sevenDay ?? null,
      model,
      effort
    }
    try {
      writeFileSync(temporary, `${JSON.stringify(snapshot)}\n`, { mode: 0o600 })
      renameSync(temporary, file)
    } catch {
      // The status line is shown either way.
    }
  }
  const parts = [
    fiveHour ? `session ${Math.round(fiveHour.usedPercentage)}%` : null,
    sevenDay ? `week ${Math.round(sevenDay.usedPercentage)}%` : null
  ].filter(Boolean)
  return parts.length > 0 ? `Hecaton · ${parts.join(' · ')}` : 'Hecaton'
}

let line = 'Hecaton'
try {
  line = main(process.argv.slice(2))
} catch {
  // Never fail a session's status line.
}
process.stdout.write(`${line}\n`)
process.exitCode = 0
