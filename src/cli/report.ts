// hecaton-report: agents record what they are doing (design section 12). It
// appends one JSON line to the team's event log and exits. On a mistake it
// says what to fix, exits non-zero and writes nothing. It never creates folders.

import { closeSync, constants, openSync, statSync, writeSync } from 'node:fs'
import { dirname } from 'node:path'
import { parseReportArgs, USAGE } from './report-args'

function main(argv: string[]): number {
  if (argv.length === 0 || argv.includes('--help')) {
    process.stdout.write(`${USAGE}\n`)
    return argv.length === 0 ? 2 : 0
  }
  const parsed = parseReportArgs(argv)
  if ('error' in parsed) {
    process.stderr.write(`hecaton-report: ${parsed.error}\n\n${USAGE}\n`)
    return 2
  }

  const folder = dirname(parsed.log)
  try {
    if (!statSync(folder).isDirectory()) throw new Error('not a folder')
  } catch {
    process.stderr.write(
      `hecaton-report: the log's folder does not exist: ${folder}\nCheck --log against your brief.\n`
    )
    return 1
  }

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
