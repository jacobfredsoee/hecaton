import { expect, test, type Page } from '@playwright/test'
import { mkdirSync, symlinkSync } from 'node:fs'
import { delimiter, dirname, join } from 'node:path'
import { createFakeScenario, fakeProgramsEnv, FAKES_BIN } from '../test/helpers/fakes'
import { tempFolder } from '../test/helpers/git'
import { launchApp } from './launch'
import { addProject, agentsPane, newChat, stopAgent, terminalText, typeLine } from './pair-setup'

/**
 * The pane's header is its title only (#139): the agent bar starts chats, so
 * there is no New agent button or menu, and no text names it.
 */
async function expectTitleOnly(page: Page): Promise<void> {
  const pane = agentsPane(page)
  await expect(pane.locator('.pane-header')).toHaveText('Agents')
  await expect(pane.locator('.pane-header').getByRole('button')).toHaveCount(0)
  await expect(pane.getByRole('menu')).toHaveCount(0)
  await expect(page.getByText(/New agent/)).toHaveCount(0)
}

test('starts a chat, talks to it, stops it to Done, restarts it, and removes it from Done', async () => {
  const base = tempFolder('hecaton-agents-')
  const scenario = createFakeScenario()
  try {
    const { app, page } = await launchApp({ scenario })
    const pane = agentsPane(page)
    await expect(pane.getByText('No project selected.')).toBeVisible()
    await expectTitleOnly(page)
    await addProject(app, page, base.path, { fullSuite: true })
    await expect(pane.getByText('No agents yet.')).toBeVisible()
    await expectTitleOnly(page)

    await newChat(page)
    const chat = pane.getByRole('button', { name: /^Chat 1/ })
    await expect(chat).toContainText('idle')
    expect(scenario.sessions()).toMatchObject([{ cwd: base.path, status: 'idle' }])
    // Its second line is its type (#174), alone while nothing is known of its model.
    await expect(pane.getByLabel('Type and model of Chat 1')).toHaveText('Generalist')

    // The terminal runs `claude attach <id>`, here the fake.
    await expect(terminalText(page)).toContainText('Attached to hecaton-')
    await typeLine(page, 'hello')
    await expect(terminalText(page)).toContainText('heard: hello')

    const top = pane.getByRole('list', { name: 'Agents', exact: true })
    const done = pane.locator('details.agents-done')
    const stoppedList = pane.getByRole('list', { name: 'Done' })
    const stop = async (): Promise<void> => {
      await stopAgent(page, 'Chat 1')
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
    await expect(terminalText(page)).toContainText('Attached to hecaton-')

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

test('stops asking when you decline to trust the folder', async () => {
  const base = tempFolder('hecaton-decline-')
  const scenario = createFakeScenario()
  scenario.untrust(base.path)
  try {
    const { app, page } = await launchApp({ scenario })
    await addProject(app, page, base.path, { fullSuite: true })
    const pane = agentsPane(page)

    await newChat(page)
    await expect(terminalText(page)).toContainText('Do you trust the files in')
    // Enter alone, an empty line, takes the default answer, No.
    await typeLine(page, '')

    // It says how to be asked again: with Generalist in the agent bar (#139, #154).
    await expect(pane.getByRole('alert')).toHaveText(
      /^Claude Code still does not trust \S+\. Choose Generalist in the agent bar, to be asked again\.$/
    )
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
  // On Windows the fakes are named in HECATON_E2E_PROGRAMS, not found on the
  // PATH, and Windows runs no linked script (#463). tools.test.ts checks the
  // lookup there.
  test.skip(process.platform === 'win32', 'Finds the fake gh on a POSIX PATH')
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
    await addProject(app, page, base.path, { fullSuite: true })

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

test('starts claude and gh as a test names them, with neither on the PATH, as on Windows (#463)', async () => {
  const base = tempFolder('hecaton-programs-')
  const scenario = createFakeScenario()
  try {
    // Only the system's folders on the PATH, with git: the fakes are reached
    // through HECATON_E2E_PROGRAMS alone.
    const env = {
      ...scenario.env,
      ...fakeProgramsEnv(),
      PATH: ['/usr/bin', '/bin'].join(delimiter)
    }
    const { app, page } = await launchApp({ scenario: { ...scenario, env } })
    await addProject(app, page, base.path, { fullSuite: true })

    // The environment check asked each for its version.
    const versionsAsked = (): string[] => [
      ...new Set(
        scenario
          .calls()
          .filter((call) => call.args[0] === '--version')
          .map((call) => call.program)
      )
    ]
    await expect.poll(() => versionsAsked().sort()).toEqual(['claude', 'gh'])
    // A chat starts with `claude --bg`, and its terminal runs `claude attach <id>`.
    await newChat(page)
    await expect(terminalText(page)).toContainText('Attached to hecaton-')
    expect(scenario.sessions()).toMatchObject([{ cwd: base.path }])
    await app.close()
  } finally {
    base.cleanup()
    scenario.cleanup()
  }
})
