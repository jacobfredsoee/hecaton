// #618: a team's start in a folder Claude Code does not trust asks you to
// trust it, as a chat's does. The issue says what to do in the app, the
// agents pane has the trust terminal with Start team, and the team starts
// from there with no second press of Start. Declined, the issue says to press
// Start again, to be asked again. The fake `claude` asks the trust question
// in a folder on its untrusted list, and refuses `--bg` there.

import { expect, test } from '@playwright/test'
import { launchApp } from './launch'
import {
  addProject,
  agentsPane,
  item,
  setup,
  teamBlock,
  terminalText,
  typeLine
} from './pair-setup'

test('asks to trust the folder on Start, then starts the team from Start team', async () => {
  const { work, scenario, cleanup } = setup()
  scenario.untrust(work)
  try {
    const { app, page } = await launchApp({ scenario })
    await addProject(app, page, work)
    const pane = agentsPane(page)

    await item(page, 'Ready', 'Mirror figure').getByRole('button', { name: 'Start' }).click()
    await expect(item(page, 'Ready', 'Mirror figure').getByRole('alert')).toHaveText(
      `Could not start: Claude Code does not trust ${work} yet. Choose Yes in the terminal, then press Start team.`
    )
    const trust = pane.getByRole('button', { name: /Trust this folder/ })
    await trust.click()
    await expect(terminalText(page)).toContainText('Do you trust the files in')
    await typeLine(page, 'yes')
    await expect(terminalText(page)).toContainText('Folder trusted.')

    await pane.getByRole('button', { name: 'Start team' }).click()
    const worker = teamBlock(page, 3).getByRole('button', { name: /^Worker/ })
    await expect(worker).toHaveAttribute('data-selected', 'true')
    await expect(trust).toHaveCount(0)
    await expect(item(page, 'Running', 'Mirror figure')).toContainText('Running')
    await expect(item(page, 'Running', 'Mirror figure').getByRole('alert')).toHaveCount(0)
    expect(scenario.sessions().map((session) => session.name)).toEqual(['hecaton-work-3-worker'])
    await app.close()
  } finally {
    cleanup()
  }
})

test('says to press Start on the issue again when you decline to trust the folder', async () => {
  const { work, scenario, cleanup } = setup()
  scenario.untrust(work)
  try {
    const { app, page } = await launchApp({ scenario })
    await addProject(app, page, work)
    const pane = agentsPane(page)

    await item(page, 'Ready', 'Mirror figure').getByRole('button', { name: 'Start' }).click()
    await pane.getByRole('button', { name: /Trust this folder/ }).click()
    await expect(terminalText(page)).toContainText('Do you trust the files in')
    // Enter alone, an empty line, takes the default answer, No.
    await typeLine(page, '')

    const still = `Claude Code still does not trust ${work}. Press Start on the issue, to be asked again.`
    await expect(item(page, 'Ready', 'Mirror figure').getByRole('alert')).toHaveText(
      `Could not start: ${still}`
    )
    await expect(pane.getByRole('alert')).toHaveText(still)
    await expect(pane.getByRole('button', { name: /Trust this folder/ })).toHaveCount(0)
    expect(scenario.sessions()).toEqual([])
    await app.close()
  } finally {
    cleanup()
  }
})
