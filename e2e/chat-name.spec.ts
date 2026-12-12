import { expect, test, type Page } from '@playwright/test'
import { readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { createFakeScenario } from '../test/helpers/fakes'
import { tempFolder } from '../test/helpers/git'
import { launchApp } from './launch'
import { addProject, newChat } from './pair-setup'

// #144: a chat names itself from what it is about, with the command its brief
// gives it. A name from Rename always wins.

const SLOW = { timeout: 20_000 }

function agentsPane(page: Page) {
  return page.getByRole('region', { name: 'Agents' })
}

function visibleTerminal(page: Page) {
  return page.locator('[data-terminal-id]:visible')
}

/** Gives the selected chat a name with Rename and Enter. */
async function rename(page: Page, from: string, to: string): Promise<void> {
  const pane = agentsPane(page)
  await pane.getByRole('button', { name: 'Rename', exact: true }).click()
  const field = pane.getByRole('textbox', { name: `Name of ${from}` })
  await field.fill(to)
  await field.press('Enter')
}

test('a new chat names itself after your first request, and a name from Rename wins', async () => {
  // A launch, typing, and two renames: CI runners are slow at clicks.
  test.setTimeout(90_000)
  const base = tempFolder('hecaton-chat-name-')
  const scenario = createFakeScenario()
  // The fake chat names itself when it is asked about the release test.
  writeFileSync(
    join(scenario.dir, 'claude-script.json'),
    JSON.stringify([{ role: 'chat', on: 'release test', chatName: '  Queue release test  ' }])
  )
  const { app, page, userDataDir } = await launchApp({ scenario })
  try {
    await addProject(app, page, base.path)
    await newChat(page)
    const pane = agentsPane(page)
    await expect(pane.getByRole('button', { name: /^Chat 1/ })).toContainText('idle')

    // Started with its brief, and with the command allowed so it never asks.
    const [session] = scenario.sessions()
    const start = scenario
      .calls()
      .find((call) => call.program === 'claude' && call.args[0] === '--bg')
    expect(start?.args).toContain('--append-system-prompt-file')
    expect(start?.args.slice(-2)).toEqual([
      '--allowed-tools',
      expect.stringMatching(/^Bash\(node \S*\/out\/cli\/chat-name\.cjs \*\)$/)
    ])
    expect(scenario.briefs()[session?.name ?? '']).toMatch(
      /^node \S*\/out\/cli\/chat-name\.cjs --file '?\S*\/chat-names\/[0-9a-f]{32}\.json'? "<name>"$/m
    )

    // Your first request: the chat names itself, everywhere its name shows.
    await expect(visibleTerminal(page).locator('.xterm-rows')).toContainText(
      'Attached to hecaton-',
      SLOW
    )
    await visibleTerminal(page).click()
    await page.keyboard.type('Plan the release test')
    await page.keyboard.press('Enter')
    const named = pane.getByRole('button', { name: /^Queue release test/ })
    await expect(named).toBeVisible(SLOW)
    await expect(page.locator('.terminal-title')).toHaveText('Queue release test')
    // Kept next to the chat, apart from a name you give it.
    const projectId = JSON.parse(readFileSync(join(userDataDir, 'projects.json'), 'utf8'))
      .selectedProjectId as string
    const agentsFile = join(userDataDir, 'agents', `${projectId}.json`)
    expect(JSON.parse(readFileSync(agentsFile, 'utf8')).chats).toMatchObject([
      { sessionId: session?.id, name: null, ownName: 'Queue release test' }
    ])

    // A name from Rename wins. Saved empty, the chat's own name shows again.
    await rename(page, 'Queue release test', 'Mine')
    await expect(pane.getByRole('button', { name: /^Mine/ })).toBeVisible()
    await expect(page.locator('.terminal-title')).toHaveText('Mine')
    await rename(page, 'Mine', '')
    await expect(named).toBeVisible()
    await expect(page.locator('.terminal-title')).toHaveText('Queue release test')
  } finally {
    await app.close()
    base.cleanup()
    scenario.cleanup()
  }
})
