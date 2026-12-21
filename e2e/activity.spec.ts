// The project tabs show which projects have open agents (#82, #495, #502),
// also on a tab that is not selected: the agents of a running team, or any
// open session, an idle chat too. A ring turns while one of them works, and a
// small, still dot shows while none does (#510).

import { expect, test, type Locator } from '@playwright/test'
import { mkdirSync } from 'node:fs'
import { join } from 'node:path'
import { createRepo, tempFolder } from '../test/helpers/git'
import { firstTeam, mergeableRules } from './fix-setup'
import { launchApp, recordNotifications } from './launch'
import {
  addProject,
  agentsPane,
  autoMergeByDefault,
  item,
  newChat,
  setup,
  stopAgent,
  teamBlock
} from './pair-setup'

const HEAD = 'abc1234567890abcdef1234567890abcdef12345'
const SLOW = { timeout: 20_000 }

/** Whether the mark moves: its animation, `none` when it stands still. */
const moves = (icon: Locator, animation: string) =>
  expect(icon.locator('svg')).toHaveCSS('animation-name', animation)

test("shows a running team's open agents on its tab while another project is selected", async () => {
  test.setTimeout(120_000)
  const { base, work, scenario, cleanup } = setup()
  try {
    // A second project, "shop", with nothing running in it.
    const shop = createRepo(join(base.path, 'shop'), {
      origin: 'https://github.com/fredsoe-io/shop.git',
      originHead: 'main',
      commit: true
    })
    const { app, page, userDataDir } = await launchApp({ scenario })
    // No system notification reaches your screen from this test.
    await recordNotifications(app)
    await addProject(app, page, work)

    // Auto-merge, so the pair finishes while the other project is selected.
    await autoMergeByDefault(page)

    await item(page, 'Ready', 'Mirror figure').getByRole('button', { name: 'Start' }).click()
    const pair = teamBlock(page, 3)
    await expect(pair.getByRole('button', { name: /^Worker/ })).toBeVisible()

    const { record, report } = firstTeam(userDataDir)
    const sessionOf = (agent: string): string =>
      record().agents.find((candidate: { id: string }) => candidate.id === agent).sessionId

    // GitHub as the pull request needs it to merge: open, green, mergeable on HEAD.
    scenario.setRules('gh', [
      { argsPrefix: ['issue', 'list', '-R', 'fredsoe-io/shop'], stdout: '[]' },
      { argsPrefix: ['pr', 'list', '-R', 'fredsoe-io/shop'], stdout: '[]' },
      ...mergeableRules(record().branch, HEAD, [
        { name: 'Checks', bucket: 'pass', state: 'SUCCESS' }
      ]),
      ...scenario.rules('gh')
    ])

    // Select the other project: the pair's project shows its working agent, the other nothing.
    await addProject(app, page, shop)
    const tabs = page.getByRole('tablist', { name: 'Projects' })
    const shopTab = tabs.getByRole('tab', { name: 'shop' })
    const workTab = tabs.getByRole('tab', { name: 'work' })
    await expect(shopTab).toHaveAttribute('aria-selected', 'true')
    await expect(shopTab.getByRole('img')).toHaveCount(0)
    const icon = workTab.getByRole('img', { name: /open/ })
    await expect(icon).toHaveAccessibleName('1 agent open, 1 working', SLOW)
    await expect(icon).toHaveAttribute('title', '1 agent open, 1 working')
    // The worker works: the ring turns (#510).
    await expect(icon).toHaveAttribute('data-state', 'working')
    await moves(icon, 'activity-turn')

    // With "reduce motion" on, it stands still.
    await page.emulateMedia({ reducedMotion: 'reduce' })
    await moves(icon, 'none')
    await page.emulateMedia({ reducedMotion: 'no-preference' })
    await moves(icon, 'activity-turn')

    // The worker opens its pull request and waits; the reviewer starts and works.
    report('worker-1', 'pr-opened', '--pr', '12', '--sha', HEAD)
    report('worker-1', 'waiting')
    scenario.updateSession(sessionOf('worker-1'), { status: 'idle', state: 'done' })
    await expect.poll(() => record().agents.length, SLOW).toBe(2)
    await expect.poll(() => sessionOf('reviewer-1'), SLOW).toBeTruthy()
    await expect(icon).toHaveAccessibleName('2 agents open, 1 working', SLOW)
    await expect(icon).toHaveAttribute('title', '2 agents open, 1 working')
    await expect(icon).toHaveAttribute('data-state', 'working')

    // Everyone waits: both sessions still run, so both agents are still open,
    // and the ring gives way to a still dot (#510).
    scenario.updateSession(sessionOf('reviewer-1'), { status: 'idle', state: 'done' })
    await expect(icon).toHaveAccessibleName('2 agents open', SLOW)
    await expect(icon).toHaveAttribute('title', '2 agents open')
    await expect(icon).toHaveAttribute('data-state', 'idle')
    await moves(icon, 'none')

    // Something needs you too: the count sits next to the dot. The count is a
    // number, the dot has none, so they differ by more than colour.
    report('worker-1', 'needs-you', '--question', 'Include archived rows?')
    const count = workTab.getByLabel('1 need you')
    await expect(count).toHaveText('1', SLOW)
    await expect(icon).toHaveAccessibleName('2 agents open')
    await expect(icon).toHaveText('')
    report('worker-1', 'waiting')
    await expect(count).toHaveCount(0, SLOW)

    // Approved and merged with no click: the pair is done and the mark goes away.
    report('reviewer-1', 'verdict', '--verdict', 'approve', '--sha', HEAD)
    await expect(workTab.getByRole('img')).toHaveCount(0, { timeout: 30_000 })
    expect(record().status).not.toBe('running')
    await expect(shopTab).toHaveAttribute('aria-selected', 'true')
    // The clean-up after the merge runs git in the repo: let it finish before the repo goes.
    await expect.poll(() => record().status, { timeout: 30_000 }).toBe('done')
    await app.close()
  } finally {
    cleanup()
  }
})

test('shows an idle chat as a still dot on its tab, until it is stopped (#495, #502, #510)', async () => {
  test.setTimeout(90_000)
  const base = tempFolder('hecaton-activity-chat-')
  try {
    const work = join(base.path, 'work')
    const shop = join(base.path, 'shop')
    mkdirSync(work)
    mkdirSync(shop)
    const { app, page } = await launchApp()
    // No system notification reaches your screen from this test.
    await recordNotifications(app)
    await addProject(app, page, work)

    // A chat from the agent bar, which the fake `claude` leaves idle: it waits for you.
    await newChat(page)
    const pane = agentsPane(page)
    const top = pane.getByRole('list', { name: 'Agents', exact: true })
    await expect(top.getByRole('button', { name: /^Chat 1/ })).toContainText('idle')

    // Select the other project: the chat's project shows a still dot for its one open agent.
    await addProject(app, page, shop)
    const tabs = page.getByRole('tablist', { name: 'Projects' })
    const shopTab = tabs.getByRole('tab', { name: 'shop' })
    const workTab = tabs.getByRole('tab', { name: 'work' })
    await expect(shopTab).toHaveAttribute('aria-selected', 'true')
    await expect(shopTab.getByRole('img')).toHaveCount(0)
    const icon = workTab.getByRole('img')
    await expect(icon).toHaveAccessibleName('1 agent open', SLOW)
    await expect(icon).toHaveAttribute('title', '1 agent open')
    await expect(icon).toHaveAttribute('data-state', 'idle')
    await moves(icon, 'none')
    await expect(icon).toHaveText('')

    // Stopped, the chat moves to Done, and the dot goes.
    await workTab.click()
    await expect(workTab).toHaveAttribute('aria-selected', 'true')
    await stopAgent(page, 'Chat 1')
    await expect(top.getByRole('button', { name: /^Chat 1/ })).toHaveCount(0)
    await expect(pane.locator('details.agents-done summary')).toHaveText('Done (1)')
    await expect(workTab.getByRole('img')).toHaveCount(0, SLOW)
    await app.close()
  } finally {
    base.cleanup()
  }
})
