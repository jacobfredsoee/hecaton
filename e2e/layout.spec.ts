// Resizing the side panes (#75): the handles, the terminal refit, and the
// widths kept across a restart.

import { expect, test, type Locator, type Page } from '@playwright/test'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { launchApp, PROJECT_ROOT } from './launch'

const FAKE_TTY = join(PROJECT_ROOT, 'test', 'fakes', 'fake-tty.cjs')

async function width(locator: Locator): Promise<number> {
  const box = await locator.boundingBox()
  if (!box) throw new Error('Not on screen')
  return Math.round(box.width)
}

/** Every size the fake program has reported, in order. */
async function reportedSizes(page: Page, label: string): Promise<[number, number][]> {
  const text = (await page.locator('[data-terminal-id] .xterm-rows').first().textContent()) ?? ''
  return [...text.matchAll(new RegExp(`${label}:size=(\\d+)x(\\d+)`, 'g'))].map((match) => [
    Number(match[1]),
    Number(match[2])
  ])
}

function storedWidths(userDataDir: string): unknown {
  try {
    return JSON.parse(readFileSync(join(userDataDir, 'layout.json'), 'utf8')).paneWidths
  } catch {
    return null
  }
}

test('dragging the issue list handle widens it, narrows the terminal, and resizes the program once', async () => {
  const { app, page } = await launchApp()
  try {
    // A program in the terminal that prints its size whenever it changes.
    await page.getByLabel('Command').fill(`${process.execPath} ${FAKE_TTY} L`)
    await page.getByRole('button', { name: 'Open', exact: true }).click()
    await expect
      .poll(async () => (await reportedSizes(page, 'L')).at(-1)?.[0], { timeout: 15_000 })
      .not.toBe(80)
    // Let the first fit settle before counting.
    await page.waitForTimeout(300)
    const before = await reportedSizes(page, 'L')
    const [colsBefore, rowsBefore] = before.at(-1) ?? [0, 0]

    const issues = page.locator('#pane-issues')
    const terminal = page.getByRole('region', { name: 'Terminal' })
    const issuesBefore = await width(issues)
    const terminalBefore = await width(terminal)
    expect(issuesBefore).toBe(320)

    const handle = page.getByRole('separator', { name: 'Resize the issue list' })
    const box = await handle.boundingBox()
    if (!box) throw new Error('The handle is not on screen')
    const x = box.x + box.width / 2
    const y = box.y + box.height / 2
    await page.mouse.move(x, y)
    await page.mouse.down()
    await page.mouse.move(x - 150, y, { steps: 15 })
    await page.mouse.up()

    await expect.poll(() => width(issues)).toBe(issuesBefore + 150)
    expect(await width(terminal)).toBe(terminalBefore - 150)
    await expect(handle).toHaveAttribute('aria-valuenow', String(issuesBefore + 150))

    // The program sees the narrower terminal, in one resize for the whole drag.
    await expect
      .poll(async () => (await reportedSizes(page, 'L')).at(-1)?.[0], { timeout: 15_000 })
      .toBeLessThan(colsBefore)
    await page.waitForTimeout(500)
    const after = await reportedSizes(page, 'L')
    expect(after).toHaveLength(before.length + 1)
    expect(after.at(-1)?.[1]).toBe(rowsBefore)
  } finally {
    await app.close()
  }
})

test('the handles move with the keyboard, and the widths survive a restart', async () => {
  const first = await launchApp()
  const { userDataDir } = first
  try {
    const agentsHandle = first.page.getByRole('separator', { name: 'Resize the agents pane' })
    const issuesHandle = first.page.getByRole('separator', { name: 'Resize the issue list' })
    await expect(agentsHandle).toHaveAttribute('aria-valuenow', '240')
    await expect(agentsHandle).toHaveAttribute('aria-valuemin', '180')

    // Right widens the agents pane; Left widens the issue list, whose handle is on its left.
    await agentsHandle.focus()
    await first.page.keyboard.press('ArrowRight')
    await first.page.keyboard.press('ArrowRight')
    await first.page.keyboard.press('Shift+ArrowRight')
    await expect(agentsHandle).toHaveAttribute('aria-valuenow', String(240 + 16 + 16 + 64))
    await issuesHandle.focus()
    await first.page.keyboard.press('ArrowLeft')
    await first.page.keyboard.press('ArrowLeft')
    await expect(issuesHandle).toHaveAttribute('aria-valuenow', String(320 + 32))
    expect(await width(first.page.locator('#pane-agents'))).toBe(336)
    expect(await width(first.page.locator('#pane-issues'))).toBe(352)

    await expect.poll(() => storedWidths(userDataDir)).toEqual({ agents: 336, issues: 352 })
  } finally {
    await first.app.close()
  }

  const second = await launchApp({ userDataDir })
  try {
    const agentsHandle = second.page.getByRole('separator', { name: 'Resize the agents pane' })
    await expect(agentsHandle).toHaveAttribute('aria-valuenow', '336')
    await expect(
      second.page.getByRole('separator', { name: 'Resize the issue list' })
    ).toHaveAttribute('aria-valuenow', '352')
    expect(await width(second.page.locator('#pane-agents'))).toBe(336)
    expect(await width(second.page.locator('#pane-issues'))).toBe(352)

    // Double-clicking a handle sets that pane back to its default; the other keeps its width.
    await agentsHandle.dblclick()
    await expect(agentsHandle).toHaveAttribute('aria-valuenow', '240')
    await expect.poll(() => storedWidths(userDataDir)).toEqual({ agents: 240, issues: 352 })
  } finally {
    await second.app.close()
  }
})
