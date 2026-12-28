import { chmodSync, existsSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { tempFolder } from '../../test/helpers/git'
import { expectMode } from '../../test/helpers/modes'
import { appendLine, folderExists, parseOrExit, readFlags } from './command'

const USAGE = 'Usage: hecaton-try <word>'

/** A command that takes one word, as the agent commands take their flags. */
const command = {
  name: 'hecaton-try',
  usage: USAGE,
  parse: (argv: string[]) =>
    argv[0] === 'right' ? { word: argv[0] } : { error: `Unknown word ${argv[0]}.` }
}

let stdout: string
let stderr: string

beforeEach(() => {
  stdout = ''
  stderr = ''
  vi.spyOn(process.stdout, 'write').mockImplementation((text) => {
    stdout += String(text)
    return true
  })
  vi.spyOn(process.stderr, 'write').mockImplementation((text) => {
    stderr += String(text)
    return true
  })
})

afterEach(() => {
  vi.restoreAllMocks()
})

describe('parseOrExit', () => {
  it('prints the usage and exits 2 with no arguments', () => {
    expect(parseOrExit([], command)).toBe(2)
    expect(stdout).toBe(`${USAGE}\n`)
    expect(stderr).toBe('')
  })

  it('prints the usage and exits 0 with --help, before it checks the rest', () => {
    expect(parseOrExit(['wrong', '--help'], command)).toBe(0)
    expect(stdout).toBe(`${USAGE}\n`)
    expect(stderr).toBe('')
  })

  it('prints a mistake of shape with the command name, a blank line and the usage, and exits 2', () => {
    expect(parseOrExit(['wrong'], command)).toBe(2)
    expect(stderr).toBe(`hecaton-try: Unknown word wrong.\n\n${USAGE}\n`)
    expect(stdout).toBe('')
  })

  it('returns the parsed arguments and prints nothing when they are right', () => {
    expect(parseOrExit(['right'], command)).toEqual({ word: 'right' })
    expect(stdout).toBe('')
    expect(stderr).toBe('')
  })
})

describe('folderExists', () => {
  let base: { path: string; cleanup(): void }
  const said = { name: 'hecaton-try', flag: '--log', what: "log's" }

  beforeEach(() => {
    base = tempFolder('hecaton-command-')
  })

  afterEach(() => {
    base.cleanup()
  })

  it('is true and prints nothing when the folder is there, whether or not the file is', () => {
    expect(folderExists(join(base.path, 'pair-1.jsonl'), said)).toBe(true)
    expect(stderr).toBe('')
  })

  it('is false and says which flag to check when the folder is not there, and makes no folder', () => {
    const folder = join(base.path, 'events')
    expect(folderExists(join(folder, 'pair-1.jsonl'), said)).toBe(false)
    expect(stderr).toBe(
      `hecaton-try: the log's folder does not exist: ${folder}\nCheck --log against your brief.\n`
    )
    expect(stdout).toBe('')
    expect(existsSync(folder)).toBe(false)
  })

  it('is false when the folder is a file', () => {
    const file = join(base.path, 'events')
    writeFileSync(file, '')
    expect(folderExists(join(file, 'pair-1.jsonl'), said)).toBe(false)
    expect(stderr).toContain(`the log's folder does not exist: ${file}`)
  })
})

describe('appendLine', () => {
  let base: { path: string; cleanup(): void }

  beforeEach(() => {
    base = tempFolder('hecaton-command-')
  })

  afterEach(() => {
    base.cleanup()
  })

  it('makes a new log readable by you only, writes the line and returns 0', () => {
    const log = join(base.path, 'pair-1.jsonl')
    expect(appendLine(log, 'first\n', 'hecaton-try')).toBe(0)
    expect(readFileSync(log, 'utf8')).toBe('first\n')
    expectMode(log, 0o600)
    expect(stderr).toBe('')
  })

  it('appends to a log that is there and returns its size before the line', () => {
    const log = join(base.path, 'pair-1.jsonl')
    writeFileSync(log, 'first\n')
    expect(appendLine(log, 'second\n', 'hecaton-try')).toBe('first\n'.length)
    expect(readFileSync(log, 'utf8')).toBe('first\nsecond\n')
  })

  // chmod makes a file read-only by its POSIX permission bits, which Windows does not have.
  it.skipIf(process.platform === 'win32')(
    'returns null and says so with the command name when the log cannot be written',
    () => {
      const log = join(base.path, 'pair-1.jsonl')
      writeFileSync(log, 'first\n')
      chmodSync(log, 0o400)
      expect(appendLine(log, 'second\n', 'hecaton-try')).toBeNull()
      expect(stderr.startsWith(`hecaton-try: could not write to ${log}: `)).toBe(true)
      expect(stderr).toContain('EACCES')
      expect(readFileSync(log, 'utf8')).toBe('first\n')
    }
  )
})

describe('readFlags', () => {
  it('reads --flag value and --flag=value, and keeps the words that are not flags', () => {
    expect(readFlags(['--file', 'a', 'word', '--log=b'], ['file', 'log'])).toEqual({
      values: new Map([
        ['file', 'a'],
        ['log', 'b']
      ]),
      positionals: ['word']
    })
  })

  it('refuses an unknown flag, a flag with no value and a flag given twice', () => {
    expect(readFlags(['--force'], ['file'])).toEqual({ error: 'Unknown flag --force.' })
    expect(readFlags(['--file'], ['file'])).toEqual({ error: '--file needs a value.' })
    expect(readFlags(['--file', 'a', '--file=b'], ['file'])).toEqual({
      error: '--file is given twice.'
    })
  })
})
