// The project tabs show which projects have something running (#82), also on
// a tab that is not selected.

import { expect, test, type Locator } from '@playwright/test'
import { execFileSync } from 'node:child_process'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import type { FakeRule } from '../test/helpers/fakes'
import { createRepo } from '../test/helpers/git'
import { PROJECT_ROOT, launchApp } from './launch'
import { addProject, item, setup } from './pair-setup'

const REPORT = join(PROJECT_ROOT, 'out', 'cli', 'report.cjs')
const HEAD = 'abc1234567890abcdef1234567890abcdef12345'
const SLOW = { timeout: 20_000 }

/** Whether the icon moves: its animation, `none` when it stands still. */
const moves = (icon: Locator, animation: string) =>
  expect(icon.locator('svg')).toHaveCSS('animation-name', animation)

test('shows a running pair on its project tab while another project is selected', async () => {
  test.setTimeout(120_000)
  const { base, work, scenario } = setup()
  try {
    // A second project, "shop", with nothing running in it.
    const shop = createRepo(join(base.path, 'shop'), {
      origin: 'https://github.com/fredsoe-io/shop.git',
      originHead: 'main',
      commit: true
    })
    const { app, page, userDataDir } = await launchApp({ scenario })
    // No system notification reaches your screen from this test.
    await app.evaluate(({ Notification }) => {
      Notification.prototype.show = () => {}
    })
    await addProject(app, page, work)

    // Auto-merge, so the pair finishes while the other project is selected.
    await page.getByRole('button', { name: 'Settings', exact: true }).click()
    const settings = page.getByRole('dialog', { name: 'Project settings' })
    await settings.getByLabel('Auto-merge by default').check()
    await settings.getByRole('button', { name: 'Save' }).click()
    await expect(settings).toHaveCount(0)

    await item(page, 'Ready', 'Mirror figure').getByRole('button', { name: 'Start' }).click()
    const pair = page.getByRole('region', { name: 'Pair on #3' })
    await expect(pair.getByRole('button', { name: /^Worker/ })).toBeVisible()

    const projectId = JSON.parse(readFileSync(join(userDataDir, 'projects.json'), 'utf8'))
      .selectedProjectId as string
    const record = () =>
      JSON.parse(readFileSync(join(userDataDir, 'pairs', `${projectId}.json`), 'utf8')).pairs[0]
    const sessionOf = (agent: string): string =>
      record().agents.find((candidate: { id: string }) => candidate.id === agent).sessionId
    const report = (agent: 'worker-1' | 'reviewer-1', ...args: string[]) => {
      const { role, token } = record().agents.find(
        (candidate: { id: string }) => candidate.id === agent
      )
      const log = join(userDataDir, 'events', projectId, `${record().id}.jsonl`)
      execFileSync(process.execPath, [
        REPORT,
        ...args,
        '--log',
        log,
        '--agent',
        agent,
        '--role',
        role,
        '--token',
        token
      ])
    }

    // GitHub as the pull request needs it to merge: open, green, mergeable on HEAD.
    const pullRequest = {
      number: 12,
      state: 'OPEN',
      headRefName: record().branch,
      headRefOid: HEAD,
      isDraft: false,
      mergeable: 'MERGEABLE',
      url: 'https://github.com/fredsoe-io/app/pull/12'
    }
    scenario.setRules('gh', [
      { argsPrefix: ['issue', 'list', '-R', 'fredsoe-io/shop'], stdout: '[]' },
      { argsPrefix: ['pr', 'list', '-R', 'fredsoe-io/shop'], stdout: '[]' },
      {
        argsPrefix: ['pr', 'list', '-R', 'fredsoe-io/app', '--head'],
        stdout: JSON.stringify([pullRequest])
      },
      {
        argsPrefix: ['pr', 'view', '12', '-R', 'fredsoe-io/app'],
        stdout: JSON.stringify(pullRequest)
      },
      {
        argsPrefix: ['pr', 'checks', '12'],
        stdout: JSON.stringify([
          { name: 'Checks', bucket: 'pass', state: 'SUCCESS', workflow: 'CI', link: '' }
        ])
      },
      {
        argsPrefix: ['run', 'list', '-R', 'fredsoe-io/app', '--branch', 'main'],
        stdout: JSON.stringify([
          { status: 'completed', conclusion: 'success', headSha: 'f00', url: 'u' }
        ])
      },
      { argsPrefix: ['pr', 'merge', '12'], stdout: '' },
      ...(JSON.parse(readFileSync(join(scenario.dir, 'gh.json'), 'utf8')) as FakeRule[])
    ])

    // Select the other project: the pair's project shows it runs, the other does not.
    await addProject(app, page, shop)
    const tabs = page.getByRole('tablist', { name: 'Projects' })
    const shopTab = tabs.getByRole('tab', { name: 'shop' })
    const workTab = tabs.getByRole('tab', { name: 'work' })
    await expect(shopTab).toHaveAttribute('aria-selected', 'true')
    await expect(shopTab.getByRole('img')).toHaveCount(0)
    const icon = workTab.getByRole('img', { name: /running/ })
    await expect(icon).toHaveAccessibleName('1 pair running, 1 agent working', SLOW)
    await expect(icon).toHaveAttribute('title', '1 pair running, 1 agent working')
    await expect(icon).toHaveAttribute('data-state', 'working')
    await moves(icon, 'activity-turn')

    // With "reduce motion" on, it does not move.
    await page.emulateMedia({ reducedMotion: 'reduce' })
    await moves(icon, 'none')
    await page.emulateMedia({ reducedMotion: 'no-preference' })

    // The worker opens its pull request and waits; the reviewer starts and works.
    report('worker-1', 'pr-opened', '--pr', '12', '--sha', HEAD)
    report('worker-1', 'waiting')
    scenario.updateSession(sessionOf('worker-1'), { status: 'idle', state: 'done' })
    await expect.poll(() => record().agents.length, SLOW).toBe(2)
    await expect.poll(() => sessionOf('reviewer-1'), SLOW).toBeTruthy()
    await expect(icon).toHaveAccessibleName('1 pair running, 1 agent working', SLOW)

    // Everyone waits: the icon stands still.
    scenario.updateSession(sessionOf('reviewer-1'), { status: 'idle', state: 'done' })
    await expect(icon).toHaveAccessibleName('1 pair running, all agents waiting', SLOW)
    await expect(icon).toHaveAttribute('data-state', 'waiting')
    await moves(icon, 'none')

    // Something needs you too: the count sits next to the icon. The count is a
    // number, the icon has none, so they differ by more than colour.
    report('worker-1', 'needs-you', '--question', 'Include archived rows?')
    const count = workTab.getByLabel('1 need you')
    await expect(count).toHaveText('1', SLOW)
    await expect(icon).toBeVisible()
    await expect(icon).toHaveText('')
    report('worker-1', 'waiting')
    await expect(count).toHaveCount(0, SLOW)

    // Approved and merged with no click: the pair is done and the icon goes away.
    report('reviewer-1', 'verdict', '--verdict', 'approve', '--sha', HEAD)
    await expect(workTab.getByRole('img')).toHaveCount(0, { timeout: 30_000 })
    expect(record().status).not.toBe('running')
    await expect(shopTab).toHaveAttribute('aria-selected', 'true')
    // The clean-up after the merge runs git in the repo: let it finish before the repo goes.
    await expect.poll(() => record().status, { timeout: 30_000 }).toBe('done')
    await app.close()
  } finally {
    base.cleanup()
    scenario.cleanup()
  }
})
