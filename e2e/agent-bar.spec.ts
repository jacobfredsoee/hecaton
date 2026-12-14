import { expect, test, type Locator, type Page } from '@playwright/test'
import { readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { AGENT_TYPES } from '../src/shared/agent-types'
import { EMBLEMS } from '../src/shared/emblems'
import { createFakeScenario, type FakeScenario } from '../test/helpers/fakes'
import { tempFolder } from '../test/helpers/git'
import { launchApp } from './launch'
import {
  addProject,
  agentBar,
  effortArrow,
  fieldShape,
  modelArrow,
  optionColours,
  textEdges,
  textOverflow,
  variableColour
} from './pair-setup'

// #113: the agent bar under the project tabs, and its general-purpose icon.

/** The side of the icon's square, and the width of its column (#165). */
const ICON_SIZE = 104

// The window's own objects, as types only: evaluate callbacks run inside the window.
interface FieldWindow {
  getComputedStyle(
    element: unknown,
    pseudo?: string
  ): {
    color: string
    fontWeight: string
    fontSize: string
    fontFamily: string
    paddingLeft: string
    paddingRight: string
  }
  document: {
    elementFromPoint(x: number, y: number): unknown
    createElement(tag: 'canvas'): {
      getContext(kind: '2d'): { font: string; measureText(text: string): { width: number } }
    }
  }
}

function agentsPane(page: Page) {
  return page.getByRole('region', { name: 'Agents' })
}

function visibleTerminal(page: Page) {
  return page.locator('[data-terminal-id]:visible .xterm-rows')
}

async function boxOf(
  locator: Locator
): Promise<{ x: number; y: number; width: number; height: number }> {
  const box = await locator.boundingBox()
  if (!box) throw new Error('Not on screen')
  return box
}

/**
 * How much wider an input's placeholder is than the room it has in the input,
 * in pixels: 0 or less when it fits without being cut (#165).
 */
async function placeholderOverflow(locator: Locator): Promise<number> {
  return locator.evaluate((element) => {
    const window = globalThis as unknown as FieldWindow
    const style = window.getComputedStyle(element)
    const context = window.document.createElement('canvas').getContext('2d')
    context.font = `${style.fontWeight} ${style.fontSize} ${style.fontFamily}`
    const { clientWidth, placeholder } = element as { clientWidth: number; placeholder: string }
    const room = clientWidth - parseFloat(style.paddingLeft) - parseFloat(style.paddingRight)
    return context.measureText(placeholder).width - room
  })
}

/**
 * How much wider a select would be at the width its widest choice and its
 * arrow need, in pixels: 0 or less when every choice fits without being cut
 * (#165).
 */
async function selectOverflow(locator: Locator): Promise<number> {
  return locator.evaluate((element) => {
    const select = element as unknown as { style: { width: string }; offsetWidth: number }
    const width = select.offsetWidth
    select.style.width = 'max-content'
    const needed = select.offsetWidth
    select.style.width = ''
    return needed - width
  })
}

/** The `claude --bg` calls that started a session, in order. */
function starts(scenario: FakeScenario): string[][] {
  return scenario
    .calls()
    .filter((call) => call.program === 'claude' && call.args[0] === '--bg')
    .map((call) => call.args)
}

function option(args: string[] | undefined, name: string): string[] {
  const at = args?.indexOf(name) ?? -1
  return at === -1 ? [] : (args?.slice(at, at + 2) ?? [])
}

/** The agent bar's choices as kept in projects.json. */
function storedChoices(userDataDir: string): unknown {
  try {
    const registry = JSON.parse(readFileSync(join(userDataDir, 'projects.json'), 'utf8'))
    return registry.projects[0]?.agentChoices
  } catch {
    return undefined
  }
}

test('starts a chat with one click, on the model and effort chosen under the icon, kept across a restart', async () => {
  // Two launches and three chats: CI runners are slow at clicks.
  test.setTimeout(90_000)
  const base = tempFolder('hecaton-bar-')
  const scenario = createFakeScenario()
  // What Claude Code pipes to the status line. The fake names the model and
  // the effort it was started with, as Claude Code does, and this otherwise.
  writeFileSync(
    join(scenario.dir, 'claude-statusline.json'),
    JSON.stringify({ model: { id: 'claude-sonnet-5-5', display_name: 'Sonnet 5.5' } })
  )
  try {
    const first = await launchApp({ scenario })
    const { app, page } = first
    const bar = agentBar(page)
    const icon = bar.getByRole('button', { name: 'Generalist' })
    const model = bar.getByLabel('Model')
    const effort = bar.getByLabel('Effort')

    // No project: the icon and its choices are there, and disabled.
    await expect(icon).toBeDisabled()
    await expect(model).toBeDisabled()
    await expect(effort).toBeDisabled()
    const muted = await variableColour(page, '--text-muted')
    const normal = await variableColour(page, '--text')
    await expect(effort).toHaveCSS('color', muted)
    // #154: the tooltip says what it starts.
    await expect(icon).toHaveAttribute(
      'title',
      'Generalist\nStarts a chat with no role.\nStarts on the model and effort chosen below.'
    )

    // #165: the icon is a square of 104 px, and the Model and Effort fields
    // under it, with no labels, are as wide as it: one column of one width,
    // with their left and right edges in line.
    await expect(bar.locator('label')).toHaveCount(0)
    const iconBox = await boxOf(icon)
    const [modelBox, effortBox] = await Promise.all([boxOf(model), boxOf(effort)])
    expect(iconBox.width).toBeCloseTo(iconBox.height, 0)
    expect(iconBox.height).toBeCloseTo(ICON_SIZE, 0)
    for (const field of [modelBox, effortBox]) {
      expect(field.x).toBeCloseTo(iconBox.x, 0)
      expect(field.x + field.width).toBeCloseTo(iconBox.x + iconBox.width, 0)
    }
    // Each field is still named, for a screen reader and in its tooltip.
    await expect(model).toHaveAccessibleName('Model')
    await expect(model).toHaveAttribute('title', 'Model')
    await expect(effort).toHaveAccessibleName('Effort')
    await expect(effort).toHaveAttribute('title', 'Effort')

    // #154: its drawing is square too, centred in it, with one picture and no
    // arms or hands.
    const drawing = await boxOf(icon.locator('svg'))
    expect(drawing.width).toBeCloseTo(drawing.height, 0)
    expect(drawing.x + drawing.width / 2).toBeCloseTo(iconBox.x + iconBox.width / 2, 0)
    await expect(icon.locator('svg path')).toHaveCount(
      EMBLEMS[AGENT_TYPES[0].emblem].large.charge.length
    )
    await expect(icon.locator('svg line, svg circle')).toHaveCount(0)

    // #141: the type's name is written under the emblem, inside the button,
    // and the button is tall enough for both. It is the button's name too.
    await expect(icon).toHaveAccessibleName('Generalist')
    const name = icon.getByText('Generalist', { exact: true })
    await expect(name).toBeVisible()
    const nameBox = await boxOf(name)
    expect(nameBox.y).toBeGreaterThanOrEqual(drawing.y + drawing.height - 0.5)
    expect(nameBox.x).toBeGreaterThanOrEqual(iconBox.x)
    expect(nameBox.x + nameBox.width).toBeLessThanOrEqual(iconBox.x + iconBox.width)
    expect(nameBox.y + nameBox.height).toBeLessThanOrEqual(iconBox.y + iconBox.height)
    expect(iconBox.height).toBeGreaterThanOrEqual(drawing.height + nameBox.height)
    // #154: on one line at 11 px, and not cut.
    await expect(name).toHaveCSS('font-size', '11px')
    await expect(name).toHaveCSS('white-space', 'nowrap')
    expect(await textOverflow(name)).toBeLessThanOrEqual(0)
    // #165: room inside the square. The drawing is at least 8 px below its
    // top, 4 px above the name, and the name's own text is at least 8 px from
    // its left and right edges.
    expect(drawing.y - iconBox.y).toBeGreaterThanOrEqual(8)
    expect(nameBox.y - (drawing.y + drawing.height)).toBeCloseTo(4, 0)
    const nameText = await textEdges(name)
    expect(nameText.left - iconBox.x).toBeGreaterThanOrEqual(8)
    expect(iconBox.x + iconBox.width - nameText.right).toBeGreaterThanOrEqual(8)

    // #141: room in the column, on a 4 px grid. 8 px from the icon to the
    // Model field, 4 px from it to the Effort field, and the fields keep their
    // 18 px.
    expect(modelBox.y - (iconBox.y + iconBox.height)).toBeCloseTo(8, 0)
    expect(effortBox.y - (modelBox.y + modelBox.height)).toBeCloseTo(4, 0)
    expect(modelBox.height).toBeCloseTo(18, 0)
    expect(effortBox.height).toBeCloseTo(18, 0)
    // The bar's padding: 8 px above the icon, 12 px left of its column.
    const barBox = await boxOf(bar)
    expect(iconBox.y - barBox.y).toBeCloseTo(8, 0)
    expect(iconBox.x - barBox.x).toBeCloseTo(12, 0)

    // A new project starts on Default and Default. With no labels, the
    // fields say what they are: "Default model" and "Default effort" (#165).
    await addProject(app, page, base.path)
    await expect(icon).toBeEnabled()
    await expect(model).toHaveValue('')
    await expect(model).toHaveAttribute('placeholder', 'Default model')
    await expect(effort).toHaveValue('')
    await expect(effort.locator('option:checked')).toHaveText('Default effort')
    // The placeholder is muted text, which reaches 4.5:1 on the field's
    // background in light and dark (palette.test.ts).
    expect(
      await model.evaluate(
        (element) =>
          (globalThis as unknown as FieldWindow).getComputedStyle(element, '::placeholder').color
      )
    ).toBe(muted)
    // #179: the Effort field looks like the Model field next to it. Its
    // default is muted too. Without the system's look its text starts where
    // the Model field's does, and it has the Model field's arrow: the same
    // size and colour, as far from the right edge, with as much room kept for
    // it on the right.
    await expect(effort).toHaveCSS('color', muted)
    await expect(effort).toHaveCSS('appearance', 'none')
    const effortShape = await fieldShape(effort, effortArrow(effort))
    expect(effortShape).toEqual(await fieldShape(model, modelArrow(model)))
    expect(effortShape.arrow.colour).toBe(muted)
    // The open list's choices keep the normal text colour.
    expect(await optionColours(effort)).toEqual(Array(6).fill(normal))
    // The arrow is only drawn: a click on it reaches the field, which opens
    // its list. Over it, it is normal text, as the Model field's arrow is.
    const arrow = await boxOf(effortArrow(effort).locator('svg'))
    const arrowMiddle = [arrow.x + arrow.width / 2, arrow.y + arrow.height / 2] as const
    expect(
      await effort.evaluate(
        (element, [x, y]) =>
          (globalThis as unknown as FieldWindow).document.elementFromPoint(x, y) === element,
        arrowMiddle
      )
    ).toBe(true)
    await page.mouse.move(...arrowMiddle)
    await expect(effortArrow(effort)).toHaveCSS('color', normal)
    await page.mouse.move(0, 0)
    await expect(effortArrow(effort)).toHaveCSS('color', muted)
    // Both fit in the column, the select with its arrow, and are not cut. The
    // bar is drawn for macOS's font; CI runs on Linux, in a wider font.
    if (process.platform === 'darwin') {
      expect(await placeholderOverflow(model)).toBeLessThanOrEqual(0)
      expect(await selectOverflow(effort)).toBeLessThanOrEqual(0)
    }
    // Claude Code's five effort levels, after Default.
    await expect(effort.locator('option')).toHaveText([
      'Default effort',
      'low',
      'medium',
      'high',
      'xhigh',
      'max'
    ])

    // One click: a chat, listed as Chat 1, selected, its terminal shown. On
    // Default and Default it gets neither --model nor --effort.
    const pane = agentsPane(page)
    await icon.click()
    const chat1 = pane.getByRole('button', { name: /^Chat 1/ })
    await expect(chat1).toContainText('idle')
    await expect(chat1).toHaveAttribute('data-selected', 'true')
    await expect(visibleTerminal(page)).toContainText('Attached to hecaton-')
    expect(scenario.sessions()).toMatchObject([{ cwd: base.path, model: null, effort: null }])
    expect(starts(scenario)).toHaveLength(1)
    expect(starts(scenario)[0]).not.toContain('--model')
    expect(starts(scenario)[0]).not.toContain('--effort')
    await expect(pane.getByLabel('Type and model of Chat 1')).toHaveText(
      'Generalist · Sonnet 5.5',
      { timeout: 20_000 }
    )

    // Choosing a model and an effort starts nothing. It is kept for the project.
    await model.fill('opus')
    await effort.selectOption('high')
    // A chosen level is normal text, as a typed model is (#179).
    await expect(effort).toHaveCSS('color', normal)
    await expect
      .poll(() => storedChoices(first.userDataDir))
      .toEqual({ general: { model: 'opus', effort: 'high' } })
    expect(starts(scenario)).toHaveLength(1)

    // A double click starts one chat, on what was chosen.
    await icon.dblclick()
    const chat2 = pane.getByRole('button', { name: /^Chat 2/ })
    await expect(chat2).toContainText('idle')
    await expect(chat2).toHaveAttribute('data-selected', 'true')
    await expect(chat1).toHaveAttribute('data-selected', 'false')
    // Its model line shows what it runs; by then a second start would have run.
    await expect(pane.getByLabel('Type and model of Chat 2')).toHaveText(
      'Generalist · Opus 5.5, high effort',
      {
        timeout: 20_000
      }
    )
    expect(starts(scenario)).toHaveLength(2)
    expect(option(starts(scenario)[1], '--model')).toEqual(['--model', 'opus'])
    expect(option(starts(scenario)[1], '--effort')).toEqual(['--effort', 'high'])
    await expect(pane.getByRole('button', { name: /^Chat 3/ })).toHaveCount(0)
    await expect(icon).not.toHaveAttribute('aria-busy', 'true')
    await app.close()

    // After a restart, the same choices are under the icon.
    const second = await launchApp({ scenario, userDataDir: first.userDataDir })
    const again = agentBar(second.page)
    await expect(again.getByLabel('Model')).toHaveValue('opus')
    await expect(again.getByLabel('Effort')).toHaveValue('high')
    await expect(again.getByLabel('Effort')).toHaveCSS('color', normal)
    // Back on Default, and that is kept too. It is muted again (#179).
    await again.getByLabel('Model').fill('')
    await again.getByLabel('Effort').selectOption('')
    await expect(again.getByLabel('Effort')).toHaveCSS('color', muted)
    await expect.poll(() => storedChoices(first.userDataDir)).toEqual({})
    expect(starts(scenario)).toHaveLength(2)
    await second.app.close()
  } finally {
    base.cleanup()
    scenario.cleanup()
  }
})

test('asks to trust a new folder in a terminal, then starts the chat on the choice under the icon', async () => {
  const base = tempFolder('hecaton-bar-trust-')
  const scenario = createFakeScenario()
  scenario.untrust(base.path)
  try {
    const { app, page } = await launchApp({ scenario })
    await addProject(app, page, base.path)
    const bar = agentBar(page)
    const pane = agentsPane(page)

    await bar.getByLabel('Effort').selectOption('high')
    await bar.getByRole('button', { name: 'Generalist' }).click()
    const trust = pane.getByRole('button', { name: /Trust this folder/ })
    await expect(trust).toHaveAttribute('data-selected', 'true')
    await expect(visibleTerminal(page)).toContainText('Do you trust the files in')

    await page.locator('[data-terminal-id]:visible').click()
    await page.keyboard.type('yes')
    await page.keyboard.press('Enter')
    await expect(visibleTerminal(page)).toContainText('Folder trusted.')

    await pane.getByRole('button', { name: 'Start chat' }).click()
    const chat = pane.getByRole('button', { name: /^Chat 1/ })
    await expect(chat).toHaveAttribute('data-selected', 'true')
    await expect(trust).toHaveCount(0)
    const started = starts(scenario).at(-1)
    expect(option(started, '--effort')).toEqual(['--effort', 'high'])
    expect(started).not.toContain('--model')
    await app.close()
  } finally {
    base.cleanup()
    scenario.cleanup()
  }
})

test('shows a failed start in the agents pane', async () => {
  const base = tempFolder('hecaton-bar-fail-')
  const scenario = createFakeScenario({
    claude: [{ argsPrefix: ['--bg'], stderr: 'Not logged in. Run claude login.\n', exitCode: 1 }]
  })
  try {
    const { app, page } = await launchApp({ scenario })
    await addProject(app, page, base.path)
    const bar = agentBar(page)
    const pane = agentsPane(page)

    // A model that is not one is said there too, and nothing starts.
    await bar.getByLabel('Model').fill('Opus 5')
    await expect(bar.getByLabel('Model')).toHaveAttribute('aria-invalid', 'true')
    await bar.getByRole('button', { name: 'Generalist' }).click()
    await expect(pane.getByRole('alert')).toContainText('"Opus 5" is not a model.')
    expect(starts(scenario)).toEqual([])

    await bar.getByLabel('Model').fill('')
    await bar.getByRole('button', { name: 'Generalist' }).click()
    await expect(pane.getByRole('alert')).toContainText('Not logged in. Run claude login.')
    expect(starts(scenario)).toHaveLength(1)
    await expect(pane.getByRole('button', { name: /^Chat/ })).toHaveCount(0)
    await app.close()
  } finally {
    base.cleanup()
    scenario.cleanup()
  }
})
