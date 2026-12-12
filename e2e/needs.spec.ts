import { expect, test, type ElectronApplication } from '@playwright/test'
import { execFileSync } from 'node:child_process'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { PROJECT_ROOT, launchApp } from './launch'
import { addProject, item, setup } from './pair-setup'

const REPORT = join(PROJECT_ROOT, 'out', 'cli', 'report.cjs')

interface Recorded {
  notifications: { title: string; body: string }[]
  badges: number[]
}

/** Replaces the system notifications and the Dock badge with a recorder, inside the app. */
async function recordNotifications(app: ElectronApplication): Promise<() => Promise<Recorded>> {
  await app.evaluate(({ app: electronApp, Notification }) => {
    const shown: Electron.Notification[] = []
    const recorded = {
      notifications: [] as { title: string; body: string }[],
      badges: [] as number[]
    }
    Object.assign(globalThis, { recorded, shown })
    Notification.isSupported = () => true
    Notification.prototype.show = function (this: Electron.Notification) {
      shown.push(this)
      recorded.notifications.push({ title: this.title, body: this.body })
    }
    electronApp.setBadgeCount = (count?: number) => {
      recorded.badges.push(count ?? 0)
      return true
    }
  })
  return () => app.evaluate(() => (globalThis as unknown as { recorded: Recorded }).recorded)
}

test('notifies once when an agent needs you, shows the three badges, and clears them', async () => {
  const { base, work, scenario } = setup()
  try {
    const { app, page, userDataDir } = await launchApp({ scenario })
    const recorded = await recordNotifications(app)
    await addProject(app, page, work)
    await item(page, 'Ready', 'Mirror figure').getByRole('button', { name: 'Start' }).click()
    const pair = page.getByRole('region', { name: 'Pair on #3' })
    const worker = pair.getByRole('button', { name: /^Worker/ })
    await expect(worker).toBeVisible()

    const projectId = JSON.parse(readFileSync(join(userDataDir, 'projects.json'), 'utf8'))
      .selectedProjectId as string
    const record = JSON.parse(readFileSync(join(userDataDir, 'pairs', `${projectId}.json`), 'utf8'))
      .pairs[0]
    const log = join(userDataDir, 'events', projectId, `${record.id}.jsonl`)
    const report = (...args: string[]) =>
      execFileSync(process.execPath, [
        REPORT,
        ...args,
        '--log',
        log,
        '--agent',
        'worker-1',
        '--role',
        'worker',
        '--token',
        record.agents[0].token
      ])

    // An agent that asks stops: a busy session is shown as working (#88).
    scenario.updateSession(record.agents[0].sessionId as string, { status: 'idle', state: 'done' })
    report('needs-you', '--question', 'Include archived rows?')
    const tab = page.getByRole('tab', { selected: true })
    await expect(worker.getByRole('img', { name: 'Needs you' })).toBeVisible()
    await expect(tab.getByLabel('1 need you')).toHaveText('1')
    await expect.poll(async () => (await recorded()).badges.at(-1)).toBe(1)
    expect((await recorded()).notifications).toEqual([
      { title: '#3 Mirror figure: Worker asks', body: 'Include archived rows?' }
    ])

    // Still one notification after several polls.
    await page.waitForTimeout(6000)
    expect((await recorded()).notifications).toHaveLength(1)

    // Clicking the notification shows the worker's terminal.
    await page.getByRole('button', { name: 'Add project' }).focus()
    await app.evaluate(() => {
      const { shown } = globalThis as unknown as { shown: Electron.Notification[] }
      shown[0]?.emit('click')
    })
    await expect(worker).toHaveAttribute('data-selected', 'true')
    await expect(page.locator('[data-terminal-id]:visible .xterm-rows')).toContainText(
      /Attached to hecaton-.*-app-3-worker/
    )

    // Answered: the badges clear.
    report('implementing')
    await expect(worker.getByRole('img', { name: 'Needs you' })).toHaveCount(0)
    await expect(tab.getByLabel('1 need you')).toHaveCount(0)
    await expect.poll(async () => (await recorded()).badges.at(-1)).toBe(0)
    expect((await recorded()).notifications).toHaveLength(1)
    await app.close()
  } finally {
    base.cleanup()
    scenario.cleanup()
  }
})
