// hecaton-status: an agent reads where its issue stands (#210, design section
// 12). It reads the team's status file, which the app writes, and prints it
// as plain text with how old it is. It only reads: it writes and creates
// nothing, starts no program, asks GitHub nothing and needs no token, so it
// works whether or not the app is running. On a mistake it says what to fix
// and exits non-zero. Built to `status.cjs`, which is not `statusline.cjs`,
// the status line command.

import { readFileSync, statSync } from 'node:fs'
import { dirname } from 'node:path'
import { formatTeamStatus, parseTeamStatus } from '../shared/team-status'
import { parseTeamStatusArgs, TEAM_STATUS_USAGE } from './team-status-args'

function main(argv: string[]): number {
  if (argv.length === 0 || argv.includes('--help')) {
    process.stdout.write(`${TEAM_STATUS_USAGE}\n`)
    return argv.length === 0 ? 2 : 0
  }
  const parsed = parseTeamStatusArgs(argv)
  if ('error' in parsed) {
    process.stderr.write(`hecaton-status: ${parsed.error}\n\n${TEAM_STATUS_USAGE}\n`)
    return 2
  }

  const folder = dirname(parsed.file)
  try {
    if (!statSync(folder).isDirectory()) throw new Error('not a folder')
  } catch {
    process.stderr.write(
      `hecaton-status: the team's folder does not exist: ${folder}\nCheck --file against your brief.\n`
    )
    return 1
  }

  let text: string
  try {
    text = readFileSync(parsed.file, 'utf8')
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') {
      process.stdout.write('No status yet. The app writes it within a few seconds. Try again.\n')
      return 1
    }
    process.stderr.write(`hecaton-status: could not read ${parsed.file}: ${String(error)}\n`)
    return 1
  }
  let status: ReturnType<typeof parseTeamStatus>
  try {
    status = parseTeamStatus(JSON.parse(text))
  } catch {
    status = null
  }
  if (status === null) {
    process.stderr.write(
      `hecaton-status: ${parsed.file} is not a status file this command can read.\nCheck --file against your brief.\n`
    )
    return 1
  }
  process.stdout.write(formatTeamStatus(status, { now: Date.now(), all: parsed.all }))
  return 0
}

process.exitCode = main(process.argv.slice(2))
