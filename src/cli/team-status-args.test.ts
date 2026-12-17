import { describe, expect, it } from 'vitest'
import { parsed, parseError } from '../../test/helpers/cli'
import { parseTeamStatusArgs } from './team-status-args'

const FILE = '/Users/me/Library/Application Support/Hecaton/teams/app/pair-7/status.json'

const ok = (argv: string[]) => parsed(parseTeamStatusArgs(argv))
const error = (argv: string[]) => parseError(parseTeamStatusArgs(argv))

describe('parseTeamStatusArgs (#210)', () => {
  it('takes the file, and --all in any place', () => {
    expect(ok(['--file', FILE])).toEqual({ file: FILE, all: false })
    expect(ok([`--file=${FILE}`, '--all'])).toEqual({ file: FILE, all: true })
    expect(ok(['--all', '--file', FILE])).toEqual({ file: FILE, all: true })
  })

  it('refuses a missing --file, and says to copy it from the brief', () => {
    expect(error([])).toBe('--file is required. Copy it exactly from your brief.')
    expect(error(['--all'])).toBe('--file is required. Copy it exactly from your brief.')
    expect(error(['--file'])).toBe('--file needs a value.')
    expect(error(['--file', FILE, '--file', FILE])).toBe('--file is given twice.')
    expect(error(['--file', FILE, '--file'])).toBe('--file needs a value.')
    expect(error(['--all', '--file'])).toBe('--file needs a value.')
  })

  it('refuses a relative file', () => {
    expect(error(['--file', 'teams/app/pair-7/status.json'])).toBe(
      '--file must be the status file your brief names, not "teams/app/pair-7/status.json".'
    )
  })

  it("refuses a file that is not a team's status file", () => {
    for (const file of [
      '/Users/me/.zshrc',
      '/Users/me/Library/Application Support/Hecaton/teams/app/pair-7/notes.md',
      '/Users/me/Library/Application Support/Hecaton/usage/status.json',
      '/Users/me/Library/Application Support/Hecaton/chat-names/0123456789abcdef0123456789abcdef.json'
    ]) {
      expect(error(['--file', file])).toBe(
        `--file must be the status file your brief names, not "${file}".`
      )
    }
  })

  it('refuses an unknown flag, and anything else on the line', () => {
    expect(error(['--file', FILE, '--watch'])).toBe('Unknown flag --watch.')
    expect(error(['--file', FILE, '--token=abc'])).toBe('Unknown flag --token.')
    expect(error(['--file', FILE, 'pair-7'])).toBe(
      'Unexpected argument "pair-7". The command takes only --file and --all.'
    )
  })
})
