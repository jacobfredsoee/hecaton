// The opening every command that an agent or a chat runs shares (#258): its
// usage, a mistake of shape, and the folder of the file it reads or writes,
// which must exist, because a command never makes folders. What differs
// between the commands is passed in as data. Messages say what to fix,
// because an agent reads them.

import { closeSync, constants, fstatSync, openSync, statSync, writeSync } from 'node:fs'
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

/**
 * Appends `line` to the team's event log `log`, as every agent command writes
 * to it: in append mode and in one write, so lines written at the same moment
 * land whole, to a file created readable by you only. Returns the log's size
 * before the line, or null after printing
 * `<name>: could not write to <log>: <error>`. The caller decides what a
 * failed write means.
 */
export function appendLine(log: string, line: string, name: string): number | null {
  let fd: number | undefined
  try {
    fd = openSync(log, constants.O_WRONLY | constants.O_APPEND | constants.O_CREAT, 0o600)
    const size = fstatSync(fd).size
    writeSync(fd, line)
    return size
  } catch (error) {
    process.stderr.write(`${name}: could not write to ${log}: ${String(error)}\n`)
    return null
  } finally {
    if (fd !== undefined) closeSync(fd)
  }
}

/**
 * Reads `--flag value` and `--flag=value` pairs of the given flags, and the
 * words that are not flags. A flag not in the list, one with no value, or one
 * given twice is a mistake.
 */
export function readFlags<F extends string>(
  argv: readonly string[],
  flags: readonly F[]
): { values: Map<F, string>; positionals: string[] } | { error: string } {
  const values = new Map<F, string>()
  const positionals: string[] = []
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i] ?? ''
    if (!arg.startsWith('--')) {
      positionals.push(arg)
      continue
    }
    const [name, inline] = splitFlag(arg.slice(2))
    if (!(flags as readonly string[]).includes(name)) {
      return { error: `Unknown flag --${name}.` }
    }
    const value = inline ?? argv[++i]
    if (value === undefined) return { error: `--${name} needs a value.` }
    if (values.has(name as F)) return { error: `--${name} is given twice.` }
    values.set(name as F, value)
  }
  return { values, positionals }
}

function splitFlag(text: string): [string, string | undefined] {
  const equals = text.indexOf('=')
  return equals === -1 ? [text, undefined] : [text.slice(0, equals), text.slice(equals + 1)]
}
