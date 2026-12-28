// Packaging (#462): scripts/package.mjs, which `npm run package` runs so that
// electron-builder gets the app's version with no shell syntax, which cmd.exe
// on Windows does not have, and builds for the system it runs on.

import { spawnSync } from 'node:child_process'
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { describe, expect, it } from 'vitest'
import { builderArgs } from '../scripts/package.mjs'

const SCRIPT = resolve(__dirname, '../scripts/package.mjs')
const PACKAGE_JSON = resolve(__dirname, '../package.json')

describe("electron-builder's arguments", () => {
  it('are the version and no platform, so it builds for the system it runs on', () => {
    expect(builderArgs('1.1.12')).toEqual(['-c.extraMetadata.version=1.1.12'])
  })

  it('pass on the arguments given, such as another platform', () => {
    expect(builderArgs('1.1.12-dev', ['--win', '--x64'])).toEqual([
      '-c.extraMetadata.version=1.1.12-dev',
      '--win',
      '--x64'
    ])
  })
})

describe('npm run package', () => {
  it('runs scripts/package.mjs after the build, with no shell syntax', () => {
    const { scripts } = JSON.parse(readFileSync(PACKAGE_JSON, 'utf8')) as {
      scripts: Record<string, string>
    }
    expect(scripts.package).toBe('npm run build && node scripts/package.mjs')
  })

  it("runs electron-builder's command line with the arguments given", () => {
    const run = spawnSync(process.execPath, [SCRIPT, '--help'], { encoding: 'utf8' })
    expect(run.status).toBe(0)
    expect(run.stdout).toContain('--win, --windows')
  })
})
