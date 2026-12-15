import { expect, test, type Locator, type Page } from '@playwright/test'
import type { FakeScenario } from '../test/helpers/fakes'
import { launchApp } from './launch'
import { addProject, agentBar, barColumn, newChat, setup } from './pair-setup'

// #164: the Model field's list offers every alias whenever it is opened, also
// when the field already holds one, in all three places the field is used.
// #169: its first entry is the default, with the field's placeholder as its
// text, and picking it empties the field.

const ALIASES = ['fable', 'opus', 'sonnet', 'haiku']
/** The agent bar's list: "Default model" first, as its placeholder says (#165). */
const BAR = ['Default model', ...ALIASES]
/** The list in Model and effort, and for a role with no model in its file. */
const ELSEWHERE = ['Default', ...ALIASES]
const ON_TOP = BAR.map(() => true)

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

test('offers the default and every alias when the Model list is opened, in the agent bar, on an agent and in the settings', async () => {
  // One launch for all three places, and a chat started in between.
  test.setTimeout(90_000)
  const { base, work, scenario } = setup()
  try {
    const { app, page } = await launchApp({ scenario })
    await addProject(app, page, work)
    const bar = agentBar(page)
    const model = barColumn(page, 'Generalist').getByLabel('Model')
    const list = aliasList(page)

    // A combobox, closed until it is opened.
    await expect(model).toHaveRole('combobox')
    await expect(model).toHaveAttribute('aria-expanded', 'false')
    await expect(list).toHaveCount(0)

    // The arrow opens the list: the default, then all four, the field keeps the
    // focus. The field is empty, so the default is the current one. Choose opus.
    await arrowOf(model).click()
    await expect(model).toBeFocused()
    await expect(model).toHaveAttribute('aria-expanded', 'true')
    await expect(list.getByRole('option')).toHaveText(BAR)
    await expect(list.getByRole('option', { selected: true })).toHaveText('Default model')
    await list.getByRole('option', { name: 'opus' }).click()
    await expect(model).toHaveValue('opus')
    await expect(list).toHaveCount(0)
    await expect(model).toHaveAttribute('aria-expanded', 'false')

    // With opus in the field, opening the list again offers the default and all
    // four, opus marked.
    await arrowOf(model).click()
    await expect(list.getByRole('option')).toHaveText(BAR)
    await expect(list.getByRole('option', { selected: true })).toHaveText('opus')
    const opusId = await list.getByRole('option', { name: 'opus' }).getAttribute('id')
    await expect(model).toHaveAttribute('aria-activedescendant', opusId ?? '')
    // It draws over the agents pane, below the agent bar, and nothing cuts it off.
    const barBox = await bar.boundingBox()
    const listBox = await list.boundingBox()
    expect((listBox?.y ?? 0) + (listBox?.height ?? 0)).toBeGreaterThan(
      (barBox?.y ?? 0) + (barBox?.height ?? 0)
    )
    expect(await drawnOnTop(list)).toEqual(ON_TOP)
    // Choose sonnet.
    await list.getByRole('option', { name: 'sonnet' }).click()
    await expect(model).toHaveValue('sonnet')
    await expect(list).toHaveCount(0)

    // Typing narrows the list, the default too; clearing the field offers them
    // all again.
    await model.fill('so')
    await expect(list.getByRole('option')).toHaveText(['sonnet'])
    await model.fill('def')
    await expect(list.getByRole('option')).toHaveText(['Default model'])
    await model.fill('')
    await expect(list.getByRole('option')).toHaveText(BAR)
    await expect(list.getByRole('option', { selected: true })).toHaveText('Default model')

    // The keyboard alone: Escape closes the list and keeps what is in the field,
    // Down opens it on the current entry, the default for an empty field, and
    // moves on, Enter picks.
    await model.press('Escape')
    await expect(list).toHaveCount(0)
    await expect(model).toHaveValue('')
    await model.press('ArrowDown')
    await expect(list.getByRole('option')).toHaveText(BAR)
    const defaultId = await list.getByRole('option', { name: 'Default model' }).getAttribute('id')
    await expect(model).toHaveAttribute('aria-activedescendant', defaultId ?? '')
    await model.press('ArrowDown')
    const fableId = await list.getByRole('option', { name: 'fable' }).getAttribute('id')
    await expect(model).toHaveAttribute('aria-activedescendant', fableId ?? '')
    await model.press('ArrowDown')
    await model.press('ArrowDown')
    const sonnetId = await list.getByRole('option', { name: 'sonnet' }).getAttribute('id')
    await expect(model).toHaveAttribute('aria-activedescendant', sonnetId ?? '')
    await model.press('Enter')
    await expect(model).toHaveValue('sonnet')
    await expect(list).toHaveCount(0)
    // Alt+Down opens it too, with sonnet in the field: the default and all four.
    await model.press('Alt+ArrowDown')
    await expect(list.getByRole('option')).toHaveText(BAR)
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

    // Back to the default (#169): its entry empties the field, which then says
    // "Default model", and the next chat starts with no model.
    await arrowOf(model).click()
    await expect(list.getByRole('option')).toHaveText(BAR)
    await expect(list.getByRole('option', { selected: true })).toHaveText('sonnet')
    await list.getByRole('option', { name: 'Default model' }).click()
    await expect(list).toHaveCount(0)
    await expect(model).toHaveValue('')
    await expect(model).toHaveAttribute('placeholder', 'Default model')
    await newChat(page)
    await expect(pane.getByRole('button', { name: /^Chat 2/ })).toContainText('idle')
    const next = starts(scenario)
    expect(next).toHaveLength(2)
    expect(next[1]).not.toContain('--model')
    // Opened again on the empty field, the default is the current one.
    await arrowOf(model).click()
    await expect(list.getByRole('option', { selected: true })).toHaveText('Default model')
    await model.press('Escape')
    await expect(list).toHaveCount(0)

    // Model and effort on the running chat: the default, which says "Default"
    // as its field does, and all four, sonnet marked.
    await chat.click()
    await pane.getByRole('button', { name: 'Model and effort', exact: true }).click()
    const changer = pane.getByRole('dialog', { name: 'Model and effort for Chat 1' })
    const changerModel = changer.getByLabel('Model')
    await expect(changerModel).toHaveValue('sonnet')
    await arrowOf(changerModel).click()
    await expect(list.getByRole('option')).toHaveText(ELSEWHERE)
    await expect(list.getByRole('option', { selected: true })).toHaveText('sonnet')
    expect(await drawnOnTop(list)).toEqual(ON_TOP)
    // Escape closes the list, not the form it is in.
    await changerModel.press('Escape')
    await expect(list).toHaveCount(0)
    await expect(changer).toBeVisible()
    await changer.getByRole('button', { name: 'Cancel' }).click()

    // A role's model in the settings: the default, with its field's placeholder
    // as its text, and all four, drawn over the dialog.
    await page.getByRole('button', { name: 'Settings', exact: true }).click()
    const dialog = page.getByRole('dialog', { name: 'Project settings' })
    const reviewer = dialog.getByLabel('Model for Reviewer')
    await expect(reviewer).toHaveAttribute('placeholder', 'Default')
    await arrowOf(reviewer).click()
    await expect(list.getByRole('option')).toHaveText(ELSEWHERE)
    await expect(list.getByRole('option', { selected: true })).toHaveText('Default')
    await reviewer.press('Escape')
    await reviewer.fill('opus')
    // Typed in full, opus is the one alias it matches: nothing else to offer.
    await expect(list).toHaveCount(0)
    await arrowOf(reviewer).click()
    await expect(list.getByRole('option')).toHaveText(ELSEWHERE)
    await expect(list.getByRole('option', { selected: true })).toHaveText('opus')
    expect(await drawnOnTop(list)).toEqual(ON_TOP)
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
