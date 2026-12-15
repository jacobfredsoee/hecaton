// The opening every command that an agent or a chat runs shares (#258): its
// usage, a mistake of shape, and the folder of the file it reads or writes,
// which must exist, because a command never makes folders. What differs
// between the commands is passed in as data. Messages say what to fix,
// because an agent reads them.

import { statSync } from 'node:fs'
import { dirname } from 'node:path'

/** A command's name as an agent types it, such as `hecaton-report`, and how to use it. */
export interface CommandUsage<T> {
  name: string
  usage: string
  /** Checks the arguments: what the command needs, or a message that says what to fix. */
  parse: (argv: string[]) => T | { error: string }
}

/**
 * The command's arguments, parsed, or the code to exit with. With no
 * arguments it prints the usage and returns 2, and with `--help` the usage
 * and 0. On a mistake of shape it prints `<name>: <error>`, a blank line and
 * the usage, and returns 2.
 */
export function parseOrExit<T extends object>(
  argv: string[],
  { name, usage, parse }: CommandUsage<T>
): T | number {
  if (argv.length === 0 || argv.includes('--help')) {
    process.stdout.write(`${usage}\n`)
    return argv.length === 0 ? 2 : 0
  }
  const parsed = parse(argv)
  if ('error' in parsed) {
    process.stderr.write(`${name}: ${parsed.error}\n\n${usage}\n`)
    return 2
  }
  return parsed
}

/**
 * Whether the folder of the file a command reads or writes is there. When it
 * is not, the path is not the one the brief gives: it prints
 * `<name>: the <what> folder does not exist: <folder>` and which flag to check
 * against the brief, and returns false. It never makes the folder.
 */
export function folderExists(
  file: string,
  { name, flag, what }: { name: string; flag: string; what: string }
): boolean {
  const folder = dirname(file)
  try {
    if (!statSync(folder).isDirectory()) throw new Error('not a folder')
  } catch {
    process.stderr.write(
      `${name}: the ${what} folder does not exist: ${folder}\nCheck ${flag} against your brief.\n`
    )
    return false
  }
  return true
}
