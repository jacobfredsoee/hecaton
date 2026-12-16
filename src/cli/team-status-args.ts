// Parsing and checking the status command's arguments (#210). Pure, so every
// rule is unit tested. Messages say what to fix, because an agent reads them.

import { basename, dirname, isAbsolute } from 'node:path'
import { TEAM_STATUS_FILE } from '../shared/team-status'

export interface ParsedTeamStatus {
  /** The team's status file, `<data>/teams/<project>/<pair>/status.json`, as its brief gives it. */
  file: string
  /** Whether to print every event, not only the latest 40. */
  all: boolean
}

export const TEAM_STATUS_USAGE = `Usage: hecaton-status --file <path> [--all]
Prints where your issue stands: the team's agents, the open questions, the
pull request, the merge gates and the latest 40 events, or every event with
--all. It only reads. Copy --file exactly from your brief.`

/** Whether a path is a team's status file: `status.json` in `teams/<project>/<pair>/`. */
function isStatusFile(file: string): boolean {
  return (
    isAbsolute(file) &&
    basename(file) === TEAM_STATUS_FILE &&
    basename(dirname(dirname(dirname(file)))) === 'teams'
  )
}

/** Checks the arguments. Returns the file and whether to print every event, or a message that says what to fix. */
export function parseTeamStatusArgs(argv: readonly string[]): ParsedTeamStatus | { error: string } {
  let file: string | undefined
  let all = false
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i] ?? ''
    if (arg === '--file' || arg.startsWith('--file=')) {
      if (file !== undefined) return { error: '--file is given twice.' }
      file = arg === '--file' ? argv[++i] : arg.slice('--file='.length)
      if (file === undefined) return { error: '--file needs a value.' }
      continue
    }
    if (arg === '--all') {
      all = true
      continue
    }
    if (arg.startsWith('--')) return { error: `Unknown flag ${arg.split('=')[0] ?? arg}.` }
    return {
      error: `Unexpected argument ${JSON.stringify(arg)}. The command takes only --file and --all.`
    }
  }

  if (!file) return { error: '--file is required. Copy it exactly from your brief.' }
  if (!isStatusFile(file)) {
    return { error: `--file must be the status file your brief names, not "${file}".` }
  }
  return { file, all }
}
