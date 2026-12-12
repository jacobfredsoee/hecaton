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

test('starts a chat, talks to it, stops it to Done, restarts it, and removes it from Done', async () => {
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

    const top = pane.getByRole('list', { name: 'Agents', exact: true })
    const done = pane.locator('details.agents-done')
    const stoppedList = pane.getByRole('list', { name: 'Stopped agents' })
    const stop = async (): Promise<void> => {
      await top.getByRole('button', { name: 'Stop', exact: true }).click()
      const confirmStop = pane.getByRole('dialog', { name: 'Stop Chat 1' })
      await expect(confirmStop).toContainText(
        'Stop Chat 1? Its conversation is kept, and you can restart it from Done.'
      )
      await confirmStop.getByRole('button', { name: 'Stop' }).click()
      // Stopped: it leaves the top list for Done.
      await expect(top.getByRole('button', { name: /^Chat 1/ })).toHaveCount(0)
      await expect(done.locator('summary')).toHaveText('Done (1)')
      await done.locator('summary').click()
      await expect(stoppedList.getByRole('button', { name: /^Chat 1/ })).toContainText('stopped')
    }

    await stop()
    await expect(page.getByText('Chat 1 is stopped.')).toBeVisible()
    // The terminal pane's button has the same name.
    await expect(
      page.getByRole('region', { name: 'Terminal' }).getByRole('button', { name: 'Restart' })
    ).toBeVisible()

    // Restart: back at the top, and the fake claude attached to it again.
    const sessionId = scenario.sessions()[0]?.id ?? ''
    const attaches = (): number =>
      scenario
        .calls()
        .filter(
          (call) =>
            call.program === 'claude' && call.args[0] === 'attach' && call.args[1] === sessionId
        ).length
    const before = attaches()
    await stoppedList.getByRole('button', { name: 'Restart Chat 1' }).click()
    await expect(top.getByRole('button', { name: /^Chat 1/ })).toContainText('idle')
    await expect(done).toHaveCount(0)
    expect(attaches()).toBe(before + 1)
    expect(scenario.sessions()).toMatchObject([{ id: sessionId, status: 'idle' }])
    await expect(visibleTerminal(page)).toContainText('Attached to hecaton-')

    // Stop again, and remove it from Done.
    await stop()
    await stoppedList.getByRole('button', { name: 'Remove', exact: true }).click()
    await pane
      .getByRole('dialog', { name: 'Remove Chat 1' })
      .getByRole('button', { name: 'Remove' })
      .click()
    await expect(chat).toHaveCount(0)
    await expect(done).toHaveCount(0)
    await expect(pane.getByText('No agents yet.')).toBeVisible()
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
