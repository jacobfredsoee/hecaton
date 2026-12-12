import { expect, test, type Page } from '@playwright/test'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { createFakeScenario } from '../test/helpers/fakes'
import { tempFolder } from '../test/helpers/git'
import { launchApp } from './launch'
import { addProject } from './pair-setup'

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

// #115: a name of your own for a chat, kept by the app next to the session.
test('renames a chat, and keeps the name across a model change, a restart from Done and of the app, until it is removed', async () => {
  const base = tempFolder('hecaton-rename-')
  const scenario = createFakeScenario()
  try {
    const first = await launchApp({ scenario })
    await addProject(first.app, first.page, base.path)
    let page = first.page
    let pane = agentsPane(page)
    await pane.getByRole('button', { name: 'New agent' }).click()
    await pane.getByRole('menuitem', { name: /^Chat/ }).click()
    await expect(pane.getByRole('button', { name: /^Chat 1/ })).toContainText('idle')
    const [started] = scenario.sessions()

    // Rename: the current name, selected, in a text field. Enter saves.
    await pane.getByRole('button', { name: 'Rename', exact: true }).click()
    const field = pane.getByRole('textbox', { name: 'Name of Chat 1' })
    await expect(field).toHaveValue('Chat 1')
    expect(await allSelected(page, 'Name of Chat 1')).toBe(true)
    await field.fill('  Mirror figure  ')
    await field.press('Enter')
    let chat = pane.getByRole('button', { name: /^Mirror figure/ })
    await expect(chat).toContainText('idle')
    await expect(page.locator('.terminal-title')).toHaveText('Mirror figure')
    // The name stays in the app: the session keeps its own, and claude never hears of it.
    expect(scenario.sessions()).toMatchObject([{ id: started?.id, name: started?.name }])
    expect(
      scenario.calls().some((call) => call.args.some((arg) => arg.includes('Mirror figure')))
    ).toBe(false)

    // A double click on the name does the same. Escape cancels.
    await pane.getByText('Mirror figure', { exact: true }).dblclick()
    const again = pane.getByRole('textbox', { name: 'Name of Mirror figure' })
    await expect(again).toHaveValue('Mirror figure')
    await again.fill('Something else')
    await again.press('Escape')
    await expect(again).toHaveCount(0)
    await expect(chat).toBeVisible()

    // Clicking away without a change cancels too.
    await pane.getByText('Mirror figure', { exact: true }).dblclick()
    await expect(again).toBeVisible()
    await pane.getByRole('heading', { name: 'Agents' }).click()
    await expect(again).toHaveCount(0)
    await expect(chat).toBeVisible()

    // Restarted on another model: a new session, the same name.
    await chat.click()
    await pane.getByRole('button', { name: 'Model', exact: true }).click()
    const dialog = pane.getByRole('dialog', { name: 'Model for Mirror figure' })
    await dialog.getByLabel('Model').fill('sonnet')
    await dialog.getByRole('button', { name: 'Restart on this model' }).click()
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
      .getByRole('list', { name: 'Stopped agents' })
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
    chat = pane.getByRole('button', { name: /^Mirror figure/ })
    await expect(chat).toContainText('idle')

    // Saved empty, it is Chat 1 again.
    await chat.click()
    await pane.getByRole('button', { name: 'Rename', exact: true }).click()
    const emptied = pane.getByRole('textbox', { name: 'Name of Mirror figure' })
    await emptied.fill('')
    await emptied.press('Enter')
    await expect(pane.getByRole('button', { name: /^Chat 1/ })).toContainText('idle')

    // Named again, then removed: the name is forgotten with it.
    await pane
      .getByRole('list', { name: 'Agents', exact: true })
      .getByText('Chat 1', { exact: true })
      .dblclick()
    const named = pane.getByRole('textbox', { name: 'Name of Chat 1' })
    await named.fill('Short lived')
    await named.press('Enter')
    await expect(pane.getByRole('button', { name: /^Short lived/ })).toBeVisible()
    const projectId = JSON.parse(readFileSync(join(first.userDataDir, 'projects.json'), 'utf8'))
      .selectedProjectId as string
    const agentsFile = join(first.userDataDir, 'agents', `${projectId}.json`)
    expect(readFileSync(agentsFile, 'utf8')).toContain('Short lived')
    await pane.getByRole('button', { name: 'Stop', exact: true }).click()
    await pane
      .getByRole('dialog', { name: 'Stop Short lived' })
      .getByRole('button', { name: 'Stop' })
      .click()
    await pane.locator('details.agents-done summary').click()
    await pane
      .getByRole('list', { name: 'Stopped agents' })
      .getByRole('button', { name: 'Remove', exact: true })
      .click()
    await pane
      .getByRole('dialog', { name: 'Remove Short lived' })
      .getByRole('button', { name: 'Remove' })
      .click()
    await expect(pane.getByText('No agents yet.')).toBeVisible()
    expect(readFileSync(agentsFile, 'utf8')).not.toContain('Short lived')
    await second.app.close()
  } finally {
    base.cleanup()
    scenario.cleanup()
  }
})
