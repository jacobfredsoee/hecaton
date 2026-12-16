import { expect, test, type Page } from '@playwright/test'
import type { FakeScenario } from '../test/helpers/fakes'
import { tempFolder } from '../test/helpers/git'
import { launchApp } from './launch'
import { addProject, setup } from './pair-setup'

// #123: Talk about it, on the issue view, starts an agent that discusses the
// issue with you, and opens that one again after.

const PROMPT =
  'Read issue fredsoe-io/app#3 on GitHub, with its comments and any issues it links to. ' +
  'Then tell me in a few lines what it asks for and what looks unclear or missing, and ask what I want to do with it. ' +
  'We may refine it, split it, or just talk it through. ' +
  'Do not change the issue or file new ones until I say so, and show me the change before you make it. ' +
  'Do not change any files.'

function agentsPane(page: Page) {
  return page.getByRole('region', { name: 'Agents' })
}

function issueView(page: Page) {
  return page.getByRole('region', { name: 'Issue', exact: true })
}

function visibleTerminal(page: Page) {
  return page.locator('[data-terminal-id]:visible .xterm-rows')
}

async function selectIssue(page: Page, title: string): Promise<void> {
  await page
    .getByRole('region', { name: 'Issues' })
    .getByRole('listitem')
    .filter({ hasText: title })
    .getByRole('button', { name: title })
    .click()
  await expect(issueView(page).getByRole('heading', { name: new RegExp(title) })).toBeVisible()
}

/** The `claude --bg` calls that started a session, in order. */
function starts(scenario: FakeScenario): string[][] {
  return scenario
    .calls()
    .filter((call) => call.program === 'claude' && call.args[0] === '--bg')
    .map((call) => call.args)
}

test('starts a talk about the issue with its key, and opens the same talk on the next click and after a restart', async () => {
  // Two launches: CI runners are slow at clicks.
  test.setTimeout(90_000)
  const { base, scenario } = setup()
  // The restart reuses the data folder, so it is the test's own (#333).
  const data = tempFolder('hecaton-e2e-')
  try {
    const first = await launchApp({ scenario, userDataDir: data.path })
    const { app, page } = first
    await addProject(app, page, base.path)
    const pane = agentsPane(page)

    // On a blocked issue too, next to Start anyway and Open on GitHub.
    await selectIssue(page, 'Detailed map')
    await expect(issueView(page).getByRole('button', { name: 'Start anyway' })).toBeVisible()
    await expect(issueView(page).getByRole('button', { name: 'Talk about it' })).toBeVisible()

    // One click on a ready issue: a talk starts with the prompt, and is selected.
    await selectIssue(page, 'Mirror figure')
    const view = issueView(page)
    await expect(view.getByRole('button', { name: 'Start', exact: true })).toBeVisible()
    await expect(view.getByRole('link', { name: 'Open on GitHub' })).toBeVisible()
    // A double click starts one talk.
    await view.getByRole('button', { name: 'Talk about it' }).dblclick()
    const talk = pane.getByRole('button', { name: /^Talk #3/ })
    await expect(talk).toHaveAttribute('data-selected', 'true')
    // A Generalist, like a chat (#174), on your default model, so its type alone.
    await expect(pane.getByLabel('Type and model of Talk #3')).toHaveText('Generalist')
    await expect(issueView(page)).toHaveCount(0)
    await expect(visibleTerminal(page)).toContainText('Attached to hecaton-')
    expect(starts(scenario)).toHaveLength(1)
    const started = starts(scenario)[0] ?? []
    // The prompt is one argument, with only the key in it: never the title.
    expect(started).toContain(PROMPT)
    expect(started.join(' ')).not.toContain('Mirror figure')
    // Your default model and effort.
    expect(started).not.toContain('--model')
    expect(started).not.toContain('--effort')
    const sessions = scenario.sessions()
    expect(sessions).toMatchObject([
      // One repo, so no repo part (#140): hecaton-<project>-3-talk.
      { name: expect.stringMatching(/^hecaton-hecaton-pair-[a-z0-9]+-3-talk$/), cwd: base.path }
    ])
    const sessionId = sessions[0]?.id

    // Selecting the issue shows the issue, not the talk. Open talk selects the same session.
    await selectIssue(page, 'Mirror figure')
    await issueView(page).getByRole('button', { name: 'Open talk' }).click()
    await expect(talk).toHaveAttribute('data-selected', 'true')
    await expect(issueView(page)).toHaveCount(0)
    expect(starts(scenario)).toHaveLength(1)
    expect(scenario.sessions()).toHaveLength(1)

    // The same actions as a chat: Model and effort, Stop, then Restart and Remove from Done.
    const top = pane.getByRole('list', { name: 'Agents', exact: true })
    await expect(top.getByRole('button', { name: 'Model and effort', exact: true })).toBeVisible()
    await top.getByRole('button', { name: 'Stop', exact: true }).click()
    const confirmStop = pane.getByRole('dialog', { name: 'Stop Talk #3' })
    await expect(confirmStop).toContainText(
      'Stop Talk #3? Its conversation is kept, and you can restart it from Done.'
    )
    await confirmStop.getByRole('button', { name: 'Stop' }).click()
    const done = pane.locator('details.agents-done')
    await expect(done.locator('summary')).toHaveText('Done (1)')
    await app.close()

    // After a restart the talk is listed again, under Done, and is still the issue's talk.
    const second = await launchApp({ scenario, userDataDir: first.userDataDir })
    const again = agentsPane(second.page)
    const againDone = again.locator('details.agents-done')
    await expect(againDone.locator('summary')).toHaveText('Done (1)')
    await againDone.locator('summary').click()
    const stopped = again.getByRole('list', { name: 'Done' })
    await expect(stopped.getByRole('button', { name: /^Talk #3/ })).toContainText('stopped')
    await expect(stopped.getByRole('button', { name: 'Restart Talk #3' })).toBeVisible()

    await selectIssue(second.page, 'Mirror figure')
    await issueView(second.page).getByRole('button', { name: 'Open talk' }).click()
    await expect(second.page.getByText('Talk #3 is stopped.')).toBeVisible()
    await expect(stopped.getByRole('button', { name: 'Remove', exact: true })).toBeVisible()
    expect(starts(scenario)).toHaveLength(1)
    expect(scenario.sessions().map((session) => session.id)).toEqual([sessionId])

    // Removed, the issue can have a new talk.
    await stopped.getByRole('button', { name: 'Remove', exact: true }).click()
    await again
      .getByRole('dialog', { name: 'Remove Talk #3' })
      .getByRole('button', { name: 'Remove' })
      .click()
    await expect(again.getByRole('button', { name: /^Talk #3/ })).toHaveCount(0)
    await selectIssue(second.page, 'Mirror figure')
    await expect(
      issueView(second.page).getByRole('button', { name: 'Talk about it' })
    ).toBeVisible()
    await second.app.close()
  } finally {
    base.cleanup()
    scenario.cleanup()
    data.cleanup()
  }
})

test('shows a failed start in the agents pane, where a failed start from the agent bar shows it', async () => {
  const { base, scenario } = setup()
  scenario.setRules('claude', [
    { argsPrefix: ['--bg'], stderr: 'Not logged in. Run claude login.\n', exitCode: 1 }
  ])
  try {
    const { app, page } = await launchApp({ scenario })
    await addProject(app, page, base.path)
    await selectIssue(page, 'Mirror figure')
    await issueView(page).getByRole('button', { name: 'Talk about it' }).click()
    await expect(agentsPane(page).getByRole('alert')).toContainText(
      'Not logged in. Run claude login.'
    )
    await expect(agentsPane(page).getByRole('button', { name: /^Talk/ })).toHaveCount(0)
    // The issue stays in view, with the button ready for another try.
    await expect(issueView(page).getByRole('button', { name: 'Talk about it' })).toBeEnabled()
    await app.close()
  } finally {
    base.cleanup()
    scenario.cleanup()
  }
})
