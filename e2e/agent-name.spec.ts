import { expect, test } from '@playwright/test'
import { existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { createFakeScenario, flagValue } from '../test/helpers/fakes'
import { tempFolder } from '../test/helpers/git'
import { firstTeam, script } from './fix-setup'
import { launchApp, recordNotifications } from './launch'
import {
  addProject,
  agentBar,
  agentsPane,
  item,
  setup,
  stopAgent,
  teamBlock,
  terminalText,
  typeLine
} from './pair-setup'

// #532: every agent names itself from what it is about, with the command its
// brief gives it, as a chat does (#144): here an agent from the agent bar and
// an agent of a team. Its role stays on the line under its name.

const SLOW = { timeout: 20_000 }
const ALLOWED = /^Bash\(node \S*[\\/]out[\\/]cli[\\/]chat-name\.cjs'? \*\)$/
const COMMAND =
  /^node \S*[\\/]out[\\/]cli[\\/]chat-name\.cjs'? --file '?\S*[\\/]chat-names[\\/]([0-9a-f]{32})\.json'? "<name>"$/m

test('an agent from the bar names itself, keeps the name until it is removed, and shows its role under it', async () => {
  // A launch, typing, a stop, a restart from Done and a second launch.
  test.setTimeout(120_000)
  const base = tempFolder('hecaton-agent-name-')
  const data = tempFolder('hecaton-agent-name-data-')
  const scenario = createFakeScenario()
  // The fake reviewer names itself when it is asked about the queue fix.
  script(scenario, [
    { role: 'reviewer', on: 'queue fix', reports: [], chatName: '  Queue fix review  ' }
  ])
  const first = await launchApp({ scenario, userDataDir: data.path })
  try {
    const { app, userDataDir } = first
    let page = first.page
    await addProject(app, page, base.path)
    await agentBar(page).getByRole('button', { name: 'Reviewer', exact: true }).click()
    let pane = agentsPane(page)
    await expect(pane.getByRole('button', { name: /^Reviewer/ })).toContainText('idle')
    // Until it names itself, the name the app gives it, with its role on the line under it.
    await expect(pane.getByLabel('Type and model of Reviewer')).toHaveText(/^Reviewer/)

    // Started with the naming part at the end of its brief, and the command
    // allowed, the one command of the app it runs.
    const [session] = scenario.sessions()
    const [start] = scenario.starts()
    expect(flagValue(start ?? [], '--allowed-tools')).toMatch(ALLOWED)
    const brief = scenario.briefs()[session?.name ?? ''] ?? ''
    expect(brief).toContain(
      'Run no report command, and wait for no line from the app: the one command of the app you run is the one under "Your name", which names you.'
    )
    const naming = brief.slice(brief.indexOf('\n## Your name\n'))
    const key = COMMAND.exec(naming)?.[1] ?? ''
    expect(key).toMatch(/^[0-9a-f]{32}$/)

    // Your first request: it names itself, everywhere its name shows.
    await expect(terminalText(page)).toContainText('Attached to hecaton-', SLOW)
    await typeLine(page, 'Review the queue fix')
    const named = pane.getByRole('button', { name: /^Queue fix review/ })
    await expect(named).toBeVisible(SLOW)
    await expect(pane.getByLabel('Type and model of Queue fix review')).toHaveText(/^Reviewer/)
    await expect(page.locator('.terminal-title')).toHaveText('Queue fix review')
    // Kept with the agent, by the key of its name file.
    const { projectId } = firstTeam(userDataDir)
    const agentsFile = join(userDataDir, 'agents', `${projectId}.json`)
    const nameFile = join(userDataDir, 'chat-names', `${key}.json`)
    expect(JSON.parse(readFileSync(agentsFile, 'utf8')).agents).toMatchObject([
      { sessionId: session?.id, key, ownName: 'Queue fix review' }
    ])
    expect(existsSync(nameFile)).toBe(true)

    // Stopped, and restarted from Done: the same name.
    await stopAgent(page, 'Queue fix review')
    await expect(
      page.getByText('Queue fix review is stopped. Its conversation is kept.')
    ).toBeVisible()
    await pane.locator('details.agents-done summary').click()
    await pane
      .getByRole('list', { name: 'Done' })
      .getByRole('button', { name: 'Restart Queue fix review' })
      .click()
    await expect(named).toContainText('idle')
    await app.close()

    // The app starts again: the name is still there.
    const second = await launchApp({ scenario, userDataDir })
    page = second.page
    pane = agentsPane(page)
    const kept = pane.getByRole('button', { name: /^Queue fix review/ })
    await expect(kept).toContainText('idle')

    // Removed: the name is forgotten with it, and its name file deleted.
    await kept.click()
    await stopAgent(page, 'Queue fix review')
    await pane.locator('details.agents-done summary').click()
    await pane
      .getByRole('list', { name: 'Done' })
      .getByRole('button', { name: 'Remove', exact: true })
      .click()
    await pane
      .getByRole('dialog', { name: 'Remove Queue fix review' })
      .getByRole('button', { name: 'Remove' })
      .click()
    await expect(pane.getByText('No agents yet.')).toBeVisible()
    expect(readFileSync(agentsFile, 'utf8')).not.toContain('Queue fix review')
    expect(existsSync(nameFile)).toBe(false)
    await second.app.close()
  } finally {
    base.cleanup()
    scenario.cleanup()
    data.cleanup()
  }
})

test('an agent of a team names its own part of the work, shown with its role, and its name file goes with the team', async () => {
  test.setTimeout(90_000)
  const { work, scenario, cleanup } = setup()
  // The fake worker names itself as it starts.
  script(scenario, [
    { role: 'worker', on: 'start', reports: [['implementing']], chatName: 'Mirror test plan' }
  ])
  const { app, page, userDataDir } = await launchApp({ scenario })
  try {
    const recorded = await recordNotifications(app)
    await addProject(app, page, work)
    await item(page, 'Ready', 'Mirror figure').getByRole('button', { name: 'Start' }).click()
    const pair = teamBlock(page, 3)

    // It names itself: its own name on its row, its role on the line under it.
    const worker = pair.getByRole('button', { name: /^Mirror test plan/ })
    await expect(worker).toBeVisible(SLOW)
    await expect(pair.getByLabel('Type and model of Mirror test plan')).toHaveText(/^Worker/)

    // Started with its team's naming part and the command allowed.
    const [session] = scenario.sessions()
    const [start] = scenario.starts()
    expect(start).toEqual(expect.arrayContaining([expect.stringMatching(ALLOWED)]))
    const brief = scenario.briefs()[session?.name ?? ''] ?? ''
    expect(brief).toContain('Name your own part, not the issue')
    const key = COMMAND.exec(brief.slice(brief.indexOf('\n## Your name\n')))?.[1] ?? ''
    const { record, report } = firstTeam(userDataDir)
    expect(record().agents[0]).toMatchObject({ nameKey: key, ownName: 'Mirror test plan' })
    await worker.click()
    await expect(page.locator('.terminal-title')).toHaveText('Mirror test plan')

    // What needs you names it by its role, with its own name.
    scenario.updateSession(record().agents[0].sessionId as string, {
      status: 'idle',
      state: 'done'
    })
    report('worker-1', 'needs-you', '--question', 'Include archived rows?')
    await expect
      .poll(async () => (await recorded()).notifications)
      .toEqual([
        {
          title: '#3 Mirror figure: Worker (Mirror test plan) asks',
          body: 'Include archived rows?'
        }
      ])

    // Stopped, the team's agents' name files are deleted.
    const nameFile = join(userDataDir, 'chat-names', `${key}.json`)
    expect(existsSync(nameFile)).toBe(true)
    await pair.getByRole('button', { name: 'Stop', exact: true }).click()
    await pair
      .getByRole('dialog', { name: 'Stop the team on #3' })
      .getByRole('button', { name: 'Stop' })
      .click()
    await expect(teamBlock(page, 3)).toHaveCount(0)
    await expect.poll(() => existsSync(nameFile)).toBe(false)
  } finally {
    await app.close()
    cleanup()
  }
})
