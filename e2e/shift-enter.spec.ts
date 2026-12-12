import { expect, test, type Page } from '@playwright/test'
import { createFakeScenario } from '../test/helpers/fakes'
import { tempFolder } from '../test/helpers/git'
import { launchApp } from './launch'
import { addProject, newChat } from './pair-setup'

// #147: Shift+Enter in a terminal sends ESC and a carriage return, which Claude
// Code reads as a new line, instead of the carriage return Enter sends.

const SLOW = { timeout: 20_000 }

function visibleTerminal(page: Page) {
  return page.locator('[data-terminal-id]:visible')
}

test('Shift+Enter sends a new line to the program, and Enter still sends a carriage return (#147)', async () => {
  test.setTimeout(60_000)
  const base = tempFolder('hecaton-shift-enter-')
  const scenario = createFakeScenario()
  const { app, page } = await launchApp({ scenario })
  try {
    await addProject(app, page, base.path)
    await newChat(page)
    await expect(visibleTerminal(page).locator('.xterm-rows')).toContainText(
      'Attached to hecaton-',
      SLOW
    )

    await visibleTerminal(page).click()
    await page.keyboard.type('first line')
    await page.keyboard.press('Shift+Enter')
    await page.keyboard.type('second line')
    await page.keyboard.press('Enter')

    // The fake `claude attach` reads whole lines from a terminal that ends a
    // line at a carriage return. So the new line reaches it as an ESC at the
    // end of the first line, and Enter ends the second with no ESC. A second
    // carriage return from Shift+Enter would show as an empty line between.
    await expect
      .poll(() => scenario.typed().map(({ line }) => line), SLOW)
      .toEqual(['first line\x1b', 'second line'])
  } finally {
    await app.close()
    base.cleanup()
    scenario.cleanup()
  }
})
