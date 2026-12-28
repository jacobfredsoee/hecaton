// Packages the built app with electron-builder for the system it runs on (#462,
// docs/wiki/stack-and-tooling.md): Hecaton.app on a Mac, the installer on
// Windows. `npm run package` runs it after the build.
//
//   node scripts/package.mjs           package for this system
//   node scripts/package.mjs <args>    with electron-builder's own arguments, such as --win
//
// It gives electron-builder the app's version from scripts/version.mjs, so the
// installed app shows the version of its build. It runs electron-builder's
// command line with this Node and an argument array, never through a shell:
// npm runs scripts in cmd.exe on Windows, which has no $(...).

import { spawnSync } from 'node:child_process'
import { createRequire } from 'node:module'
import { resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { appVersion } from './version.mjs'

/**
 * electron-builder's arguments: the app's version, then the ones given. They
 * name no platform unless given one, so electron-builder builds for the system
 * it runs on.
 * @param {string} version The app's version, such as 1.1.12.
 * @param {string[]} [given] Arguments for electron-builder, such as `--win`.
 * @returns {string[]}
 */
export function builderArgs(version, given = []) {
  return [`-c.extraMetadata.version=${version}`, ...given]
}

/**
 * Runs electron-builder's command line with `args` and returns its exit code.
 * @param {string[]} args
 * @returns {number}
 */
function runBuilder(args) {
  const cli = createRequire(import.meta.url).resolve('electron-builder/cli.js')
  const result = spawnSync(process.execPath, [cli, ...args], { stdio: 'inherit' })
  if (result.error) {
    process.stderr.write(`package: electron-builder could not start: ${result.error.message}\n`)
    return 1
  }
  return result.status ?? 1
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  process.exitCode = runBuilder(builderArgs(appVersion(), process.argv.slice(2)))
}
