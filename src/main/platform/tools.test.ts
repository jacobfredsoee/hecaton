import { chmodSync, writeFileSync } from 'node:fs'
import { delimiter, dirname, join } from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'
import { createFakeScenario, FAKES_BIN, type FakeScenario } from '../../../test/helpers/fakes'
import { tempFolder } from '../../../test/helpers/git'
import { parseVersion, versions, which } from './tools'

let scenario: FakeScenario | undefined
let folder: ReturnType<typeof tempFolder> | undefined
afterEach(() => {
  scenario?.cleanup()
  folder?.cleanup()
})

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

describe('which', () => {
  it('finds the first executable on the PATH', async () => {
    const env = binFolder({ git: 'exit 0' })
    expect(await which('gh', env)).toBe(join(FAKES_BIN, 'gh'))
    expect(await which('git', env)).toBe(join(folder?.path ?? '', 'git'))
  })

  it.each(['no-such-tool', 'not-executable', '', '../bin/gh', '/usr/bin/env'])(
    'returns null for %j',
    async (name) => {
      expect(await which(name, binFolder({}))).toBeNull()
    }
  )
})

describe('versions', () => {
  it('reports where claude, gh and git are and which version each is', async () => {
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
  })

  it('says what is missing or broken', async () => {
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
      error: 'git is not installed or not on the PATH'
    })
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
