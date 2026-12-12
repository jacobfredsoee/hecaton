import { expect, test } from '@playwright/test'
import { writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { launchApp } from './launch'
import { addProject, setup } from './pair-setup'

function clock(ms: number): string {
  const date = new Date(ms)
  return `${String(date.getHours()).padStart(2, '0')}:${String(date.getMinutes()).padStart(2, '0')}`
}

test('shows the session and weekly limits from the status line, once a session has answered', async () => {
  const { base, work, scenario } = setup()
  try {
    // What Claude Code pipes to the status line command after an answer.
    const fiveHourReset = Math.floor((Date.now() + 2 * 60 * 60_000) / 60_000) * 60
    const weekReset = Math.floor((Date.now() + 3 * 24 * 60 * 60_000) / 60_000) * 60
    writeFileSync(
      join(scenario.dir, 'claude-statusline.json'),
      JSON.stringify({
        model: { id: 'claude-opus-5-5' },
        rate_limits: {
          five_hour: { used_percentage: 70, resets_at: fiveHourReset },
          seven_day: { used_percentage: 29, resets_at: weekReset }
        }
      })
    )
    const { app, page } = await launchApp({ scenario })
    const usage = page.getByLabel('Usage')
    await expect(usage).toContainText('Usage shows once a session has answered.')

    await addProject(app, page, work)
    await page.getByRole('button', { name: 'New agent' }).click()
    await page.getByRole('menuitem', { name: /^Chat/ }).click()
    const weekday = new Date(weekReset * 1000).toLocaleDateString('en-US', { weekday: 'long' })
    await expect(usage.getByRole('meter', { name: /^Current session/ })).toHaveAccessibleName(
      `Current session: 70% used, resets at ${clock(fiveHourReset * 1000)}`,
      { timeout: 20_000 }
    )
    await expect(usage.getByRole('meter', { name: /^This week/ })).toHaveAccessibleName(
      `This week: 29% used, resets ${weekday} ${clock(weekReset * 1000)}`
    )
    await expect(usage).toContainText('70%')
    await expect(usage).toContainText('29%')
    // The session was started with the status line, through --settings only.
    const start = scenario.calls().find((call) => call.args[0] === '--bg')
    const settings = JSON.parse(start?.args[start.args.indexOf('--settings') + 1] ?? '{}')
    expect(settings.statusLine.command).toMatch(/statusline\.cjs'? --dir '?\S*usage'?$/)
    await app.close()
  } finally {
    base.cleanup()
    scenario.cleanup()
  }
})
