// A terminal's scrollbar after the terminal was hidden and shown again (#188).
// xterm pauses a hidden terminal's renderer, and its scrollbar kept the height
// of a screen it no longer had: the thumb sat at the top and did not scroll.

import { expect, test, type ElectronApplication, type Locator, type Page } from '@playwright/test'
import { join } from 'node:path'
import { createFakeScenario, type FakeScenario } from '../test/helpers/fakes'
import { createRepo, tempFolder } from '../test/helpers/git'
import { launchApp } from './launch'
import {
  addProject,
  agentsPane,
  boxOf,
  newChat,
  openFakeTerminal,
  shownTerminal,
  terminalText,
  typeLine,
  writeToTerminal
} from './pair-setup'

const SLOW = { timeout: 20_000 }
interface Box {
  x: number
  y: number
  width: number
  height: number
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

/**
 * How far a terminal is from filling its pane with a scrollbar that fits: the
 * rows its pane has room for below the screen, how much taller the scrollbar
 * is than the screen, and how far the thumb's bottom is above the
 * scrollbar's. All 0 when the screen fills the pane, the scrollbar is as tall
 * as the screen and the thumb is at the bottom.
 */
async function scrollbarOff(
  view: Locator
): Promise<{ rows: number; height: number; thumb: number }> {
  const [{ screen, track, thumb }, pane, row] = await Promise.all([
    scrollbar(view),
    boxOf(view),
    boxOf(topRow(view))
  ])
  return {
    rows: Math.floor((pane.height - screen.height) / row.height),
    height: Math.round(track.height - screen.height),
    thumb: Math.round(track.y + track.height - (thumb.y + thumb.height))
  }
}

/**
 * The terminal fills its pane, the scrollbar is as tall as its screen, and the
 * thumb is at the bottom. All three are polled together (#500): a terminal
 * shown again has the screen and scrollbar of its old size until it fits its
 * pane, and its scrollbar syncs to the new size a frame or more after that.
 */
async function expectThumbAtBottom(view: Locator): Promise<void> {
  await expect.poll(() => scrollbarOff(view)).toEqual({ rows: 0, height: 0, thumb: 0 })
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

/** The part of the window `frames` uses: the e2e files have no DOM types. */
interface FrameWindow {
  requestAnimationFrame(callback: () => void): number
}

/** Waits until the window has drawn `count` frames. */
async function frames(page: Page, count: number): Promise<void> {
  await page.evaluate(async (count) => {
    const window = globalThis as unknown as FrameWindow
    for (let frame = 0; frame < count; frame += 1) {
      await new Promise<void>((resolve) => window.requestAnimationFrame(resolve))
    }
  }, count)
}

/** The text of a terminal's top row on screen. */
function topRow(view: Locator): Locator {
  return view.locator('.xterm-rows > div').first()
}

/** Makes the window 200 pixels narrower and lower. */
async function shrinkWindow(app: ElectronApplication): Promise<void> {
  await app.evaluate(({ BrowserWindow }) => {
    const window = BrowserWindow.getAllWindows()[0]
    const [width = 1400, height = 900] = window?.getSize() ?? []
    window?.setSize(width - 200, height - 200)
  })
}

/**
 * A fake `claude` whose every chat prints more lines than fit when it
 * attaches, as Claude Code draws its conversation.
 */
function printingChats(): FakeScenario {
  const scenario = createFakeScenario()
  const lines = Array.from({ length: 120 }, (_, index) => `printed ${index + 1}`)
  scenario.attachPrints(`${lines.join('\r\n')}\r\n`)
  return scenario
}

/**
 * Adds the projects one and two, opens Chat 1 and Chat 2 in one, then goes
 * to two and back: the window makes the chats' terminals again, Chat 1's
 * while it is hidden behind Chat 2.
 */
async function makeChatsAgain(app: ElectronApplication, page: Page, base: string): Promise<void> {
  for (const name of ['one', 'two']) {
    const folder = join(base, name)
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
  await expect(terminalText(page)).toContainText('printed 120', SLOW)
  await newChat(page)
  await expect(title).toHaveText('Chat 2', SLOW)
  await expect(terminalText(page)).toContainText('printed 120', SLOW)

  await page.getByRole('tab', { name: 'two' }).click()
  await expect(page.getByRole('tab', { name: 'two', selected: true })).toBeVisible()
  await page.getByRole('tab', { name: 'one' }).click()
  await expect(title).toHaveText('Chat 2', SLOW)
  await expect(terminalText(page)).toContainText('printed 120', SLOW)
}

/** Shows a chat by its row in the agents pane. Returns its terminal. */
async function showChat(page: Page, chat: string): Promise<Locator> {
  await agentsPane(page)
    .getByRole('button', { name: new RegExp(`^${chat}`) })
    .click()
  await expect(page.locator('.terminal-title')).toHaveText(chat)
  const view = shownTerminal(page)
  await expect(view).toBeVisible()
  return view
}

/**
 * Shows a chat as on a busy Mac, where xterm sees a terminal on screen again
 * a frame or more after the window does (#500): xterm's screens are kept out
 * of sight until the window has drawn the chat for a few frames. Returns its
 * terminal.
 */
async function showChatLate(page: Page, chat: string): Promise<Locator> {
  const screens = page.locator('.xterm-screen')
  await screens.evaluateAll((elements) => {
    for (const element of elements) element.style.display = 'none'
  })
  const view = await showChat(page, chat)
  await frames(page, 3)
  await screens.evaluateAll((elements) => {
    for (const element of elements) element.style.display = ''
  })
  return view
}

test('a chat shown again after a switch of projects scrolls with its scrollbar (#188)', async () => {
  test.setTimeout(60_000)
  const base = tempFolder('hecaton-scrollbar-')
  const scenario = printingChats()
  const { app, page } = await launchApp({ scenario })
  try {
    await makeChatsAgain(app, page, base.path)
    const view = await showChat(page, 'Chat 1')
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
    await typeLine(page, 'after the switch')
    await expect(rows).toContainText('hecaton-one-chat-1 heard: after the switch')
    await expectThumbAtBottom(view)
  } finally {
    await app.close()
    base.cleanup()
    scenario.cleanup()
  }
})

test('a chat shown again follows its output with a scrollbar as tall as its screen, also when xterm draws it late (#500)', async () => {
  test.setTimeout(60_000)
  const base = tempFolder('hecaton-scrollbar-')
  const scenario = printingChats()
  const { app, page } = await launchApp({ scenario })
  try {
    await makeChatsAgain(app, page, base.path)
    // Chat 1's new xterm took its program's size while hidden. The scrollbar
    // syncs to the pane's once xterm draws it, not before.
    let view = await showChatLate(page, 'Chat 1')
    await expect(view.locator('.xterm-rows')).toContainText('printed 120')
    await expectThumbAtBottom(view)

    // Hidden while the window gets smaller, Chat 1 fits the smaller pane
    // once xterm draws it, and before that its scrollbar does not scroll the
    // view.
    await showChat(page, 'Chat 2')
    await shrinkWindow(app)
    view = await showChatLate(page, 'Chat 1')
    await expect(view.locator('.xterm-rows')).toContainText('printed 120')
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
      await openFakeTerminal(page, label)
      await expect(terminalText(page)).toContainText(`${label}:size=`)
    }
    const terminal = page.locator('[data-terminal-id]').first()
    const rows = terminal.locator('.xterm-rows')
    const linesFrom = (first: number, count: number): string =>
      Array.from({ length: count }, (_, index) => `line ${first + index}\r`).join('')

    await open('A')
    await writeToTerminal(terminal, linesFrom(1, 100))
    await expect(rows).toContainText('A:got=line 100')
    await expectThumbAtBottom(terminal)

    // Hide it, make the window smaller, and give it more output meanwhile.
    await open('B')
    await expect(terminal).toBeHidden()
    await shrinkWindow(app)
    await writeToTerminal(terminal, linesFrom(101, 20))
    await page.waitForTimeout(300)

    await page.getByRole('tab', { name: 'node', exact: true }).first().click()
    await expect(terminal).toBeVisible()
    // It fits the smaller pane and still shows the latest output.
    await expect(rows).toContainText(/A:size=\d+x\d+\s*$/)
    await expect(rows).toContainText('A:got=line 120')
    await expectThumbAtBottom(terminal)

    // It goes on following the output.
    await writeToTerminal(terminal, linesFrom(121, 5))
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
