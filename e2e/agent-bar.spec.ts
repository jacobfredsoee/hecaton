import { expect, test, type Locator, type Page } from '@playwright/test'
import { mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { basename, join } from 'node:path'
import { AGENT_TYPES, ROLE_CHOICE_EMPTY, ROLE_STARTS_ON } from '../src/shared/agent-types'
import { EMBLEMS } from '../src/shared/emblems'
import { createFakeScenario, flagValue } from '../test/helpers/fakes'
import { tempFolder } from '../test/helpers/git'
import { computedColour } from './colours'
import { launchApp } from './launch'
import {
  addProject,
  agentBar,
  agentsPane,
  barColumn,
  beforeNaming,
  boxOf,
  columnNames,
  effortArrow,
  fieldShape,
  keepAwakeToggle,
  modelArrow,
  openSettings,
  optionColours,
  saveSettings,
  setup,
  terminalText,
  textEdges,
  textOverflow,
  typeLine,
  within
} from './pair-setup'

// #113: the agent bar under the project tabs, and its general-purpose icon.
// #201: the roles the project has on, after it (at the end of this file).
// #610: the custom roles after the built-in ones, behind a line.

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

function option(args: string[] | undefined, name: string): string[] {
  const value = flagValue(args, name)
  return value === undefined ? [] : [name, value]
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
  // The restart reuses the data folder, so it is the test's own (#333).
  const data = tempFolder('hecaton-e2e-')
  // What Claude Code pipes to the status line. The fake names the model and
  // the effort it was started with, as Claude Code does, and this otherwise.
  scenario.statusLine({ model: { id: 'claude-sonnet-5-5', display_name: 'Sonnet 5.5' } })
  try {
    const first = await launchApp({ scenario, userDataDir: data.path })
    const { app, page } = first
    const bar = agentBar(page)
    const icon = bar.getByRole('button', { name: 'Generalist' })
    // A new project has the worker and the reviewer in the bar too (#201).
    const generalist = barColumn(page, 'Generalist')
    const model = generalist.getByLabel('Model')
    const effort = generalist.getByLabel('Effort')

    // No project: the icon and its choices are there, and disabled.
    await expect(icon).toBeDisabled()
    await expect(model).toBeDisabled()
    await expect(effort).toBeDisabled()
    const muted = await computedColour(page, '--text-muted')
    const normal = await computedColour(page, '--text')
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
    await expect(terminalText(page)).toContainText('Attached to hecaton-')
    expect(scenario.sessions()).toMatchObject([{ cwd: base.path, model: null, effort: null }])
    expect(scenario.starts()).toHaveLength(1)
    expect(scenario.starts()[0]).not.toContain('--model')
    expect(scenario.starts()[0]).not.toContain('--effort')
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
    expect(scenario.starts()).toHaveLength(1)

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
    expect(scenario.starts()).toHaveLength(2)
    expect(option(scenario.starts()[1], '--model')).toEqual(['--model', 'opus'])
    expect(option(scenario.starts()[1], '--effort')).toEqual(['--effort', 'high'])
    await expect(pane.getByRole('button', { name: /^Chat 3/ })).toHaveCount(0)
    await expect(icon).not.toHaveAttribute('aria-busy', 'true')
    await app.close()

    // After a restart, the same choices are under the icon.
    const second = await launchApp({ scenario, userDataDir: first.userDataDir })
    const again = barColumn(second.page, 'Generalist')
    await expect(again.getByLabel('Model')).toHaveValue('opus')
    await expect(again.getByLabel('Effort')).toHaveValue('high')
    await expect(again.getByLabel('Effort')).toHaveCSS('color', normal)
    // Back on Default, and that is kept too. It is muted again (#179).
    await again.getByLabel('Model').fill('')
    await again.getByLabel('Effort').selectOption('')
    await expect(again.getByLabel('Effort')).toHaveCSS('color', muted)
    await expect.poll(() => storedChoices(first.userDataDir)).toEqual({})
    expect(scenario.starts()).toHaveLength(2)
    await second.app.close()
  } finally {
    base.cleanup()
    scenario.cleanup()
    data.cleanup()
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

    await barColumn(page, 'Generalist').getByLabel('Effort').selectOption('high')
    await bar.getByRole('button', { name: 'Generalist' }).click()
    const trust = pane.getByRole('button', { name: /Trust this folder/ })
    await expect(trust).toHaveAttribute('data-selected', 'true')
    await expect(terminalText(page)).toContainText('Do you trust the files in')

    await typeLine(page, 'yes')
    await expect(terminalText(page)).toContainText('Folder trusted.')

    await pane.getByRole('button', { name: 'Start chat' }).click()
    const chat = pane.getByRole('button', { name: /^Chat 1/ })
    await expect(chat).toHaveAttribute('data-selected', 'true')
    await expect(trust).toHaveCount(0)
    const started = scenario.starts().at(-1)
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
    const model = barColumn(page, 'Generalist').getByLabel('Model')
    await model.fill('Opus 5')
    await expect(model).toHaveAttribute('aria-invalid', 'true')
    await bar.getByRole('button', { name: 'Generalist' }).click()
    await expect(pane.getByRole('alert')).toContainText('"Opus 5" is not a model.')
    expect(scenario.starts()).toEqual([])

    await model.fill('')
    await bar.getByRole('button', { name: 'Generalist' }).click()
    await expect(pane.getByRole('alert')).toContainText('Not logged in. Run claude login.')
    expect(scenario.starts()).toHaveLength(1)
    await expect(pane.getByRole('button', { name: /^Chat/ })).toHaveCount(0)
    await app.close()
  } finally {
    base.cleanup()
    scenario.cleanup()
  }
})

// #201: every role the project has on is in the bar after Generalist, and
// starts with one click, with no issue.

/** What a role's Model and Effort fields say empty means, in their tooltips. */
const EMPTY = ROLE_CHOICE_EMPTY

/** The projects' ids, as projects.json keeps them once it is written: the session names start with them. */
function storedIds(userDataDir: string): string[] {
  try {
    const registry = JSON.parse(readFileSync(join(userDataDir, 'projects.json'), 'utf8'))
    return registry.projects.map((project: { id: string }) => project.id)
  } catch {
    return []
  }
}

/** The id of the one project added, once it is saved. */
async function projectId(userDataDir: string): Promise<string> {
  await expect.poll(() => storedIds(userDataDir)).toHaveLength(1)
  return storedIds(userDataDir)[0] ?? ''
}

/** Switches a role on or off in the selected project's settings, and saves. */
async function switchRole(page: Page, title: string, on: boolean): Promise<void> {
  const dialog = await openSettings(page)
  const toggle = dialog.getByRole('switch', { name: title, exact: true })
  await (on ? toggle.check() : toggle.uncheck())
  await saveSettings(dialog)
}

/** A role of yours with no step, as a file in your roles folder. */
function roleFile(name: string, title: string): string {
  return `---
name: ${name}
title: ${title}
description: Does the ${name} work
edits-files: false
approval-counts: false
---
You do the ${name} work for {{project}} in {{baseFolder}}. The repos: {{repos}}.
`
}

test('shows Worker and Reviewer after Generalist in a project with those two on, and starts one with one click (#201)', async () => {
  // Two projects, five agents and a restart.
  test.setTimeout(120_000)
  const one = tempFolder('hecaton-bar-roles-')
  const two = tempFolder('hecaton-bar-other-')
  const scenario = createFakeScenario()
  // The restart reuses the data folder, so it is the test's own (#333).
  const data = tempFolder('hecaton-e2e-')
  // A status line, so an agent's model line confirms what it runs.
  scenario.statusLine({ model: { id: 'claude-sonnet-5-5', display_name: 'Sonnet 5.5' } })
  try {
    const first = await launchApp({ scenario, userDataDir: data.path })
    const { app, page, userDataDir } = first
    const bar = agentBar(page)
    // No project: Generalist alone, disabled.
    await expect(bar.getByRole('button', { name: 'Generalist' })).toBeDisabled()
    await expect.poll(() => columnNames(page)).toEqual(['Generalist'])

    await addProject(app, page, one.path)
    const id = await projectId(userDataDir)
    await expect.poll(() => columnNames(page)).toEqual(['Generalist', 'Worker', 'Reviewer'])
    const generalist = await boxOf(bar.getByRole('button', { name: 'Generalist' }))
    for (const [title, emblem, description] of [
      ['Worker', 'worker', 'Implements the issue and opens its pull request'],
      ['Reviewer', 'reviewer', 'Reviews the pull request and gives a verdict']
    ] as const) {
      const column = barColumn(page, title)
      const icon = column.getByRole('button', { name: title, exact: true })
      await expect(icon).toBeEnabled()
      // Its emblem, its name, and a tooltip that says what it starts.
      await expect(icon.locator('svg path')).toHaveCount(EMBLEMS[emblem].large.charge.length)
      await expect(icon.getByText(title, { exact: true })).toBeVisible()
      await expect(icon).toHaveAttribute('title', `${title}\n${description}\n${ROLE_STARTS_ON}`)
      // The same square as Generalist's, in line with it.
      const box = await boxOf(icon)
      expect(box.width).toBeCloseTo(ICON_SIZE, 0)
      expect(box.height).toBeCloseTo(ICON_SIZE, 0)
      expect(box.y).toBeCloseTo(generalist.y, 0)
      // Model and Effort under it, Default, saying what empty means.
      const model = column.getByLabel('Model')
      const effort = column.getByLabel('Effort')
      await expect(model).toHaveValue('')
      await expect(model).toHaveAttribute('placeholder', 'Default model')
      await expect(model).toHaveAttribute('title', `Model\n${EMPTY}`)
      await expect(effort).toHaveValue('')
      await expect(effort).toHaveAttribute('title', `Effort\n${EMPTY}`)
    }
    // 16 px between two columns.
    const worker = await boxOf(barColumn(page, 'Worker'))
    expect(worker.x - (generalist.x + generalist.width)).toBeCloseTo(16, 0)

    // One click: an agent "Worker", listed above the pairs and selected, in the
    // base folder, on Default and Default, with a brief that says there is no issue.
    const pane = agentsPane(page)
    const workerIcon = bar.getByRole('button', { name: 'Worker', exact: true })
    await workerIcon.click()
    const worker1 = pane.getByRole('button', { name: /^Worker/ })
    await expect(worker1).toContainText('idle')
    await expect(worker1).toHaveAttribute('data-selected', 'true')
    await expect(worker1.locator('.agent-emblem')).toHaveAttribute('data-emblem', 'worker')
    await expect(terminalText(page)).toContainText(`Attached to hecaton-${id}-worker-1`)
    expect(option(scenario.starts()[0], '--name')).toEqual(['--name', `hecaton-${id}-worker-1`])
    expect(scenario.sessions()).toMatchObject([
      { name: `hecaton-${id}-worker-1`, cwd: one.path, model: null, effort: null }
    ])
    expect(scenario.starts()[0]).not.toContain('--model')
    expect(scenario.starts()[0]).not.toContain('--effort')
    const brief = scenario.briefs()[`hecaton-${id}-worker-1`] ?? ''
    expect(brief).toContain('# You are the Worker')
    expect(brief).toContain('You were started from the agent bar, with no issue.')
    expect(brief).toContain('You may change files in the project')
    expect(brief).toContain('`hecaton:implementing`')

    // Chosen under Worker: kept, and the next one starts on it, as "Worker 2".
    await barColumn(page, 'Worker').getByLabel('Model').fill('opus')
    await barColumn(page, 'Worker').getByLabel('Effort').selectOption('high')
    await expect
      .poll(() => storedChoices(userDataDir))
      .toEqual({ 'role:worker': { model: 'opus', effort: 'high' } })
    expect(scenario.starts()).toHaveLength(1)
    await workerIcon.dblclick()
    const worker2 = pane.getByRole('button', { name: /^Worker 2/ })
    await expect(worker2).toHaveAttribute('data-selected', 'true')
    await expect(pane.getByRole('button', { name: /^Worker/ }).first()).toHaveAttribute(
      'data-selected',
      'false'
    )
    // Its second line, what it is and its model, as a pair's agent has (#532);
    // by then a second start would have run.
    await expect(pane.getByLabel('Type and model of Worker 2')).toHaveText(
      'Worker 2 · Opus 5.5, high effort',
      { timeout: 20_000 }
    )
    expect(scenario.starts()).toHaveLength(2)
    expect(option(scenario.starts()[1], '--name')).toEqual(['--name', `hecaton-${id}-worker-2`])
    expect(option(scenario.starts()[1], '--model')).toEqual(['--model', 'opus'])
    expect(option(scenario.starts()[1], '--effort')).toEqual(['--effort', 'high'])
    await expect(pane.getByRole('button', { name: /^Worker 3/ })).toHaveCount(0)

    // The reviewer, on what is chosen under it, says it may not change files.
    await barColumn(page, 'Reviewer').getByLabel('Model').fill('sonnet')
    await barColumn(page, 'Reviewer').getByLabel('Effort').selectOption('low')
    await bar.getByRole('button', { name: 'Reviewer', exact: true }).click()
    await expect(pane.getByRole('button', { name: /^Reviewer/ })).toHaveAttribute(
      'data-selected',
      'true'
    )
    expect(scenario.briefs()[`hecaton-${id}-reviewer-1`]).toContain('You may not change files.')
    expect(option(scenario.starts()[2], '--model')).toEqual(['--model', 'sonnet'])
    expect(option(scenario.starts()[2], '--effort')).toEqual(['--effort', 'low'])

    // Another project: its own choices, Default under Reviewer.
    await addProject(app, page, two.path)
    await expect(barColumn(page, 'Reviewer').getByLabel('Model')).toHaveValue('')
    await expect(barColumn(page, 'Reviewer').getByLabel('Effort')).toHaveValue('')
    await app.close()

    // After a restart, what was chosen under Reviewer is still there, in that project only.
    const second = await launchApp({ scenario, userDataDir })
    await expect(barColumn(second.page, 'Reviewer').getByLabel('Model')).toHaveValue('')
    await second.page.getByRole('tablist', { name: 'Projects' }).getByRole('tab').first().click()
    await expect(barColumn(second.page, 'Reviewer').getByLabel('Model')).toHaveValue('sonnet')
    await expect(barColumn(second.page, 'Reviewer').getByLabel('Effort')).toHaveValue('low')
    await expect(barColumn(second.page, 'Worker').getByLabel('Model')).toHaveValue('opus')
    await expect(barColumn(second.page, 'Generalist').getByLabel('Model')).toHaveValue('')
    await second.app.close()
  } finally {
    one.cleanup()
    two.cleanup()
    scenario.cleanup()
    data.cleanup()
  }
})

test('shows a role of yours while it is switched on, with its letter, and starts it on its own brief (#201)', async () => {
  test.setTimeout(90_000)
  const base = tempFolder('hecaton-bar-yours-')
  const scenario = createFakeScenario()
  // Your roles folder, in the test's own data folder.
  const data = tempFolder('hecaton-e2e-')
  const userDataDir = data.path
  const rolesDir = join(userDataDir, 'roles')
  mkdirSync(rolesDir)
  writeFileSync(join(rolesDir, 'triage.md'), roleFile('triage', 'triage desk'))
  try {
    const { app, page } = await launchApp({ scenario, userDataDir })
    await addProject(app, page, base.path)
    const id = await projectId(userDataDir)
    const bar = agentBar(page)
    // Off until you switch it on.
    await expect.poll(() => columnNames(page)).toEqual(['Generalist', 'Worker', 'Reviewer'])

    await switchRole(page, 'triage desk', true)
    await expect
      .poll(() => columnNames(page))
      .toEqual(['Generalist', 'Worker', 'Reviewer', 'triage desk'])
    const icon = bar.getByRole('button', { name: 'triage desk', exact: true })
    // The shared emblem, with the first letter of its title.
    await expect(icon.locator('svg path')).toHaveCount(EMBLEMS.yours.large.charge.length)
    await expect(icon.locator('svg text')).toHaveText('T')
    await expect(icon).toHaveAttribute(
      'title',
      `triage desk\nDoes the triage work\n${ROLE_STARTS_ON}`
    )

    // One click: it starts on its own brief, filled in, then the naming part
    // the app adds to every agent's (#532).
    await icon.click()
    const pane = agentsPane(page)
    const row = pane.getByRole('button', { name: /^triage desk/ })
    await expect(row).toHaveAttribute('data-selected', 'true')
    await expect(row.locator('.agent-emblem')).toHaveAttribute('data-emblem', 'yours')
    expect(option(scenario.starts()[0], '--name')).toEqual(['--name', `hecaton-${id}-triage-1`])
    expect(beforeNaming(scenario.briefs()[`hecaton-${id}-triage-1`] ?? '')).toBe(
      `You do the triage work for ${basename(base.path)} in ${base.path}. The repos: none.`
    )

    // Switched off, it leaves the bar, and its running agent stays listed.
    await switchRole(page, 'triage desk', false)
    await expect.poll(() => columnNames(page)).toEqual(['Generalist', 'Worker', 'Reviewer'])
    await expect(row).toBeVisible()
    await expect(row).toContainText('idle')

    // On again, and then its file is removed: it leaves the bar within a few seconds.
    await switchRole(page, 'triage desk', true)
    await expect(barColumn(page, 'triage desk')).toBeVisible()
    rmSync(join(rolesDir, 'triage.md'))
    await expect
      .poll(() => columnNames(page), { timeout: 15_000 })
      .toEqual(['Generalist', 'Worker', 'Reviewer'])
    await expect(row).toBeVisible()
    await app.close()
  } finally {
    base.cleanup()
    scenario.cleanup()
    data.cleanup()
  }
})

/** A project role at the plan step, as in the project mining-game (#610). */
const GAME_DESIGNER = `---
name: game-designer
title: Game designer
description: Designs the rules of the game
step: before
---
`

/** The built-in roles in the bar of a project with all five on, in their order. */
const BUILT_IN = ['Taskmaster', 'Planner', 'Worker', 'Reviewer', 'Librarian']

test('shows a project role at the plan step after the built-in roles, behind a line, and no line with no custom role on (#610)', async () => {
  test.setTimeout(90_000)
  const { work, scenario, cleanup } = setup()
  const roles = join(work, '.hecaton', 'roles')
  mkdirSync(roles, { recursive: true })
  writeFileSync(join(roles, 'game-designer.md'), GAME_DESIGNER)
  try {
    const { app, page } = await launchApp({ scenario })
    await addProject(app, page, work, { fullSuite: true })
    const bar = agentBar(page)
    const line = bar.locator('.agent-types-line')
    await expect.poll(() => columnNames(page)).toEqual(['Generalist', ...BUILT_IN, 'Game designer'])

    // One line, between the last built-in role and the project role.
    expect(
      await bar
        .locator('.agent-types > *')
        .evaluateAll((parts) =>
          parts.map((part) => part.getAttribute('aria-label') ?? part.getAttribute('class'))
        )
    ).toEqual(['Generalist', ...BUILT_IN, 'agent-types-line', 'Game designer'])
    // Decoration only: hidden from a screen reader, and the columns keep their names.
    await expect(line).toHaveAttribute('aria-hidden', 'true')
    await expect(bar.getByRole('separator')).toHaveCount(0)

    // 1 px, as tall as the columns, in the middle of the 16 px between the
    // two beside it, which it does not widen.
    const librarian = await boxOf(barColumn(page, 'Librarian'))
    const designer = await boxOf(barColumn(page, 'Game designer'))
    const drawn = await boxOf(line)
    expect(drawn.width).toBeCloseTo(1, 0)
    expect(drawn.y).toBeCloseTo(librarian.y, 0)
    expect(drawn.height).toBeCloseTo(librarian.height, 0)
    expect(designer.x - (librarian.x + librarian.width)).toBeCloseTo(16, 0)
    expect(drawn.x + drawn.width / 2).toBeCloseTo(
      (librarian.x + librarian.width + designer.x) / 2,
      0
    )
    // In the colour of the line between two project tabs.
    const colour = await line.evaluate(
      (element) =>
        (
          globalThis as unknown as {
            getComputedStyle(element: unknown): { backgroundColor: string }
          }
        ).getComputedStyle(element).backgroundColor
    )
    expect(colour).toBe(await computedColour(page, '--tab-separator'))

    // Switched off, it leaves the bar, and the line with it: no custom role
    // is on. Its row stays under Custom roles, in its place.
    await switchRole(page, 'Game designer', false)
    await expect.poll(() => columnNames(page)).toEqual(['Generalist', ...BUILT_IN])
    await expect(line).toHaveCount(0)
    const dialog = await openSettings(page)
    const custom = dialog.getByRole('group', { name: 'Custom roles', exact: true })
    await expect(custom.getByRole('switch', { name: 'Game designer' })).not.toBeChecked()
    expect(
      await dialog
        .getByRole('group', { name: 'Roles', exact: true })
        .getByRole('switch')
        .evaluateAll((inputs) => inputs.map((input) => input.id))
    ).toEqual([
      'setting-on-taskmaster',
      'setting-on-planner',
      'setting-on-worker',
      'setting-on-reviewer',
      'setting-on-librarian',
      'setting-on-game-designer'
    ])
    await dialog.getByRole('button', { name: 'Close' }).click()
    await app.close()
  } finally {
    cleanup()
  }
})

test('fits six icons at the smallest width, and scrolls more sideways with the toggles in view (#201)', async () => {
  test.setTimeout(90_000)
  const base = tempFolder('hecaton-bar-wide-')
  const scenario = createFakeScenario()
  const data = tempFolder('hecaton-e2e-')
  const userDataDir = data.path
  const rolesDir = join(userDataDir, 'roles')
  mkdirSync(rolesDir)
  const yours = ['alpha', 'bravo', 'charlie', 'delta', 'echo', 'foxtrot']
  for (const name of yours) writeFileSync(join(rolesDir, `${name}.md`), roleFile(name, name))
  // Three of yours on: six icons with Generalist, the worker and the reviewer.
  const rolesOn = (names: string[]) => Object.fromEntries(names.map((name) => [name, true]))
  writeFileSync(
    join(userDataDir, 'projects.json'),
    JSON.stringify({
      version: 1,
      selectedProjectId: 'wide',
      projects: [
        {
          id: 'wide',
          name: 'wide',
          baseFolder: base.path,
          settings: { rolesOn: rolesOn(yours.slice(0, 3)) }
        }
      ]
    })
  )
  try {
    const { app, page } = await launchApp({
      scenario,
      userDataDir,
      env: { HECATON_E2E_KEEP_AWAKE: '1' }
    })
    await app.evaluate(({ BrowserWindow }) => {
      const window = BrowserWindow.getAllWindows()[0]
      const [width = 900, height = 600] = window?.getMinimumSize() ?? []
      window?.setSize(width, height)
    })
    const bar = agentBar(page)
    const icons = bar.locator('.agent-types')
    await expect.poll(() => columnNames(page)).toHaveLength(6)
    const toggles = [
      keepAwakeToggle(page),
      bar.getByRole('slider', { name: 'Appearance' })
    ] as const

    /** Whether a thing is wholly in view: inside the bar and the window, and for an icon, its part of the bar. */
    const inView = async (locator: Locator, part: Locator = bar): Promise<boolean> => {
      const box = await boxOf(locator)
      const room = await boxOf(part)
      const right = Math.min(
        room.x + room.width,
        await page.evaluate(() => (globalThis as unknown as { innerWidth: number }).innerWidth)
      )
      return within(box, { ...room, width: right - room.x })
    }
    const overflow = () => icons.evaluate((element) => element.scrollWidth - element.clientWidth)

    // Six fit: nothing scrolls, and every icon and both toggles are in view.
    expect(await overflow()).toBe(0)
    for (const name of await columnNames(page)) {
      expect(await inView(bar.getByRole('button', { name, exact: true }), icons)).toBe(true)
    }
    for (const toggle of toggles) expect(await inView(toggle)).toBe(true)

    // Three more: they scroll sideways in their part, and the toggles stay at the right end.
    const dialog = await openSettings(page)
    for (const name of yours.slice(3)) {
      await dialog.getByRole('switch', { name, exact: true }).check()
    }
    await dialog.getByRole('button', { name: 'Save' }).click()
    await expect.poll(() => columnNames(page)).toHaveLength(9)
    expect(await overflow()).toBeGreaterThan(0)
    for (const toggle of toggles) expect(await inView(toggle)).toBe(true)
    const last = bar.getByRole('button', { name: 'foxtrot', exact: true })
    expect(await inView(last, icons)).toBe(false)
    // Scrolled to the end, the last is in view, and the toggles have not moved.
    const before = await boxOf(toggles[0])
    await icons.evaluate((element) => (element.scrollLeft = element.scrollWidth))
    await expect.poll(() => inView(last, icons)).toBe(true)
    expect(await boxOf(toggles[0])).toEqual(before)
    // Still one row of icons, as tall as before.
    const generalist = await boxOf(bar.getByRole('button', { name: 'Generalist' }))
    expect((await boxOf(last)).y).toBeCloseTo(generalist.y, 0)
    await app.close()
  } finally {
    base.cleanup()
    scenario.cleanup()
    data.cleanup()
  }
})
