// #300: a team's agents are kept in their checkout. With the project's
// setting on, its default, an agent starts with the guard as a PreToolUse
// hook, and an edit the guard refuses shows on the team's timeline under the
// agent. With it off, an agent starts with none. The fake `claude` and `gh`
// only: the spec runs the hook's command itself, as Claude Code runs it.

import { expect, test } from '@playwright/test'
import { spawnSync } from 'node:child_process'
import { realpathSync } from 'node:fs'
import { homedir } from 'node:os'
import { join } from 'node:path'
import { flagValue } from '../test/helpers/fakes'
import { firstTeam } from './fix-setup'
import { launchApp } from './launch'
import {
  addProject,
  item,
  openSettings,
  saveSettings,
  setup,
  teamBlock,
  teamStrip
} from './pair-setup'

const SLOW = { timeout: 20_000 }

/** The settings a `claude --bg` call started the worker of #3 with. */
function workerSettings(starts: string[][]): {
  hooks?: { PreToolUse?: { matcher: string; hooks: { type: string; command: string }[] }[] }
} {
  const start = starts.find((args) => flagValue(args, '--name') === 'hecaton-work-3-worker')
  return JSON.parse(flagValue(start, '--settings') ?? '{}')
}

test("starts a team's agent with the guard, and shows an edit it refused on the timeline", async () => {
  test.skip(
    process.platform === 'win32',
    'Runs the hook command through /bin/sh, as Claude Code does on the Mac'
  )
  const { work, scenario, cleanup } = setup()
  try {
    const { app, page, userDataDir } = await launchApp({ scenario })
    await addProject(app, page, work)

    // On by default, with what it does under it.
    const settings = await openSettings(page)
    await expect(
      settings.getByRole('switch', { name: 'Keep agents in their checkout' })
    ).toBeChecked()
    await expect(settings).toContainText(
      "A team's agents may edit files only inside the team's checkout. Shell commands are not checked."
    )
    await settings.getByRole('button', { name: 'Close' }).click()

    await item(page, 'Ready', 'Mirror figure').getByRole('button', { name: 'Start' }).click()
    const worker = teamBlock(page, 3).getByRole('button', { name: /^Worker/ })
    await expect(worker).toContainText('working', SLOW)
    const hooks = workerSettings(scenario.starts()).hooks?.PreToolUse ?? []
    expect(hooks.map((hook) => hook.matcher)).toEqual(['Edit|Write|NotebookEdit'])
    const command = hooks[0]?.hooks[0]?.command ?? ''
    const { record } = firstTeam(userDataDir)
    expect(command).toContain(`--agent worker-1 --checkout ${record().slot.path}`)

    // Claude Code runs it before the worker writes outside its checkout, here
    // to a file in your home folder: the guard only decides, and writes no
    // file. Not to the test's project, which is in the run's temp folder. The
    // guard allows that, and on Linux it is in /tmp, which the guard always
    // allows (#616).
    const outside = join(realpathSync(homedir()), 'hecaton-outside-the-checkout', 'README.md')
    const call = { cwd: work, tool_name: 'Write', tool_input: { file_path: outside, content: 'x' } }
    const run = spawnSync('/bin/sh', ['-c', command], {
      input: JSON.stringify(call),
      encoding: 'utf8'
    })
    expect(JSON.parse(run.stdout).hookSpecificOutput.permissionDecision).toBe('deny')

    await worker.click()
    await expect(teamStrip(page).getByRole('list', { name: 'Timeline' })).toContainText(
      `Worker Blocked an edit outside the checkout: ${outside}`,
      SLOW
    )
    await app.close()
  } finally {
    cleanup()
  }
})

test("starts a team's agent without the guard when the project's setting is off", async () => {
  const { work, scenario, cleanup } = setup()
  try {
    const { app, page } = await launchApp({ scenario })
    await addProject(app, page, work)
    const settings = await openSettings(page)
    await settings.getByRole('switch', { name: 'Keep agents in their checkout' }).uncheck()
    await saveSettings(settings)

    await item(page, 'Ready', 'Mirror figure').getByRole('button', { name: 'Start' }).click()
    await expect(teamBlock(page, 3).getByRole('button', { name: /^Worker/ })).toContainText(
      'working',
      SLOW
    )
    expect(workerSettings(scenario.starts()).hooks).toBeUndefined()
    await app.close()
  } finally {
    cleanup()
  }
})
