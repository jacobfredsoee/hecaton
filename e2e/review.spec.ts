import { expect, test } from '@playwright/test'
import { execFileSync } from 'node:child_process'
import { existsSync, readFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { PROJECT_ROOT, launchApp } from './launch'
import { addProject, item, setup } from './pair-setup'

const REPORT = join(PROJECT_ROOT, 'out', 'cli', 'report.cjs')
const SLOW = { timeout: 20_000 }
/** The app's skills folder in a run from the source folder (design section 20). */
const SKILLS = resolve(PROJECT_ROOT, 'resources', 'skills')

test('starts the reviewer on the reported pull request and hands off between the two', async () => {
  const { base, work, scenario } = setup()
  try {
    const { app, page, userDataDir } = await launchApp({ scenario })
    await addProject(app, page, work)
    await item(page, 'Ready', 'Mirror figure').getByRole('button', { name: 'Start' }).click()
    const pair = page.getByRole('region', { name: 'Pair on #3' })
    await expect(pair.getByRole('button', { name: /^Worker/ })).toBeVisible()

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

    // GitHub shows the pull request from the pair's branch.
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

    // Pull request opened: the reviewer is started on it.
    report('worker-1', 'pr-opened', '--pr', '12', '--sha', 'abc1234')
    await expect(pair.getByRole('button', { name: /^Reviewer/ })).toBeVisible(SLOW)
    const reviewerStart = scenario
      .calls()
      .find((call) => call.args.includes('hecaton-' + projectId + '-3-reviewer'))
    expect(reviewerStart?.args).toContain(
      'Review pull request #12 for issue fredsoe-io/app#3. Your brief has the steps.'
    )
    // #204: the reviewer starts with the app's skills, and its brief names its own.
    const arg = (flag: string) => {
      const at = reviewerStart?.args.indexOf(flag) ?? -1
      return at === -1 ? undefined : reviewerStart?.args[at + 1]
    }
    expect(arg('--plugin-dir')).toBe(SKILLS)
    expect(existsSync(join(SKILLS, 'reviewing', 'SKILL.md'))).toBe(true)
    expect(readFileSync(arg('--append-system-prompt-file') ?? '', 'utf8')).toContain(
      'This role uses these Claude Code skills: `hecaton:reviewing`.'
    )
    const [worker, reviewer] = record().agents as { sessionId: string; sessionName: string }[]

    // Changes requested: the worker is told once it is idle, and not before.
    report('reviewer-1', 'reviewing')
    report('reviewer-1', 'verdict', '--verdict', 'request-changes', '--sha', 'abc1234')
    await page.waitForTimeout(1000)
    expect(scenario.typed()).toEqual([])
    scenario.updateSession(worker?.sessionId ?? '', { status: 'idle', state: 'done' })
    await expect
      .poll(() => scenario.typed(), SLOW)
      .toEqual([
        {
          id: worker?.sessionId,
          name: worker?.sessionName,
          line: 'The reviewer posted a verdict on PR #12. Read it and continue.'
        }
      ])

    // Pull request updated: the reviewer is told.
    report('worker-1', 'addressing-feedback')
    report('worker-1', 'pr-updated', '--pr', '12', '--sha', 'def5678')
    scenario.updateSession(reviewer?.sessionId ?? '', { status: 'idle', state: 'done' })
    await expect
      .poll(() => scenario.typed().map((typed) => [typed.name, typed.line]), SLOW)
      .toEqual([
        [worker?.sessionName, 'The reviewer posted a verdict on PR #12. Read it and continue.'],
        [reviewer?.sessionName, 'The worker pushed new commits to PR #12. Review the new head.']
      ])

    await pair.getByRole('button', { name: /^Worker/ }).click()
    const strip = page.getByRole('region', { name: 'Pair status' })
    await expect(strip).toContainText('round 2 of 3')
    await expect(strip.getByRole('list', { name: 'Timeline' })).toContainText('Hand-off delivered')
    await app.close()
  } finally {
    base.cleanup()
    scenario.cleanup()
  }
})
