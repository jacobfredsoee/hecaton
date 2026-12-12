import { expect, test } from '@playwright/test'
import { writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { launchApp } from './launch'
import { addProject, setup } from './pair-setup'

// #39: the model an agent runs, and restarting it on another one.
test('shows the model an agent runs, and restarts it on another once it is no longer busy', async () => {
  const { base, work, scenario } = setup()
  try {
    // What Claude Code pipes to the status line: the fake names the model it was
    // started with, as Claude Code does.
    writeFileSync(
      join(scenario.dir, 'claude-statusline.json'),
      JSON.stringify({ model: { id: 'claude-sonnet-5-5', display_name: 'Sonnet 5.5' } })
    )
    const { app, page } = await launchApp({ scenario })
    await addProject(app, page, work)
    const pane = page.getByRole('region', { name: 'Agents' })

    // A chat on a model chosen in New agent.
    await pane.getByRole('button', { name: 'New agent' }).click()
    await pane.getByLabel('Model').fill('opus')
    await pane.getByRole('menuitem', { name: /^Chat/ }).click()
    const chat = pane.getByRole('button', { name: /^Chat 1/ })
    await expect(chat).toContainText('idle')
    const model = pane.getByLabel('Model of Chat 1')
    await expect(model).toHaveText('Opus 5.5', { timeout: 20_000 })
    const [first] = scenario.sessions()
    const start = scenario.calls().find((call) => call.args[0] === '--bg')
    expect(
      start?.args.slice(start.args.indexOf('--model'), start.args.indexOf('--model') + 2)
    ).toEqual(['--model', 'opus'])

    // Busy: the change waits, shown on the agent, and nothing is stopped or typed.
    scenario.updateSession(first?.id ?? '', { status: 'busy', state: 'working' })
    await expect(chat).toContainText('working')
    await chat.click()
    await pane.getByRole('button', { name: 'Model and effort', exact: true }).click()
    const dialog = pane.getByRole('dialog', { name: 'Model and effort for Chat 1' })
    // It starts from the model the chat was asked to run on.
    await expect(dialog.getByLabel('Model')).toHaveValue('opus')
    await dialog.getByLabel('Model').fill('sonnet')
    await dialog.getByRole('button', { name: 'Restart', exact: true }).click()
    await expect(model).toHaveText('Opus 5.5. Restarts on sonnet when idle')
    expect(scenario.sessions()).toMatchObject([{ id: first?.id, status: 'busy' }])
    expect(scenario.typed()).toEqual([])

    // Idle again: it is restarted on the same conversation, on the new model.
    scenario.updateSession(first?.id ?? '', { status: 'idle', state: 'done' })
    await expect(model).toHaveText('Sonnet 5.5', { timeout: 20_000 })
    const sessions = scenario.sessions()
    expect(sessions).toHaveLength(1)
    expect(sessions[0]).toMatchObject({
      name: first?.name,
      model: 'sonnet',
      resumed: first?.sessionId
    })
    // The window still shows the chat, now its new session.
    await expect(chat).toHaveAttribute('data-selected', 'true')
    expect(scenario.typed()).toEqual([])
    await app.close()
  } finally {
    base.cleanup()
    scenario.cleanup()
  }
})
