import { writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'
import { tempFolder } from '../../../test/helpers/git'
import { notInstalled, versions } from '../platform/tools'
import { environmentProblems } from './checks'

let folder: ReturnType<typeof tempFolder> | undefined
afterEach(() => folder?.cleanup())

describe('environmentProblems', () => {
  it('says which tools are missing and which do not work', () => {
    const problems = environmentProblems(
      [
        { name: 'claude', path: null, version: null, error: notInstalled('claude') },
        { name: 'gh', path: '/bin/gh', version: '2.83.0' },
        { name: 'git', path: '/bin/git', version: null, error: 'git --version exited with code 1' }
      ],
      { ok: true }
    )
    expect(problems).toEqual([
      'claude is not installed or not on the PATH.',
      'git does not work: git --version exited with code 1'
    ])
  })

  it('says why claude cannot run when Windows has it only as claude.cmd', async () => {
    folder = tempFolder('hecaton-win-')
    writeFileSync(join(folder.path, 'claude.cmd'), '')
    const tools = await versions({ Path: folder.path }, 'win32')

    expect(environmentProblems(tools, { ok: true })).toEqual([
      'claude is installed as claude.cmd, which Hecaton cannot run. Install Claude Code with the native installer.',
      'gh is not installed or not on the PATH.',
      'git is not installed or not on the PATH.'
    ])
  })
})
