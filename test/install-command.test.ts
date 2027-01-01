// The hecaton command (#303): scripts/install-command.sh, and the command it
// installs, run against a fake `open` that records what it was asked.

import { spawnSync } from 'node:child_process'
import { chmodSync, mkdirSync, readFileSync, statSync, writeFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { tempFolder } from './helpers/git'

const SCRIPT = resolve(__dirname, '../scripts/install-command.sh')
const APP = '/Applications/Hecaton.app'

let folder: { path: string; cleanup(): void }
let bin: string
let fakeBin: string
let openLog: string

beforeEach(() => {
  folder = tempFolder('hecaton-command-')
  bin = join(folder.path, 'bin')
  fakeBin = join(folder.path, 'fake-bin')
  openLog = join(folder.path, 'open.log')
  mkdirSync(fakeBin)
  // Each run of `open` is one line, its arguments separated by tabs.
  writeFileSync(
    join(fakeBin, 'open'),
    `#!/bin/bash\n(IFS=$'\\t'; printf '%s\\n' "$*") >> ${JSON.stringify(openLog)}\n`
  )
  chmodSync(join(fakeBin, 'open'), 0o755)
})

afterEach(() => folder.cleanup())

/** Runs the installer for `app`, with `bin` on the PATH unless `onPath` is false. */
function install(app = APP, { onPath = true } = {}) {
  const path = onPath ? `${bin}:/usr/bin:/bin` : '/usr/bin:/bin'
  return spawnSync(SCRIPT, [app], {
    encoding: 'utf8',
    env: { HOME: folder.path, PATH: path, HECATON_BIN_DIR: bin }
  })
}

/** Runs the installed command in `cwd`, and returns its exit code and what `open` was asked. */
function hecaton(cwd: string, ...args: string[]): { status: number | null; opened: string[][] } {
  const result = spawnSync(join(bin, 'hecaton'), args, {
    cwd,
    encoding: 'utf8',
    env: { PATH: `${fakeBin}:/usr/bin:/bin` }
  })
  let log = ''
  try {
    log = readFileSync(openLog, 'utf8')
  } catch {
    // `open` never ran.
  }
  const opened = log
    .split('\n')
    .filter((line) => line !== '')
    .map((line) => line.split('\t'))
  return { status: result.status, opened }
}

// The installer of the macOS app's hecaton command: a shell script.
describe.skipIf(process.platform === 'win32')('scripts/install-command.sh', () => {
  it('installs the command in a folder it makes, and says where', () => {
    const result = install()
    expect(result.status).toBe(0)
    expect(result.stdout).toBe(`Installed the hecaton command in ${join(bin, 'hecaton')}.\n`)
    expect(statSync(join(bin, 'hecaton')).mode & 0o777).toBe(0o755)
  })

  it('says to put the folder on the PATH when it is not', () => {
    expect(install(APP, { onPath: false }).stdout).toContain(
      `Add ${bin} to your PATH to run it as hecaton.`
    )
  })

  it('replaces a command it installed itself', () => {
    install('/Old/Hecaton.app')
    expect(install().status).toBe(0)
    expect(hecaton(folder.path).opened).toEqual([['-a', APP]])
  })

  it('leaves a hecaton it did not install alone, and says so', () => {
    mkdirSync(bin)
    writeFileSync(join(bin, 'hecaton'), '#!/bin/sh\necho mine\n')
    const result = install()
    expect(result.status).toBe(1)
    expect(result.stderr).toContain(`${join(bin, 'hecaton')} is not one this script installed`)
    expect(readFileSync(join(bin, 'hecaton'), 'utf8')).toBe('#!/bin/sh\necho mine\n')
  })
})

// The command it installs is a shell script too, which opens the macOS app.
describe.skipIf(process.platform === 'win32')('the hecaton command', () => {
  beforeEach(() => {
    install()
  })

  it('opens Hecaton and nothing more with no folder', () => {
    expect(hecaton(folder.path)).toEqual({ status: 0, opened: [['-a', APP]] })
  })

  it('passes the folder, read against the folder it runs in, to a new Hecaton', () => {
    expect(hecaton(folder.path, '.').opened).toEqual([
      ['-n', '-a', APP, '--args', `${folder.path}/.`]
    ])
  })

  it('reads a relative folder against the folder it runs in, and keeps an absolute one', () => {
    hecaton(folder.path, 'api/src')
    hecaton(folder.path, '/Users/j/memini')
    expect(hecaton(folder.path, '../nope').opened).toEqual([
      ['-n', '-a', APP, '--args', `${folder.path}/api/src`],
      ['-n', '-a', APP, '--args', '/Users/j/memini'],
      ['-n', '-a', APP, '--args', `${folder.path}/../nope`]
    ])
  })

  it('opens the app it was installed for, whatever its path holds', () => {
    const app = join(folder.path, "Jacob's apps", 'Hecaton $1.app')
    install(app)
    expect(hecaton(folder.path).opened).toEqual([['-a', app]])
  })

  it('takes one folder at most', () => {
    expect(hecaton(folder.path, 'a', 'b')).toEqual({ status: 2, opened: [] })
  })
})
