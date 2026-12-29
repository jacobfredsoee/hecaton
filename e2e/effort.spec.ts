import { expect, test } from '@playwright/test'
import { flagValue } from '../test/helpers/fakes'
import { computedColour } from './colours'
import { launchApp } from './launch'
import {
  addProject,
  agentsPane,
  barColumn,
  effortArrow,
  fieldShape,
  modelArrow,
  newChat,
  openSettings,
  setup
} from './pair-setup'

// #103: the effort an agent runs at, and restarting it at another one.
test('starts a chat at the effort chosen for it, and restarts it at another when idle', async () => {
  const { work, scenario, cleanup } = setup()
  try {
    // What Claude Code pipes to the status line: the fake names the model and
    // the effort it was started with, as Claude Code does.
    scenario.statusLine({ model: { id: 'claude-opus-5-5', display_name: 'Opus 5.5' } })
    const { app, page } = await launchApp({ scenario })
    await addProject(app, page, work)
    const pane = agentsPane(page)

    // A chat at high effort, chosen under the agent bar's Generalist icon (#139).
    await barColumn(page, 'Generalist').getByLabel('Effort').selectOption('high')
    await newChat(page)
    const chat = pane.getByRole('button', { name: /^Chat 1/ })
    await expect(chat).toContainText('idle')
    const line = pane.getByLabel('Type and model of Chat 1')
    await expect(line).toHaveText('Generalist · Opus 5.5, high effort', { timeout: 20_000 })
    const [first] = scenario.sessions()
    const [start] = scenario.starts()
    expect(flagValue(start, '--effort')).toBe('high')
    expect(start).not.toContain('--model')

    // Idle, with no message yet: changing it to low restarts it now, with no
    // conversation to resume, since Claude Code writes one with the first
    // message (#573).
    await chat.click()
    await pane.getByRole('button', { name: 'Model and effort', exact: true }).click()
    const dialog = pane.getByRole('dialog', { name: 'Model and effort for Chat 1' })
    const effort = dialog.getByLabel('Effort')
    const model = dialog.getByLabel('Model')
    await expect(effort).toHaveValue('high')
    // #179: the Effort field looks like the Model field above it. A chosen
    // level is normal text, the default is muted as the Model field's
    // placeholder is, and the two have the same inset and arrow.
    const muted = await computedColour(page, '--text-muted')
    const normal = await computedColour(page, '--text')
    await expect(effort).toHaveCSS('color', normal)
    await effort.selectOption('')
    await expect(effort).toHaveCSS('color', muted)
    await expect(effort).toHaveCSS('appearance', 'none')
    expect(await fieldShape(effort, effortArrow(effort))).toEqual(
      await fieldShape(model, modelArrow(model))
    )
    await effort.selectOption('low')
    await expect(effort).toHaveCSS('color', normal)
    await dialog.getByRole('button', { name: 'Restart', exact: true }).click()
    await expect(line).toHaveText('Generalist · Opus 5.5, low effort', { timeout: 20_000 })
    const sessions = scenario.sessions()
    expect(sessions).toHaveLength(1)
    expect(sessions[0]).toMatchObject({
      name: first?.name,
      effort: 'low',
      model: null,
      resumed: null,
      status: 'idle'
    })
    const restart = scenario.starts()[1]
    expect(flagValue(restart, '--effort')).toBe('low')
    expect(restart).not.toContain('--resume')
    await expect(chat).toHaveAttribute('data-selected', 'true')
    expect(scenario.typed()).toEqual([])

    // The same holds for a role's effort in the project's settings (#179).
    const settings = await openSettings(page)
    const roleModel = settings.getByLabel('Model for Reviewer')
    const roleEffort = settings.getByLabel('Effort for Reviewer')
    await expect(roleEffort).toHaveValue('')
    await expect(roleEffort).toHaveCSS('color', muted)
    await expect(roleEffort).toHaveCSS('appearance', 'none')
    expect(await fieldShape(roleEffort, effortArrow(roleEffort))).toEqual(
      await fieldShape(roleModel, modelArrow(roleModel))
    )
    await roleEffort.selectOption('high')
    await expect(roleEffort).toHaveCSS('color', normal)
    await settings.getByRole('button', { name: 'Close' }).click()
    await app.close()
  } finally {
    cleanup()
  }
})
