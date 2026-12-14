// A project's more skills for a role reach that role's brief (#196): the
// worker's brief ends with the skills paragraph, its own skills first and the
// project's after them, and the reviewer of the same pair names only its own.
// The roles' own skills are read from their files, so the test follows them.

import { expect, test } from '@playwright/test'
import { execFileSync } from 'node:child_process'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { PROJECT_ROOT, launchApp } from './launch'
import { addProject, builtInSkills, item, setup } from './pair-setup'

const REPORT = join(PROJECT_ROOT, 'out', 'cli', 'report.cjs')
const SLOW = { timeout: 20_000 }

/** How a brief ends for a role with these skills: the skills paragraph, or no paragraph at all. */
function expectSkills(brief: string, skills: string[]): void {
  if (skills.length === 0) {
    expect(brief).not.toContain('## Skills')
    return
  }
  const paragraph = [
    '## Skills',
    '',
    `This role uses these Claude Code skills: ${skills.map((skill) => `\`${skill}\``).join(', ')}.`,
    'Load each of them with the Skill tool before you start, and follow them where they apply.'
  ].join('\n')
  expect(brief.endsWith(`\n\n${paragraph}\n`)).toBe(true)
}

test("ends the worker's brief with the project's more skills, and gives the reviewer none of them", async () => {
  const { base, work, scenario } = setup()
  try {
    const { app, page, userDataDir } = await launchApp({ scenario })
    await addProject(app, page, work)

    await page.getByRole('button', { name: 'Settings', exact: true }).click()
    const dialog = page.getByRole('dialog', { name: 'Project settings' })
    await dialog.getByLabel('More skills for Worker').fill('ui-components-preference')
    await dialog.getByRole('button', { name: 'Save' }).click()
    await expect(dialog).toHaveCount(0)

    /** The text of the file a session was started with by --append-system-prompt-file. */
    const brief = (session: string): string => {
      const start = scenario
        .calls()
        .find((call) => call.args[0] === '--bg' && call.args.includes(session))
      const at = start?.args.indexOf('--append-system-prompt-file') ?? -1
      expect(at).toBeGreaterThan(0)
      return readFileSync(start?.args[at + 1] ?? '', 'utf8')
    }

    await item(page, 'Ready', 'Mirror figure').getByRole('button', { name: 'Start' }).click()
    const pair = page.getByRole('region', { name: 'Pair on #3' })
    await expect(pair.getByRole('button', { name: /^Worker/ })).toContainText('working')
    const projectId = JSON.parse(readFileSync(join(userDataDir, 'projects.json'), 'utf8'))
      .selectedProjectId as string
    // The worker's own skills (#203), then the project's.
    expectSkills(brief(`hecaton-${projectId}-3-worker`), [
      ...builtInSkills('worker'),
      'ui-components-preference'
    ])

    // The pull request is opened and GitHub shows it: the reviewer starts.
    const record = () =>
      JSON.parse(readFileSync(join(userDataDir, 'pairs', `${projectId}.json`), 'utf8')).pairs[0]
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
    const { token } = record().agents.find((agent: { id: string }) => agent.id === 'worker-1')
    execFileSync(process.execPath, [
      REPORT,
      'pr-opened',
      '--pr',
      '12',
      '--sha',
      'abc1234',
      '--log',
      join(userDataDir, 'events', projectId, `${record().id}.jsonl`),
      '--agent',
      'worker-1',
      '--role',
      'worker',
      '--token',
      token
    ])
    await expect(pair.getByRole('button', { name: /^Reviewer/ })).toBeVisible(SLOW)
    const reviewer = brief(`hecaton-${projectId}-3-reviewer`)
    expect(reviewer).toContain('# You are the reviewer')
    // Only the reviewer's own skills (#204): the worker's does not leak.
    expectSkills(reviewer, builtInSkills('reviewer'))
    expect(reviewer).not.toContain('ui-components-preference')
    await app.close()
  } finally {
    base.cleanup()
    scenario.cleanup()
  }
})
