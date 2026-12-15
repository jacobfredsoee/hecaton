// #215: sign-offs. In a project with the librarian on, the worker's and the
// reviewer's briefs have a Sign-off section. The reviewer approves, the app
// types the verdict line to the worker, the worker reports `signed-off`, and
// the team's history shows it. The fake `claude` and `gh` only.

import { expect, test, type Page } from '@playwright/test'
import { execFileSync } from 'node:child_process'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { PROJECT_ROOT, launchApp } from './launch'
import { addProject, item, setup, teamBlock, teamStrip } from './pair-setup'

const REPORT = join(PROJECT_ROOT, 'out', 'cli', 'report.cjs')
const SLOW = { timeout: 20_000 }
const VERDICT_LINE = 'The reviewer posted a verdict on PR #12. Read it and continue.'

async function switchLibrarianOn(page: Page) {
  await page.getByRole('button', { name: 'Settings', exact: true }).click()
  const settings = page.getByRole('dialog', { name: 'Project settings' })
  await settings
    .getByRole('group', { name: 'Roles' })
    .getByRole('switch', { name: 'Librarian' })
    .check()
  await settings.getByRole('button', { name: 'Save' }).click()
  await expect(settings).toHaveCount(0)
}

test('asks the worker and the reviewer for a sign-off with the librarian on, and shows the worker signed off', async () => {
  test.setTimeout(90_000)
  const { base, work, scenario } = setup()
  try {
    const { app, page, userDataDir } = await launchApp({ scenario })
    await addProject(app, page, work)
    await switchLibrarianOn(page)

    await item(page, 'Ready', 'Mirror figure').getByRole('button', { name: 'Start' }).click()
    const team = teamBlock(page, 3)
    await expect(team.getByRole('button', { name: /^Worker/ })).toBeVisible()

    const projectId = JSON.parse(readFileSync(join(userDataDir, 'projects.json'), 'utf8'))
      .selectedProjectId as string
    const pairsFile = join(userDataDir, 'pairs', `${projectId}.json`)
    const record = () => JSON.parse(readFileSync(pairsFile, 'utf8')).pairs[0]
    const log = join(userDataDir, 'events', projectId, `${record().id}.jsonl`)
    const report = (agent: 'worker-1' | 'reviewer-1', ...args: string[]) => {
      const { role, token } = record().agents.find(
        (candidate: { id: string }) => candidate.id === agent
      )
      execFileSync(process.execPath, [
        REPORT,
        ...args,
        ...['--log', log, '--agent', agent, '--role', role, '--token', token]
      ])
    }

    // The worker's brief asks for its sign-off on the approval.
    const workerBrief = scenario.briefs()[`hecaton-${projectId}-3-worker`] ?? ''
    expect(workerBrief).toContain('\n\n## Sign-off\n')
    expect(workerBrief).toContain('<!-- hecaton:signoff role=worker -->')
    expect(workerBrief).toContain(`--agent worker-1 --role worker --token`)
    expect(workerBrief).toContain(' signed-off --pr <number>')

    // GitHub shows the pull request from the team's branch.
    const rules = JSON.parse(readFileSync(join(scenario.dir, 'gh.json'), 'utf8'))
    scenario.setRules('gh', [
      {
        argsPrefix: ['pr', 'list', '-R', 'fredsoe-io/app', '--head', record().branch],
        stdout: JSON.stringify([
          {
            number: 12,
            state: 'OPEN',
            headRefName: record().branch,
            headRefOid: 'abc1234',
            isDraft: false,
            mergeable: 'MERGEABLE',
            url: 'https://github.com/fredsoe-io/app/pull/12'
          }
        ])
      },
      ...rules
    ])

    // The reviewer is started on it, with a brief that ends an approval with its sign-off.
    report('worker-1', 'pr-opened', '--pr', '12', '--sha', 'abc1234')
    report('worker-1', 'waiting')
    await expect(team.getByRole('button', { name: /^Reviewer/ })).toBeVisible(SLOW)
    const reviewerBrief = scenario.briefs()[`hecaton-${projectId}-3-reviewer`] ?? ''
    expect(reviewerBrief).toContain('<!-- hecaton:signoff role=reviewer -->')
    expect(reviewerBrief).toContain('### Debt and nits')

    // The reviewer approves: the worker is told once it is idle.
    const [worker] = record().agents as { sessionId: string; sessionName: string }[]
    report('reviewer-1', 'reviewing')
    report('reviewer-1', 'verdict', '--verdict', 'approve', '--sha', 'abc1234')
    report('reviewer-1', 'waiting')
    scenario.updateSession(worker?.sessionId ?? '', { status: 'idle', state: 'done' })
    await expect
      .poll(() => scenario.typed().map((typed) => [typed.name, typed.line]), SLOW)
      .toEqual([[worker?.sessionName, VERDICT_LINE]])

    // The worker posts its sign-off and reports it: the history shows it, and nothing more is typed.
    report('worker-1', 'signed-off', '--pr', '12')
    await team.getByRole('button', { name: /^Worker/ }).click()
    const timeline = teamStrip(page).getByRole('list', { name: 'Timeline' })
    await expect(timeline).toContainText('signed off', SLOW)
    await expect(teamStrip(page)).not.toContainText('rejected')
    expect(scenario.typed().map((typed) => typed.line)).toEqual([VERDICT_LINE])
    await app.close()
  } finally {
    base.cleanup()
    scenario.cleanup()
  }
})
