import { expect, test } from '@playwright/test'
import { execFileSync } from 'node:child_process'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { PROJECT_ROOT, launchApp } from './launch'
import { addProject, item, setup } from './pair-setup'

const REPORT = join(PROJECT_ROOT, 'out', 'cli', 'report.cjs')

test('shows where a pair stands as its agents report, with the real report command', async () => {
  const { base, work, scenario } = setup()
  try {
    const { app, page, userDataDir } = await launchApp({ scenario })
    await addProject(app, page, work)
    await item(page, 'Ready', 'Mirror figure').getByRole('button', { name: 'Start' }).click()
    const pair = page.getByRole('region', { name: 'Pair on #3' })
    await pair.getByRole('button', { name: /^Worker/ }).click()

    // The pair's log and the worker's token, as the worker's brief has them.
    const projectId = JSON.parse(readFileSync(join(userDataDir, 'projects.json'), 'utf8'))
      .selectedProjectId as string
    const record = JSON.parse(readFileSync(join(userDataDir, 'pairs', `${projectId}.json`), 'utf8'))
      .pairs[0]
    const log = join(userDataDir, 'events', projectId, `${record.id}.jsonl`)
    const token = record.agents[0].token as string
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
        token
      ])

    const strip = page.getByRole('region', { name: 'Pair status' })
    await expect(strip).toContainText('#3: implementing')
    await expect(strip).toContainText('round 1 of 3')
    // A busy session is shown as working, whatever it reported (#88). This
    // worker reports by hand, so its turn is over, as an agent's is after a report.
    await expect(pair.getByRole('button', { name: /^Worker/ })).toContainText('working')
    scenario.updateSession(record.agents[0].sessionId as string, { status: 'idle', state: 'done' })

    report('needs-you', '--question', 'Include archived rows?')
    await expect(strip.getByRole('alert')).toHaveText('Worker asks: Include archived rows?')
    await expect(pair.getByRole('button', { name: /^Worker/ })).toContainText('needs you')

    report('pr-opened', '--pr', '12', '--sha', 'abc1234')
    report('waiting')
    await expect(strip.getByRole('link', { name: 'PR #12' })).toHaveAttribute(
      'href',
      'https://github.com/fredsoe-io/app/pull/12'
    )
    await expect(strip).toContainText('#3: in review')
    await expect(strip.getByRole('list', { name: 'Timeline' })).toContainText(
      'Worker opened PR #12'
    )
    await expect(pair.getByRole('button', { name: /^Worker/ })).toContainText(
      'waiting for reviewer'
    )

    // A report with a wrong token is ignored, and the strip says so.
    execFileSync(process.execPath, [
      REPORT,
      'implementing',
      '--log',
      log,
      '--agent',
      'worker-1',
      '--role',
      'worker',
      '--token',
      'wrongtoken0000000000'
    ])
    await expect(strip).toContainText('1 report was rejected')
    await expect(pair.getByRole('button', { name: /^Worker/ })).toContainText(
      'waiting for reviewer'
    )
    await app.close()
  } finally {
    base.cleanup()
    scenario.cleanup()
  }
})
