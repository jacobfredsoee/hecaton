// A terminal's scrollbar after the terminal was hidden and shown again (#188).
// xterm pauses a hidden terminal's renderer, and its scrollbar kept the height
// of a screen it no longer had: the thumb sat at the top and did not scroll.

import { expect, test, type Locator, type Page } from '@playwright/test'
import { join } from 'node:path'
import { createFakeScenario } from '../test/helpers/fakes'
import { createRepo, tempFolder } from '../test/helpers/git'
import { launchApp, PROJECT_ROOT } from './launch'
import { addProject, newChat } from './pair-setup'

const SLOW = { timeout: 20_000 }
const FAKE_TTY = join(PROJECT_ROOT, 'test', 'fakes', 'fake-tty.cjs')

function visibleTerminal(page: Page): Locator {
  return page.locator('[data-terminal-id]:visible')
}

interface Box {
  x: number
  y: number
  width: number
  height: number
}

async function boxOf(locator: Locator): Promise<Box> {
  const box = await locator.boundingBox()
  if (!box) throw new Error('Not on screen')
  return box
}

/** Where a terminal's screen, its scrollbar and the scrollbar's thumb are. */
async function scrollbar(view: Locator): Promise<{ screen: Box; track: Box; thumb: Box }> {
  const [screen, track, thumb] = await Promise.all([
    boxOf(view.locator('.xterm-screen')),
    boxOf(view.locator('.scrollbar.vertical')),
    boxOf(view.locator('.scrollbar.vertical .slider'))
  ])
  return { screen, track, thumb }
}

/** How far the thumb's bottom is above the track's: 0 when the thumb is at the bottom. */
async function thumbAboveBottom(view: Locator): Promise<number> {
  const { track, thumb } = await scrollbar(view)
  return Math.round(track.y + track.height - (thumb.y + thumb.height))
}

/** The scrollbar is as tall as the screen, and its thumb is at the bottom. */
async function expectThumbAtBottom(view: Locator): Promise<void> {
  await expect.poll(() => thumbAboveBottom(view)).toBe(0)
  const { screen, track } = await scrollbar(view)
  expect(Math.round(track.height)).toBe(Math.round(screen.height))
}

/**
 * Moves the pointer to a point on the scrollbar, and waits for the scrollbar
 * to show: until then it lets clicks through, as it fades in on hover.
 */
async function hoverScrollbar(page: Page, view: Locator, x: number, y: number): Promise<void> {
  await page.mouse.move(x, y)
  await expect(view.locator('.scrollbar.vertical')).toHaveClass(/\bvisible\b/)
}

/** Drags the thumb by `distance` pixels, down if positive. */
async function dragThumb(page: Page, view: Locator, distance: number): Promise<void> {
  const { thumb } = await scrollbar(view)
  const x = thumb.x + thumb.width / 2
  const y = thumb.y + thumb.height / 2
  await hoverScrollbar(page, view, x, y)
  await page.mouse.down()
  await page.mouse.move(x, y + distance, { steps: 5 })
  await page.mouse.up()
}

/** Clicks the scrollbar's track just below its top. */
async function clickTrackTop(page: Page, view: Locator): Promise<void> {
  const { track } = await scrollbar(view)
  await hoverScrollbar(page, view, track.x + track.width / 2, track.y + 2)
  await page.mouse.down()
  await page.mouse.up()
}

/** The text of a terminal's top row on screen. */
function topRow(view: Locator): Locator {
  return view.locator('.xterm-rows > div').first()
}

test('a chat shown again after a switch of projects scrolls with its scrollbar (#188)', async () => {
  test.setTimeout(60_000)
  const base = tempFolder('hecaton-scrollbar-')
  const scenario = createFakeScenario()
  // Every chat prints more lines than fit when it attaches, as Claude Code
  // draws its conversation.
  const lines = Array.from({ length: 120 }, (_, index) => `printed ${index + 1}`)
  scenario.attachPrints(`${lines.join('\r\n')}\r\n`)
  const { app, page } = await launchApp({ scenario })
  try {
    for (const name of ['one', 'two']) {
      const folder = join(base.path, name)
      createRepo(folder, {
        origin: `https://github.com/fredsoe-io/${name}.git`,
        originHead: 'main'
      })
      await addProject(app, page, folder)
      await expect(page.getByRole('tab', { name, selected: true })).toBeVisible()
    }
    await page.getByRole('tab', { name: 'one' }).click()
    const title = page.locator('.terminal-title')
    await newChat(page)
    await expect(title).toHaveText('Chat 1', SLOW)
    await expect(visibleTerminal(page).locator('.xterm-rows')).toContainText('printed 120', SLOW)
    await newChat(page)
    await expect(title).toHaveText('Chat 2', SLOW)
    await expect(visibleTerminal(page).locator('.xterm-rows')).toContainText('printed 120', SLOW)

    // Another project and back: the window makes the chats' terminals again,
    // Chat 1's while it is hidden behind Chat 2.
    await page.getByRole('tab', { name: 'two' }).click()
    await expect(page.getByRole('tab', { name: 'two', selected: true })).toBeVisible()
    await page.getByRole('tab', { name: 'one' }).click()
    await expect(title).toHaveText('Chat 2', SLOW)
    await expect(visibleTerminal(page).locator('.xterm-rows')).toContainText('printed 120', SLOW)
    await page
      .getByRole('region', { name: 'Agents' })
      .getByRole('button', { name: /^Chat 1/ })
      .click()
    await expect(title).toHaveText('Chat 1')
    const view = visibleTerminal(page)
    const rows = view.locator('.xterm-rows')
    await expect(rows).toContainText('printed 120', SLOW)

    // The view follows the output, and so does the thumb.
    await expectThumbAtBottom(view)

    // Dragging the thumb to the top scrolls to the first line.
    const { track } = await scrollbar(view)
    await dragThumb(page, view, -track.height)
    await expect(topRow(view)).toContainText('Attached to hecaton-one-chat-1')
    await expect(rows).not.toContainText('printed 120')

    // And back down to the last.
    await dragThumb(page, view, track.height)
    await expect(rows).toContainText('printed 120')
    await expectThumbAtBottom(view)

    // A click on the track near its top scrolls up there too.
    await clickTrackTop(page, view)
    await expect(topRow(view)).toContainText('Attached to hecaton-one-chat-1')
    await expect(rows).not.toContainText('printed 120')

    // While the view follows the output, the thumb stays at the bottom.
    await dragThumb(page, view, track.height)
    await expectThumbAtBottom(view)
    await view.click()
    await page.keyboard.type('after the switch')
    await page.keyboard.press('Enter')
    await expect(rows).toContainText('hecaton-one-chat-1 heard: after the switch')
    await expectThumbAtBottom(view)
  } finally {
    await app.close()
    base.cleanup()
    scenario.cleanup()
  }
})

test('a terminal resized while hidden still follows its output when shown again (#188)', async () => {
  const { app, page } = await launchApp()
  try {
    const open = async (label: string): Promise<void> => {
      await page.getByLabel('Command').fill(`${process.execPath} ${FAKE_TTY} ${label}`)
      await page.getByRole('button', { name: 'Open', exact: true }).click()
      await expect(visibleTerminal(page).locator('.xterm-rows')).toContainText(`${label}:size=`)
    }
    const terminal = page.locator('[data-terminal-id]').first()
    const rows = terminal.locator('.xterm-rows')
    const write = async (data: string): Promise<void> => {
      const id = await terminal.getAttribute('data-terminal-id')
      await page.evaluate(
        ([id, data]) =>
          (
            globalThis as unknown as {
              hecaton: { request(name: string, arg: unknown): Promise<unknown> }
            }
          ).hecaton.request('terminal.write', { id, data }),
        [id, data] as const
      )
    }
    const linesFrom = (first: number, count: number): string =>
      Array.from({ length: count }, (_, index) => `line ${first + index}\r`).join('')

    await open('A')
    await write(linesFrom(1, 100))
    await expect(rows).toContainText('A:got=line 100')
    await expectThumbAtBottom(terminal)

    // Hide it, make the window smaller, and give it more output meanwhile.
    await open('B')
    await expect(terminal).toBeHidden()
    await app.evaluate(({ BrowserWindow }) => {
      const window = BrowserWindow.getAllWindows()[0]
      const [width = 1400, height = 900] = window?.getSize() ?? []
      window?.setSize(width - 200, height - 200)
    })
    await write(linesFrom(101, 20))
    await page.waitForTimeout(300)

    await page.getByRole('tab', { name: 'node', exact: true }).first().click()
    await expect(terminal).toBeVisible()
    // It fits the smaller pane and still shows the latest output.
    await expect(rows).toContainText(/A:size=\d+x\d+\s*$/)
    await expect(rows).toContainText('A:got=line 120')
    await expectThumbAtBottom(terminal)

    // It goes on following the output.
    await write(linesFrom(121, 5))
    await expect(rows).toContainText('A:got=line 125')
    await expectThumbAtBottom(terminal)

    // The thumb scrolls it.
    const { track } = await scrollbar(terminal)
    await dragThumb(page, terminal, -track.height)
    await expect(topRow(terminal)).toContainText('A:size=')
    await expect(rows).not.toContainText('A:got=line 125')
  } finally {
    await app.close()
  }
})
