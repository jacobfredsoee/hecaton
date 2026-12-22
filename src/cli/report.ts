// hecaton-report: agents record what they are doing
// (docs/wiki/report-command.md). It appends one JSON line to the team's event
// log and exits. On a mistake it says what to fix, exits non-zero and writes
// nothing. It never creates folders.

import { appendLine, folderExists, parseOrExit } from './command'
import { parseReportArgs, USAGE } from './report-args'

function main(argv: string[]): number {
  const parsed = parseOrExit(argv, { name: 'hecaton-report', usage: USAGE, parse: parseReportArgs })
  if (typeof parsed === 'number') return parsed
  if (!folderExists(parsed.log, { name: 'hecaton-report', flag: '--log', what: "log's" })) return 1

  // time, agent, role, type, the type's fields, and the token last.
  const { token, ...rest } = parsed.line
  const line = `${JSON.stringify({ time: new Date().toISOString(), ...rest, token })}\n`
  return appendLine(parsed.log, line, 'hecaton-report') === null ? 1 : 0
}

process.exitCode = main(process.argv.slice(2))
