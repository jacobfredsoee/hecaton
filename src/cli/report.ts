// hecaton-report: agents record what they are doing
// (docs/wiki/report-command.md). It appends one JSON line to the team's event
// log and exits. On a mistake it says what to fix, exits non-zero and writes
// nothing. It never creates folders.

import { closeSync, constants, openSync, writeSync } from 'node:fs'
import { folderExists, parseOrExit } from './command'
import { parseReportArgs, USAGE } from './report-args'

function main(argv: string[]): number {
  const parsed = parseOrExit(argv, { name: 'hecaton-report', usage: USAGE, parse: parseReportArgs })
  if (typeof parsed === 'number') return parsed
  if (!folderExists(parsed.log, { name: 'hecaton-report', flag: '--log', what: "log's" })) return 1

  // time, agent, role, type, the type's fields, and the token last.
  const { token, ...rest } = parsed.line
  const line = `${JSON.stringify({ time: new Date().toISOString(), ...rest, token })}\n`
  // One write in append mode, so reports written at the same moment land as
  // whole lines. The file is created readable by you only.
  let fd: number | undefined
  try {
    fd = openSync(parsed.log, constants.O_WRONLY | constants.O_APPEND | constants.O_CREAT, 0o600)
    writeSync(fd, line)
  } catch (error) {
    process.stderr.write(`hecaton-report: could not write to ${parsed.log}: ${String(error)}\n`)
    return 1
  } finally {
    if (fd !== undefined) closeSync(fd)
  }
  return 0
}

process.exitCode = main(process.argv.slice(2))
