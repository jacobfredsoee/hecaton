// #208: an agent asks the app to start or skip a step with the request
// command. Only the role that leads the issue may: the fake `claude` plays a
// worker that runs the real request command from its brief, and the app
// refuses it, with its reason in the team's timeline and in what the command
// prints. The fake `gh` is GitHub.

import { expect, test } from '@playwright/test'
import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import type { FakeScenario } from '../test/helpers/fakes'
import { launchApp } from './launch'
import { addProject, item, setup, teamBlock, teamStrip } from './pair-setup'

const SLOW = { timeout: 20_000 }
const REFUSAL = 'Only the role that leads the issue can make a request.'

interface Step {
  role: string
  on: string
  reports: string[][]
  requests?: string[][]
}

function script(scenario: FakeScenario, steps: Step[]): void {
  writeFileSync(join(scenario.dir, 'claude-script.json'), JSON.stringify(steps))
}

/** What each request the fake agents ran printed, and its exit code. */
function requests(scenario: FakeScenario): { args: string[]; status: number; stdout: string }[] {
  const file = join(scenario.dir, 'claude-requests.jsonl')
  if (!existsSync(file)) return []
  return readFileSync(file, 'utf8')
    .split('\n')
    .filter(Boolean)
    .map((line) => JSON.parse(line))
}

test('a worker that asks to start the before step is refused: only the role that leads the issue can', async () => {
  const { base, work, scenario } = setup()
  script(scenario, [
    {
      role: 'worker',
      on: 'start',
      reports: [['implementing']],
      requests: [['start-step', '--step', 'before']]
    }
  ])
  try {
    const { app, page } = await launchApp({ scenario })
    await addProject(app, page, work)

    await item(page, 'Ready', 'Mirror figure').getByRole('button', { name: 'Start' }).click()
    const team = teamBlock(page, 3)
    await team.getByRole('button', { name: /^Worker/ }).click()
    const timeline = teamStrip(page).getByRole('list', { name: 'Timeline' })
    await expect(timeline).toContainText('Worker asked to start the before step', SLOW)
    await expect(timeline).toContainText(`Refused: ${REFUSAL}`, SLOW)

    // The command printed the app's answer, and failed.
    await expect
      .poll(() => requests(scenario), SLOW)
      .toEqual([
        {
          id: expect.any(String),
          args: ['start-step', '--step', 'before'],
          status: 1,
          stdout: `Refused: ${REFUSAL}\n`,
          stderr: ''
        }
      ])
    // No planner was started for it.
    await expect(team.getByRole('button', { name: /^Planner/ })).toHaveCount(0)
    expect(scenario.sessions().map((session) => session.name)).toEqual(['hecaton-work-3-worker'])
    await app.close()
  } finally {
    base.cleanup()
    scenario.cleanup()
  }
})
