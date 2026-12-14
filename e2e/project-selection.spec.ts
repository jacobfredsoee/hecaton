// Each project keeps what is selected in the middle (#189): switching to a
// project shows the chat that was open there, while the app runs.

import { expect, test, type Page } from '@playwright/test'
import { join } from 'node:path'
import { createFakeScenario } from '../test/helpers/fakes'
import { createRepo, tempFolder } from '../test/helpers/git'
import { launchApp } from './launch'
import { addProject, newChat } from './pair-setup'

function issue(number: number, title: string) {
  return {
    number,
    title,
    body: 'Show the figure.',
    labels: [],
    url: `https://github.com/fredsoe-io/memini/issues/${number}`,
    updatedAt: '2026-12-14T10:00:00Z'
  }
}

/** The terminal shown in the middle. */
function shownTerminal(page: Page) {
  return page.locator('[data-terminal-id]:visible')
}

/** What the terminal shown in the middle prints. */
function shownText(page: Page) {
  return shownTerminal(page).locator('.xterm-rows')
}

/** Types a line into the terminal shown, which the fake chat answers with "heard: <line>". */
async function say(page: Page, line: string): Promise<void> {
  await shownTerminal(page).click()
  await page.keyboard.type(line)
  await page.keyboard.press('Enter')
  await expect(shownText(page)).toContainText(`heard: ${line}`)
}

test('switching projects shows the chat that was open in each one', async () => {
  // Two projects, two chats, a model change and many switches: CI runners are slow at clicks.
  test.setTimeout(90_000)
  const base = tempFolder('hecaton-selection-')
  const scenario = createFakeScenario({
    gh: [
      {
        argsPrefix: ['issue', 'list', '-R', 'fredsoe-io/memini'],
        stdout: JSON.stringify([issue(7, 'Mirror figure')])
      },
      { argsPrefix: ['pr', 'list', '-R', 'fredsoe-io/memini'], stdout: '[]' },
      { argsPrefix: ['issue', 'list', '-R', 'fredsoe-io/shop'], stdout: '[]' },
      { argsPrefix: ['pr', 'list', '-R', 'fredsoe-io/shop'], stdout: '[]' }
    ]
  })
  try {
    const repo = (name: string): string =>
      createRepo(join(base.path, name), {
        origin: `https://github.com/fredsoe-io/${name}.git`,
        originHead: 'main',
        commit: true
      })
    const memini = repo('memini')
    const shop = repo('shop')
    const { app, page } = await launchApp({ scenario })
    const tabs = page.getByRole('tablist', { name: 'Projects' })
    const agents = page.getByRole('region', { name: 'Agents' })
    const selectedAgent = agents.locator('.agent[data-selected="true"]')
    const issueView = page.getByRole('region', { name: 'Issue', exact: true })
    const nothingSelected = page.getByText('No session selected.')

    const showProject = async (name: string): Promise<void> => {
      await tabs.getByRole('tab', { name }).click()
      await expect(tabs.getByRole('tab', { name, selected: true })).toBeVisible()
    }
    /** The fake session started after the ones known. */
    const newSession = async (known: string[]): Promise<string> => {
      const find = (): string =>
        scenario.sessions().find((session) => !known.includes(session.id))?.id ?? ''
      await expect.poll(find).not.toBe('')
      return find()
    }
    /**
     * The middle shows the chat on `session` and not the one on `other`. A
     * switch attaches the chat again, and the fake prints "Attached to <name> (<id>)".
     */
    const showsChat = async (session: string, other: string): Promise<void> => {
      await expect(shownTerminal(page)).toHaveCount(1)
      await expect(shownText(page)).toContainText(`(${session})`)
      await expect(shownText(page)).not.toContainText(other)
      await expect(selectedAgent).toContainText('Chat 1')
      await expect(nothingSelected).toHaveCount(0)
    }

    // memini: a chat that heard "from memini".
    await addProject(app, page, memini)
    await expect(tabs.getByRole('tab', { name: 'memini', selected: true })).toBeVisible()
    await newChat(page)
    let meminiChat = await newSession([])
    await showsChat(meminiChat, 'nothing else')
    await say(page, 'from memini')

    // shop, not visited before: nothing is selected there, as before #189.
    await addProject(app, page, shop)
    await expect(tabs.getByRole('tab', { name: 'shop', selected: true })).toBeVisible()
    await expect(nothingSelected).toBeVisible()
    await expect(shownTerminal(page)).toHaveCount(0)
    await newChat(page)
    const shopChat = await newSession([meminiChat])
    await showsChat(shopChat, meminiChat)
    await say(page, 'from shop')

    // Back and forth: each project shows its own chat.
    for (let round = 0; round < 2; round++) {
      await showProject('memini')
      await showsChat(meminiChat, shopChat)
      await showProject('shop')
      await showsChat(shopChat, meminiChat)
    }

    // memini's issue view is its own too: shop keeps its chat, and memini shows the issue.
    await showProject('memini')
    await page
      .getByRole('region', { name: 'Issues' })
      .getByRole('button', { name: 'Mirror figure', exact: true })
      .click()
    await expect(issueView.getByRole('heading', { name: '#7 Mirror figure' })).toBeVisible()
    await showProject('shop')
    await expect(issueView).toHaveCount(0)
    await showsChat(shopChat, meminiChat)
    await showProject('memini')
    await expect(issueView.getByRole('heading', { name: '#7 Mirror figure' })).toBeVisible()
    await expect(shownTerminal(page)).toHaveCount(0)

    // Selecting the chat closes memini's issue view and shows the chat again, as before.
    await agents.getByRole('button', { name: /^Chat 1/ }).click()
    await expect(issueView).toHaveCount(0)
    await showsChat(meminiChat, shopChat)

    // Restarted on another model, memini's chat is a new session, still followed after a switch.
    // A change waits for the chat to be idle; what it heard made it busy.
    scenario.updateSession(meminiChat, { status: 'idle' })
    await expect(selectedAgent).toContainText('idle')
    await agents.getByRole('button', { name: 'Model and effort', exact: true }).click()
    const dialog = agents.getByRole('dialog', { name: 'Model and effort for Chat 1' })
    await dialog.getByLabel('Model').fill('sonnet')
    await dialog.getByRole('button', { name: 'Restart', exact: true }).click()
    const restarted = await newSession([meminiChat, shopChat])
    // The old session is removed once the new one runs.
    await expect
      .poll(() =>
        scenario
          .sessions()
          .map((session) => session.id)
          .sort()
      )
      .toEqual([restarted, shopChat].sort())
    await showsChat(restarted, meminiChat)
    meminiChat = restarted
    await showProject('shop')
    await showsChat(shopChat, meminiChat)
    await showProject('memini')
    await showsChat(meminiChat, shopChat)
    await app.close()
  } finally {
    base.cleanup()
    scenario.cleanup()
  }
})
