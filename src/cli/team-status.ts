// hecaton-status: an agent reads where its issue stands (#210,
// docs/wiki/status-command.md). It reads the team's status file, which the app
// writes, and prints it as plain text with how old it is. It only reads: it
// writes and creates nothing, starts no program, asks GitHub nothing and needs
// no token, so it works whether or not the app is running. On a mistake it says
// what to fix and exits non-zero. Built to `status.cjs`, which is not
// `statusline.cjs`, the status line command.

import { readFileSync } from 'node:fs'
import { formatTeamStatus, parseTeamStatus } from '../shared/team-status'
import { folderExists, parseOrExit } from './command'
import { parseTeamStatusArgs, TEAM_STATUS_USAGE } from './team-status-args'

function main(argv: string[]): number {
  const parsed = parseOrExit(argv, {
    name: 'hecaton-status',
    usage: TEAM_STATUS_USAGE,
    parse: parseTeamStatusArgs
  })
  if (typeof parsed === 'number') return parsed
  if (!folderExists(parsed.file, { name: 'hecaton-status', flag: '--file', what: "team's" })) {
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
