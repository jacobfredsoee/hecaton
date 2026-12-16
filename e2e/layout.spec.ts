// Resizing the side panes (#75): the handles, the terminal refit, and the
// widths kept across a restart.

import { expect, test, type Page } from '@playwright/test'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { tempFolder } from '../test/helpers/git'
import { launchApp, PROJECT_ROOT } from './launch'
import { boxOf } from './pair-setup'

const FAKE_TTY = join(PROJECT_ROOT, 'test', 'fakes', 'fake-tty.cjs')

/** Every size the fake program has reported, in order. */
async function reportedSizes(page: Page, label: string): Promise<[number, number][]> {
  const text = (await page.locator('[data-terminal-id] .xterm-rows').first().textContent()) ?? ''
  return [...text.matchAll(new RegExp(`${label}:size=(\\d+)x(\\d+)`, 'g'))].map((match) => [
    Number(match[1]),
    Number(match[2])
  ])
}

/**
 * The sizes the fake program has reported, once `done` holds for them and no
 * new size has arrived for a while: two reads 300 ms apart find the same list.
 * A slow first fit can then not add a size after the test has counted.
 */
async function settledSizes(
  page: Page,
  label: string,
  done: (sizes: [number, number][]) => boolean
): Promise<[number, number][]> {
  let sizes: [number, number][] = []
  let previous: string | null = null
  await expect
    .poll(
      async () => {
        sizes = await reportedSizes(page, label)
        const current = JSON.stringify(sizes)
        const settled = current === previous && done(sizes)
        previous = current
        return settled
      },
      { timeout: 15_000, intervals: [300] }
    )
    .toBe(true)
  return sizes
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
    await expect(page.locator('[data-terminal-id] .xterm-rows').first()).toContainText('L:size=', {
      timeout: 15_000
    })
    // The program starts at 80x24. Count from once the terminal has fitted its pane.
    const before = await settledSizes(page, 'L', (sizes) => {
      const [cols, rows] = sizes.at(-1) ?? [80, 24]
      return cols !== 80 || rows !== 24
    })
    const [colsBefore, rowsBefore] = before.at(-1) ?? [80, 24]

    const issues = page.locator('#pane-issues')
    const terminal = page.getByRole('region', { name: 'Terminal' })
    const issuesBefore = Math.round((await boxOf(issues)).width)
    const terminalBefore = Math.round((await boxOf(terminal)).width)
    expect(issuesBefore).toBe(320)

    const handle = page.getByRole('separator', { name: 'Resize the issue list' })
    const box = await boxOf(handle)
    const x = box.x + box.width / 2
    const y = box.y + box.height / 2
    await page.mouse.move(x, y)
    await page.mouse.down()
    await page.mouse.move(x - 150, y, { steps: 15 })
    await page.mouse.up()

    await expect.poll(async () => Math.round((await boxOf(issues)).width)).toBe(issuesBefore + 150)
    expect(Math.round((await boxOf(terminal)).width)).toBe(terminalBefore - 150)
    await expect(handle).toHaveAttribute('aria-valuenow', String(issuesBefore + 150))

    // The program sees the narrower terminal, in one resize for the whole drag.
    const after = await settledSizes(
      page,
      'L',
      (sizes) => (sizes.at(-1)?.[0] ?? colsBefore) < colsBefore
    )
    expect(after).toHaveLength(before.length + 1)
    expect(after.at(-1)?.[1]).toBe(rowsBefore)
  } finally {
    await app.close()
  }
})

test('the handles move with the keyboard, and the widths survive a restart', async () => {
  // The restart reuses the data folder, so it is the test's own (#333).
  const data = tempFolder('hecaton-e2e-')
  const first = await launchApp({ userDataDir: data.path })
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
    expect(Math.round((await boxOf(first.page.locator('#pane-agents'))).width)).toBe(336)
    expect(Math.round((await boxOf(first.page.locator('#pane-issues'))).width)).toBe(352)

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
    expect(Math.round((await boxOf(second.page.locator('#pane-agents'))).width)).toBe(336)
    expect(Math.round((await boxOf(second.page.locator('#pane-issues'))).width)).toBe(352)

    // Double-clicking a handle sets that pane back to its default; the other keeps its width.
    await agentsHandle.dblclick()
    await expect(agentsHandle).toHaveAttribute('aria-valuenow', '240')
    await expect.poll(() => storedWidths(userDataDir)).toEqual({ agents: 240, issues: 352 })
  } finally {
    await second.app.close()
    data.cleanup()
  }
})
