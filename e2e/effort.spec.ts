import { expect, test } from '@playwright/test'
import { writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { launchApp } from './launch'
import { addProject, setup } from './pair-setup'

// #103: the effort an agent runs at, and restarting it at another one.
test('starts a chat at the effort chosen for it, and restarts it at another when idle', async () => {
  const { base, work, scenario } = setup()
  try {
    // What Claude Code pipes to the status line: the fake names the model and
    // the effort it was started with, as Claude Code does.
    writeFileSync(
      join(scenario.dir, 'claude-statusline.json'),
      JSON.stringify({ model: { id: 'claude-opus-5-5', display_name: 'Opus 5.5' } })
    )
    const { app, page } = await launchApp({ scenario })
    await addProject(app, page, work)
    const pane = page.getByRole('region', { name: 'Agents' })

    // A chat at high effort, chosen in New agent next to the model.
    await pane.getByRole('button', { name: 'New agent' }).click()
    await pane.getByLabel('Effort').selectOption('high')
    await pane.getByRole('menuitem', { name: /^Chat/ }).click()
    const chat = pane.getByRole('button', { name: /^Chat 1/ })
    await expect(chat).toContainText('idle')
    const line = pane.getByLabel('Model of Chat 1')
    await expect(line).toHaveText('Opus 5.5, high effort', { timeout: 20_000 })
    const [first] = scenario.sessions()
    const start = scenario.calls().find((call) => call.args[0] === '--bg')
    const at = start?.args.indexOf('--effort') ?? -1
    expect(start?.args.slice(at, at + 2)).toEqual(['--effort', 'high'])
    expect(start?.args).not.toContain('--model')

    // Idle: changing it to low restarts it now, on the same conversation.
    await chat.click()
    await pane.getByRole('button', { name: 'Model and effort', exact: true }).click()
    const dialog = pane.getByRole('dialog', { name: 'Model and effort for Chat 1' })
    await expect(dialog.getByLabel('Effort')).toHaveValue('high')
    await dialog.getByLabel('Effort').selectOption('low')
    await dialog.getByRole('button', { name: 'Restart', exact: true }).click()
    await expect(line).toHaveText('Opus 5.5, low effort', { timeout: 20_000 })
    const sessions = scenario.sessions()
    expect(sessions).toHaveLength(1)
    expect(sessions[0]).toMatchObject({
      name: first?.name,
      effort: 'low',
      model: null,
      resumed: first?.sessionId
    })
    const restart = scenario.calls().filter((call) => call.args[0] === '--bg')[1]
    expect(restart?.args).toEqual(
      expect.arrayContaining(['--resume', first?.sessionId, '--effort', 'low'])
    )
    await expect(chat).toHaveAttribute('data-selected', 'true')
    expect(scenario.typed()).toEqual([])
    await app.close()
  } finally {
    base.cleanup()
    scenario.cleanup()
  }
})
