// Resizing the side panes (#75) and the strip under a team agent's terminal
// (#522): the handles, the terminal refit, and the sizes kept across a restart.

import { expect, test, type Page } from '@playwright/test'
import { execFileSync } from 'node:child_process'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { tempFolder } from '../test/helpers/git'
import { firstTeam, REPORT } from './fix-setup'
import { launchApp } from './launch'
import {
  addProject,
  boxOf,
  item,
  openFakeTerminal,
  setup,
  teamBlock,
  teamStrip,
  terminalText
} from './pair-setup'

/** Every size the fake program in the terminal shown has reported, in order. */
async function reportedSizes(page: Page, label: string): Promise<[number, number][]> {
  const text = (await terminalText(page).textContent()) ?? ''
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

function storedLayout(userDataDir: string): { paneWidths?: unknown; stripHeight?: unknown } {
  try {
    return JSON.parse(readFileSync(join(userDataDir, 'layout.json'), 'utf8'))
  } catch {
    return {}
  }
}

function storedWidths(userDataDir: string): unknown {
  return storedLayout(userDataDir).paneWidths ?? null
}

test('dragging the issue list handle widens it, narrows the terminal, and resizes the program once', async () => {
  const { app, page } = await launchApp()
  try {
    // A program in the terminal that prints its size whenever it changes.
    await openFakeTerminal(page, 'L')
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

/** A question as long as a report may give, 300 characters. */
const LONG_QUESTION =
  `Include archived rows? ${'Archived rows are kept for a year. '.repeat(8)}`.slice(0, 300)

/**
 * A team on #3 with its worker's terminal shown, and a question that needs you
 * as long as a report may give. The issue list is as wide as it goes, so the
 * terminal and the strip are at their narrowest and the strip has more content
 * than it has room for. Returns the worker's session name, which its fake
 * prints its size with.
 */
async function teamWithLongQuestion(page: Page, userDataDir: string): Promise<string> {
  await page.getByRole('separator', { name: 'Resize the issue list' }).focus()
  await page.keyboard.press('End')
  await item(page, 'Ready', 'Mirror figure').getByRole('button', { name: 'Start' }).click()
  await teamBlock(page, 3)
    .getByRole('button', { name: /^Worker/ })
    .click()
  const { record, report } = firstTeam(userDataDir)
  report('worker-1', 'needs-you', '--question', LONG_QUESTION)
  await expect(teamStrip(page).getByRole('alert')).toContainText('Worker asks: Include archived')
  return record().agents.find((agent: { id: string }) => agent.id === 'worker-1').sessionName
}

/** The strip's frame, which holds its handle and scrolls its content (#522). */
const stripFrame = (page: Page) => page.locator('#team-status')
const stripHandle = (page: Page) => page.getByRole('separator', { name: 'Resize the team status' })
const height = async (locator: ReturnType<Page['locator']>): Promise<number> =>
  Math.round((await boxOf(locator)).height)

test('the strip scrolls inside its height, and dragging its handle up resizes the program once', async () => {
  const { work, scenario, cleanup } = setup()
  // The worker's terminal prints its size whenever it changes.
  scenario.attachReportsSize()
  try {
    const { app, page, userDataDir } = await launchApp({ scenario })
    try {
      await addProject(app, page, work)
      const name = await teamWithLongQuestion(page, userDataDir)
      const terminal = page.locator('[data-terminal-id]:visible')
      const frame = stripFrame(page)
      const handle = stripHandle(page)

      // The strip is at its default height, with more content than that: it scrolls.
      await expect(handle).toHaveAttribute('aria-valuenow', '240')
      await expect(handle).toHaveAttribute('aria-orientation', 'horizontal')
      expect(await height(frame)).toBe(240)
      const scroll = frame.locator('.strip-scroll')
      const overflow = (): Promise<number> =>
        scroll.evaluate((element) => element.scrollHeight - element.clientHeight)
      expect(await overflow()).toBeGreaterThan(0)

      // Count from once the terminal has fitted the room the strip leaves it.
      const before = await settledSizes(page, name, (sizes) => {
        const [cols, rows] = sizes.at(-1) ?? [80, 24]
        return cols !== 80 || rows !== 24
      })
      const [colsBefore, rowsBefore] = before.at(-1) ?? [80, 24]
      const terminalBefore = await height(terminal)

      // More content: the strip keeps its height and scrolls further, and so does the terminal.
      const overflowBefore = await overflow()
      // A report with a wrong token is ignored, and the strip says so on a line of its own.
      execFileSync(process.execPath, [
        REPORT,
        'implementing',
        ...['--log', firstTeam(userDataDir).log(), '--agent', 'worker-1', '--role', 'worker'],
        ...['--token', 'wrongtoken0000000000']
      ])
      await expect(teamStrip(page)).toContainText('1 report was rejected')
      await expect.poll(overflow).toBeGreaterThan(overflowBefore)
      expect(await height(frame)).toBe(240)
      expect(await height(terminal)).toBe(terminalBefore)

      const box = await boxOf(handle)
      const x = box.x + box.width / 2
      const y = box.y + box.height / 2
      await page.mouse.move(x, y)
      await page.mouse.down()
      // To less than the strip's content, which is a little lower in Windows' font.
      await page.mouse.move(x, y - 80, { steps: 10 })
      await page.mouse.up()

      await expect.poll(() => height(frame)).toBe(320)
      expect(await height(terminal)).toBe(terminalBefore - 80)
      await expect(handle).toHaveAttribute('aria-valuenow', '320')

      // The program sees the shorter terminal, in one resize for the whole drag.
      const after = await settledSizes(
        page,
        name,
        (sizes) => (sizes.at(-1)?.[1] ?? rowsBefore) < rowsBefore
      )
      expect(after).toHaveLength(before.length + 1)
      expect(after.at(-1)?.[0]).toBe(colsBefore)
      await expect.poll(() => storedLayout(userDataDir).stripHeight).toBe(320)
    } finally {
      await app.close()
    }
  } finally {
    cleanup()
  }
})

test('a key that leaves the strip where it was keeps the chosen height, which comes back when there is room', async () => {
  const { work, scenario, cleanup } = setup()
  try {
    const { app, page, userDataDir } = await launchApp({ scenario })
    try {
      await addProject(app, page, work)
      await teamWithLongQuestion(page, userDataDir)
      const handle = stripHandle(page)
      await expect(handle).toHaveAttribute('aria-valuenow', '240')
      const resize = (width: number, windowHeight: number): Promise<void> =>
        app.evaluate(
          ({ BrowserWindow }, size) =>
            BrowserWindow.getAllWindows()[0]?.setSize(size.width, size.height),
          { width, height: windowHeight }
        )

      // In the shortest window the strip gives up height: it is shown at its largest there.
      await resize(1400, 600)
      await expect
        .poll(async () => Number(await handle.getAttribute('aria-valuenow')))
        .toBeLessThan(240)
      const short = await handle.getAttribute('aria-valuenow')
      await expect(handle).toHaveAttribute('aria-valuemax', short ?? '')

      // End gives it the height it already has: nothing is chosen.
      await handle.focus()
      await page.keyboard.press('End')
      await expect(handle).toHaveAttribute('aria-valuenow', short ?? '')

      // With room again, the chosen height comes back, and the kept one never changed.
      await resize(1400, 900)
      await expect(handle).toHaveAttribute('aria-valuenow', '240')
      expect(await height(stripFrame(page))).toBe(240)
      expect(storedLayout(userDataDir).stripHeight ?? 240).toBe(240)
    } finally {
      await app.close()
    }
  } finally {
    cleanup()
  }
})

test("the strip's handle moves with the keyboard, and the height survives a restart", async () => {
  const { work, scenario, cleanup } = setup()
  // The restart reuses the data folder, so it is the test's own (#333).
  const data = tempFolder('hecaton-e2e-')
  try {
    const first = await launchApp({ scenario, userDataDir: data.path })
    try {
      await addProject(first.app, first.page, work)
      await teamWithLongQuestion(first.page, first.userDataDir)
      const handle = stripHandle(first.page)
      await expect(handle).toHaveAttribute('aria-valuenow', '240')

      // Home gives the strip its smallest height; Up makes it taller, its handle being on top.
      await handle.focus()
      await first.page.keyboard.press('Home')
      await expect(handle).toHaveAttribute('aria-valuenow', '80')
      await first.page.keyboard.press('ArrowUp')
      await first.page.keyboard.press('ArrowUp')
      await first.page.keyboard.press('Shift+ArrowUp')
      await first.page.keyboard.press('ArrowDown')
      await expect(handle).toHaveAttribute('aria-valuenow', String(80 + 16 + 16 + 64 - 16))
      expect(await height(stripFrame(first.page))).toBe(160)
      await expect.poll(() => storedLayout(first.userDataDir).stripHeight).toBe(160)
    } finally {
      await first.app.close()
    }

    const second = await launchApp({ scenario, userDataDir: data.path })
    try {
      await teamBlock(second.page, 3)
        .getByRole('button', { name: /^Worker/ })
        .click()
      const handle = stripHandle(second.page)
      await expect(handle).toHaveAttribute('aria-valuenow', '160')
      expect(await height(stripFrame(second.page))).toBe(160)

      // Double-clicking the handle sets the strip back to its default height.
      await handle.dblclick()
      await expect(handle).toHaveAttribute('aria-valuenow', '240')
      await expect.poll(() => storedLayout(data.path).stripHeight).toBe(240)
    } finally {
      await second.app.close()
    }
  } finally {
    cleanup()
    data.cleanup()
  }
})
