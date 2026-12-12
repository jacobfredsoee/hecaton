import { expect, test, type ElectronApplication, type Page } from '@playwright/test'
import { mkdirSync, symlinkSync } from 'node:fs'
import { delimiter, dirname, join } from 'node:path'
import { createFakeScenario, FAKES_BIN } from '../test/helpers/fakes'
import { tempFolder } from '../test/helpers/git'
import { launchApp } from './launch'

async function addProject(app: ElectronApplication, page: Page, folder: string): Promise<void> {
  await app.evaluate(({ dialog }, picked) => {
    dialog.showOpenDialog = (async () => ({
      canceled: false,
      filePaths: [picked]
    })) as typeof dialog.showOpenDialog
  }, folder)
  await page.getByRole('button', { name: 'Add project' }).click()
}

function agentsPane(page: Page) {
  return page.getByRole('region', { name: 'Agents' })
}

function visibleTerminal(page: Page) {
  return page.locator('[data-terminal-id]:visible .xterm-rows')
}

test('starts a chat, shows it with a badge, talks to it, stops and removes it', async () => {
  const base = tempFolder('hecaton-agents-')
  const scenario = createFakeScenario()
  try {
    const { app, page } = await launchApp({ scenario })
    await addProject(app, page, base.path)
    const pane = agentsPane(page)
    await expect(pane.getByText('No agents yet.')).toBeVisible()

    await pane.getByRole('button', { name: 'New agent' }).click()
    await pane.getByRole('menuitem', { name: /^Chat/ }).click()
    const chat = pane.getByRole('button', { name: /^Chat 1/ })
    await expect(chat).toContainText('idle')
    expect(scenario.sessions()).toMatchObject([{ cwd: base.path, status: 'idle' }])

    // The terminal runs `claude attach <id>`, here the fake.
    await expect(visibleTerminal(page)).toContainText('Attached to hecaton-')
    await page.locator('[data-terminal-id]:visible').click()
    await page.keyboard.type('hello')
    await page.keyboard.press('Enter')
    await expect(visibleTerminal(page)).toContainText('heard: hello')

    await pane.getByRole('button', { name: 'Stop', exact: true }).click()
    const confirmStop = pane.getByRole('dialog', { name: 'Stop Chat 1' })
    await expect(confirmStop).toContainText('Its conversation is kept')
    await confirmStop.getByRole('button', { name: 'Stop' }).click()
    await expect(chat).toContainText('stopped')
    await expect(page.getByText('Chat 1 is stopped.')).toBeVisible()

    await pane.getByRole('button', { name: 'Remove', exact: true }).click()
    await pane
      .getByRole('dialog', { name: 'Remove Chat 1' })
      .getByRole('button', { name: 'Remove' })
      .click()
    await expect(chat).toHaveCount(0)
    expect(scenario.sessions()).toEqual([])
    await app.close()
  } finally {
    base.cleanup()
    scenario.cleanup()
  }
})

test('asks to trust a new folder in a terminal, then starts the chat', async () => {
  const base = tempFolder('hecaton-trust-')
  const scenario = createFakeScenario()
  scenario.untrust(base.path)
  try {
    const { app, page } = await launchApp({ scenario })
    await addProject(app, page, base.path)
    const pane = agentsPane(page)

    await pane.getByRole('button', { name: 'New agent' }).click()
    await pane.getByRole('menuitem', { name: /^Chat/ }).click()
    await expect(pane.getByRole('button', { name: /Trust this folder/ })).toBeVisible()
    await expect(visibleTerminal(page)).toContainText('Do you trust the files in')

    // Choose Yes. Like the real claude, the fake then keeps running.
    await page.locator('[data-terminal-id]:visible').click()
    await page.keyboard.type('yes')
    await page.keyboard.press('Enter')
    await expect(visibleTerminal(page)).toContainText('Folder trusted.')

    await pane.getByRole('button', { name: 'Start chat' }).click()
    await expect(pane.getByRole('button', { name: /^Chat 1/ })).toBeVisible()
    await expect(pane.getByRole('button', { name: /Trust this folder/ })).toHaveCount(0)
    await app.close()
  } finally {
    base.cleanup()
    scenario.cleanup()
  }
})

test('stops asking when you decline to trust the folder', async () => {
  const base = tempFolder('hecaton-decline-')
  const scenario = createFakeScenario()
  scenario.untrust(base.path)
  try {
    const { app, page } = await launchApp({ scenario })
    await addProject(app, page, base.path)
    const pane = agentsPane(page)

    await pane.getByRole('button', { name: 'New agent' }).click()
    await pane.getByRole('menuitem', { name: /^Chat/ }).click()
    await expect(visibleTerminal(page)).toContainText('Do you trust the files in')
    // Enter takes the default answer, No.
    await page.locator('[data-terminal-id]:visible').click()
    await page.keyboard.press('Enter')

    await expect(pane.getByRole('alert')).toContainText('Claude Code still does not trust')
    await expect(pane.getByRole('button', { name: /Trust this folder/ })).toHaveCount(0)
    await expect(pane.getByRole('button', { name: /^Chat/ })).toHaveCount(0)
    expect(scenario.sessions()).toEqual([])
    await app.close()
  } finally {
    base.cleanup()
    scenario.cleanup()
  }
})

test('says exactly which tool is missing and that gh is not signed in', async () => {
  const base = tempFolder('hecaton-tools-')
  const bin = tempFolder('hecaton-bin-')
  const scenario = createFakeScenario({
    gh: [
      {
        args: ['auth', 'status', '--hostname', 'github.com'],
        stderr: 'You are not logged into any GitHub hosts.',
        exitCode: 1
      }
    ]
  })
  try {
    // A PATH with the fake gh, node and the system's git, but no claude.
    mkdirSync(join(bin.path, 'only'))
    symlinkSync(join(FAKES_BIN, 'gh'), join(bin.path, 'only', 'gh'))
    const path = [join(bin.path, 'only'), dirname(process.execPath), '/usr/bin', '/bin'].join(
      delimiter
    )
    const { app, page } = await launchApp({
      scenario: { ...scenario, env: { ...scenario.env, PATH: path } }
    })
    await addProject(app, page, base.path)

    const problems = agentsPane(page).getByRole('alert', { name: 'Missing tools' })
    await expect(problems).toContainText('claude is not installed or not on the PATH.')
    await expect(problems).toContainText('gh is not signed in. Run gh auth login in a terminal.')
    await expect(problems).not.toContainText('git')
    await app.close()
  } finally {
    base.cleanup()
    bin.cleanup()
    scenario.cleanup()
  }
})
