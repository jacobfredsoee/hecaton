// Auto queue (#430): the switch at the top of the issue list queues every open
// issue a team can take, a Ready one in line and a Blocked one to wait for its
// blockers, leaves an idea alone, and queues an issue that appears later.

import { readFileSync } from 'node:fs'
import { expect, test, type Page } from '@playwright/test'
import type { FakeRule } from '../test/helpers/fakes'
import { firstTeam, ghIssue, ghLabels } from './fix-setup'
import { launchApp } from './launch'
import { addProject, agentsPane, issuesPane, item, setup } from './pair-setup'

const JACOB = { author: { login: 'jacob' } }

/**
 * #3 is ready, #4 is blocked by #3, #5 is an idea, and #7 was opened by
 * someone who cannot push. `later` adds #6. Only jacob can push.
 */
function github(later: boolean): FakeRule[] {
  const issues = [
    ghIssue(3, 'Mirror figure', JACOB),
    ghIssue(4, 'Detailed map', { ...JACOB, body: 'Blocked by #3' }),
    ghIssue(5, 'Map data', { ...JACOB, labels: ghLabels(['idea']) }),
    ...(later ? [ghIssue(6, 'Check-in', JACOB)] : []),
    ghIssue(7, 'Please add dark mode', { author: { login: 'stranger' } })
  ]
  const permission = (login: string, value: string): FakeRule => ({
    args: ['api', `repos/fredsoe-io/app/collaborators/${login}/permission`],
    stdout: JSON.stringify({ permission: value })
  })
  return [
    { argsPrefix: ['issue', 'list', '-R', 'fredsoe-io/app'], stdout: JSON.stringify(issues) },
    { argsPrefix: ['pr', 'list', '-R', 'fredsoe-io/app'], stdout: '[]' },
    permission('jacob', 'admin'),
    permission('stranger', 'read')
  ]
}

/** The teams listed under Queued in the agents pane. */
function queuedTeams(page: Page) {
  return agentsPane(page).getByRole('region', { name: 'Queued', exact: true }).getByRole('listitem')
}

test('queues a Ready and a Blocked issue, leaves an idea alone, and queues an issue that appears later', async () => {
  const { work, scenario, cleanup } = setup()
  scenario.setRules('gh', github(false))
  try {
    const { app, page, userDataDir } = await launchApp({ scenario })
    await addProject(app, page, work)
    await expect(item(page, 'Ready', 'Mirror figure')).toBeVisible()
    const autoQueue = issuesPane(page).getByRole('switch', { name: 'Auto queue' })
    await expect(autoQueue).not.toBeChecked()
    // Off, nothing is queued.
    expect(scenario.sessions()).toHaveLength(0)

    await autoQueue.click()
    await expect(autoQueue).toBeChecked()
    // #3 takes the one place, and #4 waits for it, marked as auto queue's.
    await expect(item(page, 'Running', 'Mirror figure')).toBeVisible()
    const waiting = item(page, 'Queued', 'Detailed map')
    await expect(waiting).toContainText('waits for #3')
    await expect(waiting.getByTitle('Queued by auto queue')).toHaveText('auto')
    await expect(queuedTeams(page)).toHaveText([/#4 Detailed map\s*waits for #3\s*auto\s*Remove/])
    // The idea, and the issue from someone who cannot push, are left alone.
    await expect(item(page, 'Ready', 'Map data')).toBeVisible()
    await expect(item(page, 'Ready', 'Please add dark mode')).toBeVisible()
    expect(scenario.sessions().map((session) => session.name)).toEqual(['hecaton-work-3-worker'])
    // Its team's log says first that auto queue queued it.
    const team = firstTeam(userDataDir)
    const lines = readFileSync(team.log(), 'utf8').trim().split('\n')
    expect(lines.map((line) => JSON.parse(line).type).slice(0, 2)).toEqual([
      'auto-queued',
      'started'
    ])

    // A new issue, such as a reviewer's follow-up, is queued after the next fetch.
    scenario.setRules('gh', github(true))
    await issuesPane(page).getByRole('button', { name: 'Refresh' }).click()
    const later = item(page, 'Queued', 'Check-in')
    await expect(later).toContainText('1st in line')
    await expect(later.getByTitle('Queued by auto queue')).toHaveText('auto')

    // Off again: what is queued stays.
    await autoQueue.click()
    await expect(autoQueue).not.toBeChecked()
    await expect(queuedTeams(page)).toHaveCount(2)
    await app.close()
  } finally {
    cleanup()
  }
})
