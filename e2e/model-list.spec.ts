import { expect, test, type Locator, type Page } from '@playwright/test'
import type { FakeScenario } from '../test/helpers/fakes'
import { launchApp } from './launch'
import { addProject, agentBar, newChat, setup } from './pair-setup'

// #164: the Model field's list offers every alias whenever it is opened, also
// when the field already holds one, in all three places the field is used.

const ALIASES = ['fable', 'opus', 'sonnet', 'haiku']

/** The list of aliases that is open; there is at most one. */
function aliasList(page: Page): Locator {
  return page.getByRole('listbox', { name: 'Aliases' })
}

/** The arrow at the right end of a Model field. */
function arrowOf(field: Locator): Locator {
  return field.locator('..').getByRole('button', { name: 'Show all aliases' })
}

// The window's own objects, as types only: evaluate callbacks run inside the window.
interface HitWindow {
  document: { elementFromPoint(x: number, y: number): unknown }
}
interface Drawn {
  getBoundingClientRect(): { left: number; top: number; width: number; height: number }
  contains(other: unknown): boolean
}

/**
 * Whether every option of the list is drawn on top of what is under it, and
 * not cut off: what is at its centre is the option itself.
 */
async function drawnOnTop(list: Locator): Promise<boolean[]> {
  return list.getByRole('option').evaluateAll((options) =>
    options.map((option) => {
      const { document } = globalThis as unknown as HitWindow
      const drawn = option as unknown as Drawn
      const box = drawn.getBoundingClientRect()
      return drawn.contains(
        document.elementFromPoint(box.left + box.width / 2, box.top + box.height / 2)
      )
    })
  )
}

/** The `claude --bg` calls that started a session, in order. */
function starts(scenario: FakeScenario): string[][] {
  return scenario
    .calls()
    .filter((call) => call.program === 'claude' && call.args[0] === '--bg')
    .map((call) => call.args)
}

test('offers every alias when the Model list is opened, in the agent bar, on an agent and in the settings', async () => {
  // One launch for all three places, and a chat started in between.
  test.setTimeout(90_000)
  const { base, work, scenario } = setup()
  try {
    const { app, page } = await launchApp({ scenario })
    await addProject(app, page, work)
    const bar = agentBar(page)
    const model = bar.getByLabel('Model')
    const list = aliasList(page)

    // A combobox, closed until it is opened.
    await expect(model).toHaveRole('combobox')
    await expect(model).toHaveAttribute('aria-expanded', 'false')
    await expect(list).toHaveCount(0)

    // The arrow opens the list: all four, the field keeps the focus. Choose opus.
    await arrowOf(model).click()
    await expect(model).toBeFocused()
    await expect(model).toHaveAttribute('aria-expanded', 'true')
    await expect(list.getByRole('option')).toHaveText(ALIASES)
    await expect(list.getByRole('option', { selected: true })).toHaveCount(0)
    await list.getByRole('option', { name: 'opus' }).click()
    await expect(model).toHaveValue('opus')
    await expect(list).toHaveCount(0)
    await expect(model).toHaveAttribute('aria-expanded', 'false')

    // With opus in the field, opening the list again offers all four, opus marked.
    await arrowOf(model).click()
    await expect(list.getByRole('option')).toHaveText(ALIASES)
    await expect(list.getByRole('option', { selected: true })).toHaveText('opus')
    const opusId = await list.getByRole('option', { name: 'opus' }).getAttribute('id')
    await expect(model).toHaveAttribute('aria-activedescendant', opusId ?? '')
    // It draws over the agents pane, below the agent bar, and nothing cuts it off.
    const barBox = await bar.boundingBox()
    const listBox = await list.boundingBox()
    expect((listBox?.y ?? 0) + (listBox?.height ?? 0)).toBeGreaterThan(
      (barBox?.y ?? 0) + (barBox?.height ?? 0)
    )
    expect(await drawnOnTop(list)).toEqual([true, true, true, true])
    // Choose sonnet.
    await list.getByRole('option', { name: 'sonnet' }).click()
    await expect(model).toHaveValue('sonnet')
    await expect(list).toHaveCount(0)

    // Typing narrows the list; clearing the field offers all four again.
    await model.fill('so')
    await expect(list.getByRole('option')).toHaveText(['sonnet'])
    await model.fill('')
    await expect(list.getByRole('option')).toHaveText(ALIASES)

    // The keyboard alone: Escape closes the list and keeps what is in the field,
    // Down opens it on the first alias and moves on, Enter picks.
    await model.press('Escape')
    await expect(list).toHaveCount(0)
    await expect(model).toHaveValue('')
    await model.press('ArrowDown')
    await expect(list.getByRole('option')).toHaveText(ALIASES)
    const fableId = await list.getByRole('option', { name: 'fable' }).getAttribute('id')
    await expect(model).toHaveAttribute('aria-activedescendant', fableId ?? '')
    await model.press('ArrowDown')
    await model.press('ArrowDown')
    const sonnetId = await list.getByRole('option', { name: 'sonnet' }).getAttribute('id')
    await expect(model).toHaveAttribute('aria-activedescendant', sonnetId ?? '')
    await model.press('Enter')
    await expect(model).toHaveValue('sonnet')
    await expect(list).toHaveCount(0)
    // Alt+Down opens it too, with sonnet in the field: all four.
    await model.press('Alt+ArrowDown')
    await expect(list.getByRole('option')).toHaveText(ALIASES)
    await expect(list.getByRole('option', { selected: true })).toHaveText('sonnet')
    // A click outside closes it: here on the empty middle of the agent bar.
    await bar.click({ position: { x: (barBox?.width ?? 0) / 2, y: 4 } })
    await expect(list).toHaveCount(0)

    // The chat starts on sonnet.
    await newChat(page)
    const pane = page.getByRole('region', { name: 'Agents' })
    const chat = pane.getByRole('button', { name: /^Chat 1/ })
    await expect(chat).toContainText('idle')
    const started = starts(scenario)
    expect(started).toHaveLength(1)
    const at = started[0]?.indexOf('--model') ?? -1
    expect(started[0]?.slice(at, at + 2)).toEqual(['--model', 'sonnet'])

    // Model and effort on the running chat: all four, sonnet marked.
    await chat.click()
    await pane.getByRole('button', { name: 'Model and effort', exact: true }).click()
    const changer = pane.getByRole('dialog', { name: 'Model and effort for Chat 1' })
    const changerModel = changer.getByLabel('Model')
    await expect(changerModel).toHaveValue('sonnet')
    await arrowOf(changerModel).click()
    await expect(list.getByRole('option')).toHaveText(ALIASES)
    await expect(list.getByRole('option', { selected: true })).toHaveText('sonnet')
    expect(await drawnOnTop(list)).toEqual([true, true, true, true])
    // Escape closes the list, not the form it is in.
    await changerModel.press('Escape')
    await expect(list).toHaveCount(0)
    await expect(changer).toBeVisible()
    await changer.getByRole('button', { name: 'Cancel' }).click()

    // A role's model in the settings: all four, drawn over the dialog.
    await page.getByRole('button', { name: 'Settings', exact: true }).click()
    const dialog = page.getByRole('dialog', { name: 'Project settings' })
    const reviewer = dialog.getByLabel('Model for Reviewer')
    await reviewer.fill('opus')
    // Typed in full, opus is the one alias it matches: nothing else to offer.
    await expect(list).toHaveCount(0)
    await arrowOf(reviewer).click()
    await expect(list.getByRole('option')).toHaveText(ALIASES)
    await expect(list.getByRole('option', { selected: true })).toHaveText('opus')
    expect(await drawnOnTop(list)).toEqual([true, true, true, true])
    await reviewer.press('Escape')
    // A full model name is still typed and saved (#39), and a bad one flagged.
    const worker = dialog.getByLabel('Model for Worker')
    await worker.fill('Opus 5')
    await expect(worker).toHaveAttribute('aria-invalid', 'true')
    await worker.fill('claude-opus-5-5')
    await expect(worker).not.toHaveAttribute('aria-invalid', 'true')
    await expect(list).toHaveCount(0)
    await dialog.getByRole('button', { name: 'Save' }).click()
    await expect(dialog).toHaveCount(0)
    await page.getByRole('button', { name: 'Settings', exact: true }).click()
    await expect(dialog.getByLabel('Model for Worker')).toHaveValue('claude-opus-5-5')
    await expect(dialog.getByLabel('Model for Reviewer')).toHaveValue('opus')
    await app.close()
  } finally {
    base.cleanup()
    scenario.cleanup()
  }
})
