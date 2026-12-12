import { expect, test, type ElectronApplication, type Page } from '@playwright/test'
import { createFakeScenario, type FakeRule } from '../test/helpers/fakes'
import { createRepo, tempFolder } from '../test/helpers/git'
import { launchApp } from './launch'

// The issue view (#85): clicking an issue shows it in the middle of the window.

// Only a type: evaluate callbacks run inside the window.
interface Hecaton {
  hecaton: { request(name: string, arg: unknown): Promise<unknown> }
}

const REPO = 'fredsoe-io/app'
const LONG_WORD = `Rename${'x'.repeat(160)}`

const DESCRIPTION = [
  '## Goal',
  '',
  'Show the **mirror** figure.',
  '',
  '- [x] Draw it',
  '- [ ] Test it',
  '',
  '| Side | Count |',
  '| --- | --- |',
  '| left | 2 |',
  '',
  '<b>not bold</b>',
  '',
  '![A mirror](https://example.com/mirror.png)',
  '',
  '[a trap](javascript:alert(1)) and [the docs](https://example.com/docs)'
].join('\n')

function issue(number: number, title: string, body: string, labels: string[] = []) {
  return {
    number,
    title,
    body,
    labels: labels.map((name) => ({ id: name, name, description: '', color: 'ffffff' })),
    url: `https://github.com/${REPO}/issues/${number}`,
    updatedAt: `2026-12-1${number}T10:00:00Z`
  }
}

function rules(issues: ReturnType<typeof issue>[]): FakeRule[] {
  return [
    { argsPrefix: ['issue', 'list', '-R', REPO], stdout: JSON.stringify(issues) },
    { argsPrefix: ['pr', 'list', '-R', REPO], stdout: '[]' }
  ]
}

async function addProject(app: ElectronApplication, page: Page, folder: string): Promise<void> {
  await app.evaluate(({ dialog }, picked) => {
    dialog.showOpenDialog = (async () => ({
      canceled: false,
      filePaths: [picked]
    })) as typeof dialog.showOpenDialog
  }, folder)
  await page.getByRole('button', { name: 'Add project' }).click()
}

function issuesPane(page: Page) {
  return page.getByRole('region', { name: 'Issues' })
}

function issueView(page: Page) {
  return page.getByRole('region', { name: 'Issue', exact: true })
}

function visibleTerminal(page: Page) {
  return page.locator('[data-terminal-id]:visible .xterm-rows')
}

test('shows the clicked issue in the middle, and brings the terminal back with what it printed meanwhile', async () => {
  const base = tempFolder('hecaton-issue-view-')
  const scenario = createFakeScenario({
    gh: rules([issue(7, 'Mirror figure', DESCRIPTION, ['area:ui'])])
  })
  try {
    createRepo(base.path, { origin: `https://github.com/${REPO}.git`, originHead: 'main' })
    const { app, page } = await launchApp({ scenario })
    await addProject(app, page, base.path)

    // A chat whose terminal is shown before the issue is.
    const agents = page.getByRole('region', { name: 'Agents' })
    await agents.getByRole('button', { name: 'New agent' }).click()
    await agents.getByRole('menuitem', { name: /^Chat/ }).click()
    await expect(visibleTerminal(page)).toContainText('Attached to hecaton-')
    await page.locator('[data-terminal-id]:visible').click()
    await page.keyboard.type('hello')
    await page.keyboard.press('Enter')
    await expect(visibleTerminal(page)).toContainText('heard: hello')
    const terminalId = await page
      .locator('[data-terminal-id]:visible')
      .getAttribute('data-terminal-id')

    // Clicking the row selects the issue and shows it instead of the terminal.
    const row = issuesPane(page).getByRole('listitem').filter({ hasText: 'Mirror figure' })
    await row.locator('.issue-meta').click()
    const view = issueView(page)
    await expect(view.getByRole('heading', { name: '#7 Mirror figure' })).toBeVisible()
    await expect(row.getByRole('button', { name: 'Mirror figure' })).toHaveAttribute(
      'aria-current',
      'true'
    )
    await expect(page.locator('[data-terminal-id]:visible')).toHaveCount(0)
    await expect(view).toContainText('Ready')
    await expect(view).toContainText('area:ui')
    await expect(view.getByRole('button', { name: 'Start', exact: true })).toBeVisible()

    // The description, drawn from Markdown and never as HTML.
    const description = view.getByRole('region', { name: 'Description' })
    await expect(description.getByRole('heading', { name: 'Goal' })).toBeVisible()
    await expect(description.getByRole('checkbox')).toHaveCount(2)
    await expect(description.getByRole('checkbox').first()).toBeChecked()
    await expect(description.getByRole('checkbox').first()).toBeDisabled()
    await expect(description.getByRole('cell', { name: 'left' })).toBeVisible()
    await expect(description).toContainText('<b>not bold</b>')
    await expect(description.locator('img, b')).toHaveCount(0)
    await expect(description.getByRole('link', { name: 'A mirror' })).toHaveAttribute(
      'href',
      'https://example.com/mirror.png'
    )
    await expect(description.getByRole('link', { name: 'a trap' })).toHaveCount(0)
    await expect(description.getByRole('link', { name: 'the docs' })).toBeVisible()

    // "Open on GitHub" takes the path every external link takes: the system browser.
    await app.evaluate(({ shell }) => {
      const opened: string[] = []
      ;(globalThis as { opened?: string[] }).opened = opened
      shell.openExternal = (async (url: string) => {
        opened.push(url)
      }) as typeof shell.openExternal
    })
    await view.getByRole('link', { name: 'Open on GitHub' }).click()
    await expect
      .poll(() => app.evaluate(() => (globalThis as { opened?: string[] }).opened))
      .toEqual([`https://github.com/${REPO}/issues/7`])

    // The chat keeps running while it is hidden: what it prints meanwhile is kept.
    // Typed straight to its terminal, as the keyboard would, while the issue is shown.
    await page.evaluate(
      (id) =>
        (globalThis as unknown as Hecaton).hecaton.request('terminal.write', {
          id,
          data: 'meanwhile\r'
        }),
      terminalId
    )
    await expect.poll(() => scenario.typed().map((typed) => typed.line)).toContain('meanwhile')

    // Selecting the agent shows its terminal again, with that output.
    await agents.getByRole('button', { name: /^Chat 1/ }).click()
    await expect(view).toHaveCount(0)
    await expect(visibleTerminal(page)).toContainText('heard: meanwhile')
    await expect(visibleTerminal(page)).toContainText('heard: hello')
    await expect(row.getByRole('button', { name: 'Mirror figure' })).not.toHaveAttribute(
      'aria-current',
      'true'
    )

    // Enter on the row selects it too, and "Close" returns to the terminal shown before.
    await row.getByRole('button', { name: 'Mirror figure' }).focus()
    await page.keyboard.press('Enter')
    await expect(view.getByRole('heading', { name: '#7 Mirror figure' })).toBeVisible()
    await view.getByRole('button', { name: 'Close' }).click()
    await expect(view).toHaveCount(0)
    await expect(page.locator('[data-terminal-id]:visible')).toHaveAttribute(
      'data-terminal-id',
      terminalId ?? ''
    )
    await expect(visibleTerminal(page)).toContainText('heard: meanwhile')
    await app.close()
  } finally {
    base.cleanup()
    scenario.cleanup()
  }
})

test('follows the list, says when the issue is closed, and wraps a long title', async () => {
  const base = tempFolder('hecaton-issue-follow-')
  const scenario = createFakeScenario({
    gh: rules([issue(3, 'Mirror figure', 'First text.'), issue(4, LONG_WORD, '')])
  })
  try {
    createRepo(base.path, { origin: `https://github.com/${REPO}.git`, originHead: 'main' })
    const { app, page } = await launchApp({ scenario })
    await addProject(app, page, base.path)
    const pane = issuesPane(page)

    // A long unbroken word wraps: "Start" stays in the pane, which never scrolls sideways.
    const long = pane.getByRole('listitem').filter({ hasText: LONG_WORD })
    const start = long.getByRole('button', { name: 'Start', exact: true })
    await expect(start).toBeVisible()
    const paneBox = await pane.boundingBox()
    const startBox = await start.boundingBox()
    expect(startBox && paneBox && startBox.x + startBox.width).toBeLessThanOrEqual(
      (paneBox?.x ?? 0) + (paneBox?.width ?? 0)
    )
    for (const scroller of [pane, pane.locator('.issues')]) {
      expect(await scroller.evaluate((node) => node.scrollWidth - node.clientWidth)).toBe(0)
    }

    // The empty description says so.
    await long.getByRole('button', { name: LONG_WORD }).click()
    await expect(issueView(page)).toContainText('No description.')

    // A refresh that changes the issue changes the view.
    await pane.getByRole('listitem').filter({ hasText: 'Mirror figure' }).click()
    const view = issueView(page)
    await expect(view).toContainText('First text.')
    scenario.setRules('gh', rules([issue(3, 'Mirror figure', 'Second text.')]))
    await pane.getByRole('button', { name: 'Refresh' }).click()
    await expect(view).toContainText('Second text.')

    // Closed: the view says so and keeps the link.
    scenario.setRules('gh', rules([]))
    await pane.getByRole('button', { name: 'Refresh' }).click()
    await expect(view.getByRole('status')).toHaveText('This issue is no longer open.')
    await expect(view.getByRole('heading', { name: '#3 Mirror figure' })).toBeVisible()
    await expect(view.getByRole('link', { name: 'Open on GitHub' })).toHaveAttribute(
      'href',
      `https://github.com/${REPO}/issues/3`
    )
    await expect(view).not.toContainText('Second text.')
    await app.close()
  } finally {
    base.cleanup()
    scenario.cleanup()
  }
})
