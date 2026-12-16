import { expect, test, type Page } from '@playwright/test'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { createFakeScenario, type FakeScenario } from '../test/helpers/fakes'
import { launchApp, type LaunchedApp } from './launch'
import { addProject, newChat } from './pair-setup'
import { tempFolder } from '../test/helpers/git'

// #115: a name of your own for a chat, kept by the app next to the session.

function agentsPane(page: Page) {
  return page.getByRole('region', { name: 'Agents' })
}

/** Whether the whole text of a field is selected, so typing replaces it. */
async function allSelected(page: Page, label: string): Promise<boolean> {
  return agentsPane(page)
    .getByRole('textbox', { name: label })
    .evaluate((element) => {
      // The e2e tests are typed without the DOM: only what is read here.
      const input = element as unknown as {
        selectionStart: number | null
        selectionEnd: number | null
        value: string
      }
      return input.selectionStart === 0 && input.selectionEnd === input.value.length
    })
}

/**
 * Launches the app on a new project and starts Chat 1 in it, selected. A
 * test that restarts the app passes a data folder of its own (#333).
 */
async function withChat(
  folder: string,
  scenario: FakeScenario,
  userDataDir?: string
): Promise<LaunchedApp> {
  const launched = await launchApp({ scenario, userDataDir })
  await addProject(launched.app, launched.page, folder)
  await newChat(launched.page)
  await expect(agentsPane(launched.page).getByRole('button', { name: /^Chat 1/ })).toContainText(
    'idle'
  )
  return launched
}

/** Gives the selected chat a name with Rename and Enter. */
async function rename(page: Page, from: string, to: string): Promise<void> {
  const pane = agentsPane(page)
  await pane.getByRole('button', { name: 'Rename', exact: true }).click()
  const field = pane.getByRole('textbox', { name: `Name of ${from}` })
  await field.fill(to)
  await field.press('Enter')
}

test('renames a chat with Rename or a double click, cancels with Escape, and goes back to Chat 1 when empty', async () => {
  // Many steps, each a click: CI runners are slow at clicks.
  test.setTimeout(90_000)
  const base = tempFolder('hecaton-rename-')
  const scenario = createFakeScenario()
  try {
    const { app, page } = await withChat(base.path, scenario)
    const pane = agentsPane(page)
    const [started] = scenario.sessions()

    // Rename: the current name, selected, in a text field. Enter saves.
    await pane.getByRole('button', { name: 'Rename', exact: true }).click()
    const field = pane.getByRole('textbox', { name: 'Name of Chat 1' })
    await expect(field).toHaveValue('Chat 1')
    expect(await allSelected(page, 'Name of Chat 1')).toBe(true)
    await field.fill('  Mirror figure  ')
    await field.press('Enter')
    const chat = pane.getByRole('button', { name: /^Mirror figure/ })
    await expect(chat).toContainText('idle')
    await expect(page.locator('.terminal-title')).toHaveText('Mirror figure')
    // The name stays in the app: the session keeps its own, and claude never hears of it.
    expect(scenario.sessions()).toMatchObject([{ id: started?.id, name: started?.name }])
    expect(
      scenario.calls().some((call) => call.args.some((arg) => arg.includes('Mirror figure')))
    ).toBe(false)

    // A double click on the name does the same. Escape cancels.
    const name = pane.getByText('Mirror figure', { exact: true })
    const again = pane.getByRole('textbox', { name: 'Name of Mirror figure' })
    await name.dblclick()
    await expect(again).toHaveValue('Mirror figure')
    await again.fill('Something else')
    await again.press('Escape')
    await expect(again).toHaveCount(0)
    await expect(chat).toBeVisible()

    // Clicking away without a change cancels too; after a change, it saves.
    const away = pane.getByRole('heading', { name: 'Agents' })
    await name.dblclick()
    await expect(again).toBeVisible()
    await away.click()
    await expect(again).toHaveCount(0)
    await expect(chat).toBeVisible()
    await name.dblclick()
    await again.fill('Mirror figure, take two')
    await away.click()
    await expect(pane.getByRole('button', { name: /^Mirror figure, take two/ })).toBeVisible()

    // Saved empty, it is Chat 1 again.
    await rename(page, 'Mirror figure, take two', '')
    await expect(pane.getByRole('button', { name: /^Chat 1/ })).toContainText('idle')
    await expect(page.locator('.terminal-title')).toHaveText('Chat 1')
    await app.close()
  } finally {
    base.cleanup()
    scenario.cleanup()
  }
})

test('keeps the name across a model change, a restart from Done and of the app, and forgets it on Remove', async () => {
  // Two launches, a model change, a stop and a restart: CI runners are slow at clicks.
  test.setTimeout(90_000)
  const base = tempFolder('hecaton-rename-kept-')
  const scenario = createFakeScenario()
  // The restart reuses the data folder, so it is the test's own (#333).
  const data = tempFolder('hecaton-e2e-')
  try {
    const first = await withChat(base.path, scenario, data.path)
    let page = first.page
    let pane = agentsPane(page)
    const [started] = scenario.sessions()
    await rename(page, 'Chat 1', 'Mirror figure')
    const chat = pane.getByRole('button', { name: /^Mirror figure/ })
    await expect(chat).toContainText('idle')

    // Restarted on another model: a new session, the same name.
    await pane.getByRole('button', { name: 'Model and effort', exact: true }).click()
    const dialog = pane.getByRole('dialog', { name: 'Model and effort for Mirror figure' })
    await dialog.getByLabel('Model').fill('sonnet')
    await dialog.getByRole('button', { name: 'Restart', exact: true }).click()
    // The old session is removed once the new one runs.
    await expect
      .poll(() => scenario.sessions().map(({ name, model }) => ({ name, model })))
      .toEqual([{ name: started?.name, model: 'sonnet' }])
    expect(scenario.sessions()[0]?.id).not.toBe(started?.id)
    await expect(chat).toContainText('idle')

    // Stopped, and restarted from Done.
    await pane.getByRole('button', { name: 'Stop', exact: true }).click()
    await pane
      .getByRole('dialog', { name: 'Stop Mirror figure' })
      .getByRole('button', { name: 'Stop' })
      .click()
    await expect(
      page.getByText('Mirror figure is stopped. Its conversation is kept.')
    ).toBeVisible()
    await pane.locator('details.agents-done summary').click()
    await pane
      .getByRole('list', { name: 'Done' })
      .getByRole('button', { name: 'Restart Mirror figure' })
      .click()
    await expect(
      pane.getByRole('list', { name: 'Agents', exact: true }).getByRole('button', {
        name: /^Mirror figure/
      })
    ).toContainText('idle')
    await first.app.close()

    // The app starts again: the name is still there.
    const second = await launchApp({ scenario, userDataDir: first.userDataDir })
    page = second.page
    pane = agentsPane(page)
    const kept = pane.getByRole('button', { name: /^Mirror figure/ })
    await expect(kept).toContainText('idle')
    const projectId = JSON.parse(readFileSync(join(first.userDataDir, 'projects.json'), 'utf8'))
      .selectedProjectId as string
    const agentsFile = join(first.userDataDir, 'agents', `${projectId}.json`)
    expect(readFileSync(agentsFile, 'utf8')).toContain('Mirror figure')

    // Removed: the name is forgotten with it.
    await kept.click()
    await pane.getByRole('button', { name: 'Stop', exact: true }).click()
    await pane
      .getByRole('dialog', { name: 'Stop Mirror figure' })
      .getByRole('button', { name: 'Stop' })
      .click()
    await pane.locator('details.agents-done summary').click()
    await pane
      .getByRole('list', { name: 'Done' })
      .getByRole('button', { name: 'Remove', exact: true })
      .click()
    await pane
      .getByRole('dialog', { name: 'Remove Mirror figure' })
      .getByRole('button', { name: 'Remove' })
      .click()
    await expect(pane.getByText('No agents yet.')).toBeVisible()
    expect(readFileSync(agentsFile, 'utf8')).not.toContain('Mirror figure')
    await second.app.close()
  } finally {
    base.cleanup()
    scenario.cleanup()
    data.cleanup()
  }
})
