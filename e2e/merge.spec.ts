import { expect, test } from '@playwright/test'
import { execFileSync } from 'node:child_process'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import type { FakeRule } from '../test/helpers/fakes'
import { PROJECT_ROOT, launchApp } from './launch'
import { addProject, item, setup } from './pair-setup'

const REPORT = join(PROJECT_ROOT, 'out', 'cli', 'report.cjs')
const HEAD = 'abc1234567890abcdef1234567890abcdef12345'
const SLOW = { timeout: 20_000 }

test('keeps Merge disabled while a gate is closed, then merges through the button', async () => {
  const { base, work, scenario } = setup()
  try {
    const { app, page, userDataDir } = await launchApp({ scenario })
    await addProject(app, page, work)
    await item(page, 'Ready', 'Mirror figure').getByRole('button', { name: 'Start' }).click()
    const pair = page.getByRole('region', { name: 'Pair on #3' })
    await pair.getByRole('button', { name: /^Worker/ }).click()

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

    const pullRequest = {
      number: 12,
      state: 'OPEN',
      headRefName: record().branch,
      headRefOid: HEAD,
      isDraft: false,
      mergeable: 'MERGEABLE',
      url: 'https://github.com/fredsoe-io/app/pull/12'
    }
    const rules = JSON.parse(readFileSync(join(scenario.dir, 'gh.json'), 'utf8')) as FakeRule[]
    scenario.setRules('gh', [
      {
        argsPrefix: ['pr', 'list', '-R', 'fredsoe-io/app', '--head'],
        stdout: JSON.stringify([pullRequest])
      },
      {
        argsPrefix: ['pr', 'view', '12', '-R', 'fredsoe-io/app'],
        stdout: JSON.stringify(pullRequest)
      },
      {
        argsPrefix: ['pr', 'checks', '12', '-R', 'fredsoe-io/app'],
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
      ...rules
    ])

    report('worker-1', 'pr-opened', '--pr', '12', '--sha', HEAD)
    const strip = page.getByRole('region', { name: 'Pair status' })
    const merge = strip.getByRole('button', { name: 'Merge' })
    await expect(merge).toBeDisabled(SLOW)
    await expect(strip).toContainText('Closed: Approved')

    report('reviewer-1', 'verdict', '--verdict', 'approve', '--sha', HEAD)
    await expect(merge).toBeEnabled(SLOW)
    await expect(strip).not.toContainText('Closed:')
    await merge.click()

    await expect(strip).toContainText('PR #12 is merged.', SLOW)
    // Merged, or already Done once the clean-up has run. A done pair moves into
    // the collapsed Done group, where its region is hidden (#90).
    await expect(
      page.getByRole('region', { name: 'Pair on #3', includeHidden: true })
    ).toContainText(/Merged|Done/)
    expect(
      scenario.calls().filter((call) => call.args[0] === 'pr' && call.args[1] === 'merge')
    ).toMatchObject([
      {
        args: [
          'pr',
          'merge',
          '12',
          '-R',
          'fredsoe-io/app',
          '--squash',
          '--delete-branch',
          '--match-head-commit',
          HEAD
        ]
      }
    ])
    // The clean-up after the merge (#22) follows within seconds, and runs git in
    // the repo: wait for it, then the pair is done. Checking for `merged` before
    // that raced with it.
    await expect(page.locator('details.done-pairs summary')).toHaveText('Done (1)', {
      timeout: 30_000
    })
    expect(record().status).toBe('done')
    await app.close()
  } finally {
    base.cleanup()
    scenario.cleanup()
  }
})
