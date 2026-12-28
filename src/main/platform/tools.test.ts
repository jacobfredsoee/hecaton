import { chmodSync, writeFileSync } from 'node:fs'
import { delimiter, dirname, join, relative } from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'
import {
  createFakeScenario,
  fakeProgramsEnv,
  FAKES_BIN,
  type FakeScenario
} from '../../../test/helpers/fakes'
import { tempFolder } from '../../../test/helpers/git'
import {
  findProgram,
  isPathCommand,
  notInstalled,
  parseVersion,
  programNames,
  versions,
  which
} from './tools'

let scenario: FakeScenario | undefined
let folder: ReturnType<typeof tempFolder> | undefined
const windowsFolders: ReturnType<typeof tempFolder>[] = []
afterEach(() => {
  scenario?.cleanup()
  folder?.cleanup()
  while (windowsFolders.length) windowsFolders.pop()?.cleanup()
})

/**
 * The tests that use `binFolder` skip on Windows: they check the macOS and
 * Linux lookup, with scripts that start with `#!/bin/sh` and have execute
 * permission. The tests with `'win32'` check the Windows rules.
 */
const onWindows = process.platform === 'win32'

/** A folder with small scripts, and an environment whose PATH is the fakes, it and node only. */
function binFolder(scripts: Record<string, string>): NodeJS.ProcessEnv {
  folder = tempFolder('hecaton-bin-')
  const dir = folder.path
  for (const [name, body] of Object.entries(scripts)) {
    writeFileSync(join(dir, name), `#!/bin/sh\n${body}\n`)
    chmodSync(join(dir, name), 0o755)
  }
  writeFileSync(join(dir, 'not-executable'), 'data')
  return {
    PATH: [FAKES_BIN, dir, dirname(process.execPath)].join(delimiter),
    HECATON_FAKE_DIR: scenario?.dir
  }
}

/**
 * Folders holding empty files of the given names, as on Windows: no execute
 * permission, and a path variable with `;` between the folders.
 */
function windowsPath(...folderFiles: string[][]): { folders: string[]; path: string } {
  const folders = folderFiles.map((files) => {
    const created = tempFolder('hecaton-win-')
    windowsFolders.push(created)
    for (const file of files) writeFileSync(join(created.path, file), '')
    return created.path
  })
  return { folders, path: folders.join(';') }
}

describe('which', () => {
  it.skipIf(onWindows)('finds the first executable on the PATH', async () => {
    const env = binFolder({ git: 'exit 0' })
    expect(await which('gh', env)).toBe(join(FAKES_BIN, 'gh'))
    expect(await which('git', env)).toBe(join(folder?.path ?? '', 'git'))
  })

  it.skipIf(onWindows).each(['no-such-tool', 'not-executable', '', '../bin/gh', '/usr/bin/env'])(
    'returns null for %j',
    async (name) => {
      expect(await which(name, binFolder({}))).toBeNull()
    }
  )
})

describe('which on Windows', () => {
  it.each(['PATH', 'Path'])('finds claude.exe on a path variable named %s', async (variable) => {
    const { folders, path } = windowsPath(['claude.txt'], ['claude.exe'])
    expect(await which('claude', { [variable]: path }, 'win32')).toBe(
      join(folders[1] ?? '', 'claude.exe')
    )
  })

  it('finds a program in any letter case, by the name its file has', async () => {
    const { folders, path } = windowsPath(['GH.EXE'])
    expect(await which('gh', { Path: path, PathExt: '.com;.exe' }, 'win32')).toBe(
      join(folders[0] ?? '', 'GH.EXE')
    )
  })

  it('tries the extensions in the order of PATHEXT', async () => {
    const { folders, path } = windowsPath(['git.exe', 'git.com'])
    expect(await which('git', { Path: path }, 'win32')).toBe(join(folders[0] ?? '', 'git.com'))
    expect(await which('git', { Path: path, PATHEXT: '.EXE;.COM' }, 'win32')).toBe(
      join(folders[0] ?? '', 'git.exe')
    )
  })

  it.each(['claude.cmd', 'claude.bat'])(
    'does not take a program found only as %s, and says which file it found',
    async (file) => {
      const { path } = windowsPath([file])
      expect(await which('claude', { Path: path }, 'win32')).toBeNull()
      expect(await findProgram('claude', { Path: path }, 'win32')).toEqual({
        path: null,
        cannotRun: file
      })
    }
  )

  it('takes a claude.exe later on the path over a claude.cmd before it', async () => {
    const { folders, path } = windowsPath(['claude.cmd'], ['claude.exe'])
    expect(await findProgram('claude', { Path: path }, 'win32')).toEqual({
      path: join(folders[1] ?? '', 'claude.exe')
    })
  })

  it('skips a folder on the path that is not absolute', async () => {
    const { folders } = windowsPath(['claude.exe'], ['claude.exe'])
    const [skipped = '', taken = ''] = folders
    const path = [relative(process.cwd(), skipped), taken].join(';')
    expect(await which('claude', { Path: path }, 'win32')).toBe(join(taken, 'claude.exe'))
  })

  it.each(['C:\\Users\\someone\\.local\\bin\\claude.exe', '..\\claude', ''])(
    'returns null for %j',
    async (name) => {
      const { path } = windowsPath(['claude.exe'])
      expect(await which(name, { Path: path }, 'win32')).toBeNull()
    }
  )
})

describe('programNames', () => {
  it("tries each of Windows' default extensions when PATHEXT is not set", () => {
    expect(programNames('claude', undefined, 'win32')).toEqual([
      'claude.COM',
      'claude.EXE',
      'claude.BAT',
      'claude.CMD'
    ])
  })

  it('tries the extensions of PATHEXT in its order', () => {
    expect(programNames('gh', '.exe;;.cmd', 'win32')).toEqual(['gh.exe', 'gh.cmd'])
  })

  it('tries the name alone on macOS', () => {
    expect(programNames('git', '.EXE', 'darwin')).toEqual(['git'])
  })
})

describe('isPathCommand', () => {
  it.each([
    ['claude', false],
    ['claude.exe', false],
    ['./claude', true],
    ['/usr/local/bin/claude', true],
    ['C:\\Users\\someone\\.local\\bin\\claude.exe', true],
    ['..\\bin\\claude.exe', true]
  ])('says %j is a path: %j', (command, expected) => {
    expect(isPathCommand(command)).toBe(expected)
  })
})

describe('versions', () => {
  it.skipIf(onWindows)(
    'reports where claude, gh and git are and which version each is',
    async () => {
      scenario = createFakeScenario({
        claude: [{ args: ['--version'], stdout: '2.1.332 (Claude Code)\n' }],
        gh: [
          {
            args: ['--version'],
            stdout:
              'gh version 2.83.0 (2026-11-01)\nhttps://github.com/cli/cli/releases/tag/v2.83.0\n'
          }
        ]
      })
      const env = binFolder({ git: 'echo "git version 2.50.1 (Apple Git-155)"' })

      expect(await versions(env)).toEqual([
        { name: 'claude', path: join(FAKES_BIN, 'claude'), version: '2.1.332' },
        { name: 'gh', path: join(FAKES_BIN, 'gh'), version: '2.83.0' },
        { name: 'git', path: join(folder?.path ?? '', 'git'), version: '2.50.1' }
      ])
    }
  )

  it.skipIf(onWindows)('says what is missing or broken', async () => {
    scenario = createFakeScenario({
      claude: [{ args: ['--version'], stderr: 'not logged in', exitCode: 1 }],
      gh: [{ args: ['--version'], stdout: 'something else' }]
    })
    const [claude, gh, git] = await versions(binFolder({}))

    expect(claude).toMatchObject({
      version: null,
      error: expect.stringMatching(/exited with code 1/)
    })
    expect(gh).toMatchObject({ version: null, error: 'Unexpected output from gh --version' })
    expect(git).toEqual({
      name: 'git',
      path: null,
      version: null,
      error: 'git is not installed or not on the PATH.'
    })
  })

  it('asks a program a test names for its version, without looking it up (#463)', async () => {
    scenario = createFakeScenario()
    const [claude, gh, git] = await versions({ ...scenario.env, ...fakeProgramsEnv(), PATH: '' })

    expect(claude).toEqual({ name: 'claude', path: process.execPath, version: '2.1.332' })
    expect(gh).toEqual({ name: 'gh', path: process.execPath, version: '2.83.0' })
    expect(git).toMatchObject({ path: null, error: 'git is not installed or not on the PATH.' })
    // Asked side by side, so in either order.
    expect(
      scenario
        .calls()
        .map((call) => [call.program, ...call.args])
        .sort()
    ).toEqual([
      ['claude', '--version'],
      ['gh', '--version']
    ])
  })

  it('says how to install a tool found on Windows only as a .cmd or .bat', async () => {
    const { path } = windowsPath(['claude.cmd', 'gh.bat'])
    const [claude, gh, git] = await versions({ Path: path }, 'win32')

    expect(claude).toEqual({
      name: 'claude',
      path: null,
      version: null,
      error:
        'claude is installed as claude.cmd, which Hecaton cannot run. Install Claude Code with the native installer.'
    })
    expect(gh?.error).toBe(
      'gh is installed as gh.bat, which Hecaton cannot run. Install GitHub CLI with its installer for Windows.'
    )
    expect(git?.error).toBe('git is not installed or not on the PATH.')
  })
})

describe('notInstalled', () => {
  it('says the tool is not installed or not on the PATH', () => {
    expect(notInstalled('claude')).toBe('claude is not installed or not on the PATH.')
  })
})

describe('parseVersion', () => {
  it.each([
    ['2.1.332 (Claude Code)', '2.1.332'],
    ['gh version 2.83.0 (2026-11-01)\nhttps://x/v9.9.9', '2.83.0'],
    ['git version 2.50.1 (Apple Git-155)', '2.50.1'],
    ['tool 1.2', '1.2'],
    ['no version here', null],
    ['', null]
  ])('reads %j as %j', (output, expected) => {
    expect(parseVersion(output)).toBe(expected)
  })
})
