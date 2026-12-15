// #209: an agent answers another agent's question with the request command:
// its text on standard input, saved by the app as a message file. Only the
// role that leads the issue may: the fake `claude` plays a worker that asks a
// question, then runs the real request command from its brief with `answer`,
// and the app refuses it, with its reason in the team's timeline and in what
// the command prints. The worker's brief names the team's messages folder.
// The fake `gh` is GitHub.

import { expect, test } from '@playwright/test'
import {
  existsSync,
  readdirSync,
  readFileSync,
  realpathSync,
  statSync,
  writeFileSync
} from 'node:fs'
import { join } from 'node:path'
import type { FakeScenario } from '../test/helpers/fakes'
import { launchApp } from './launch'
import { addProject, item, setup, teamBlock, teamStrip } from './pair-setup'

const SLOW = { timeout: 20_000 }
const REFUSAL = 'Only the role that leads the issue can make a request.'
/** An answer about code: quotes, backticks and several lines. */
const TEXT = 'The helper is `formatDate` in "src/shared/dates.ts".\nIt takes a \'Date\'.\n'

interface Step {
  role: string
  on: string
  reports: string[][]
  requests?: (string[] | { args: string[]; stdin: string })[]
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

test('a worker that answers is refused: only the role that leads the issue can, and nothing is saved', async () => {
  const { base, work, scenario } = setup()
  script(scenario, [
    {
      role: 'worker',
      on: 'start',
      reports: [['implementing'], ['needs-you', '--question', 'Where is the date helper?']],
      requests: [{ args: ['answer', '--to', 'reviewer-1'], stdin: TEXT }]
    }
  ])
  try {
    const { app, page, userDataDir } = await launchApp({ scenario })
    await addProject(app, page, work)

    await item(page, 'Ready', 'Mirror figure').getByRole('button', { name: 'Start' }).click()
    const team = teamBlock(page, 3)
    await team.getByRole('button', { name: /^Worker/ }).click()
    const timeline = teamStrip(page).getByRole('list', { name: 'Timeline' })
    await expect(timeline).toContainText('Worker answered reviewer-1', SLOW)
    await expect(timeline).toContainText(`Refused: ${REFUSAL}`, SLOW)

    // The command printed the app's answer, and failed.
    await expect
      .poll(() => requests(scenario), SLOW)
      .toEqual([
        {
          id: expect.any(String),
          args: ['answer', '--to', 'reviewer-1'],
          status: 1,
          stdout: `Refused: ${REFUSAL}\n`,
          stderr: ''
        }
      ])

    // The worker was started with its team's messages folder in its brief,
    // made when the team started, readable by you only. Nothing was saved there.
    const projectId = JSON.parse(readFileSync(join(userDataDir, 'projects.json'), 'utf8'))
      .selectedProjectId as string
    const pairId = JSON.parse(readFileSync(join(userDataDir, 'pairs', `${projectId}.json`), 'utf8'))
      .pairs[0].id as string
    // The app names the data folder by its real path: /private/var for /var on macOS.
    const messages = join(realpathSync(userDataDir), 'teams', projectId, pairId, 'messages')
    expect(scenario.briefs()['hecaton-work-3-worker']).toContain(
      `Your messages folder is \`${messages}\`.`
    )
    expect(statSync(messages).mode & 0o777).toBe(0o700)
    expect(readdirSync(messages)).toEqual([])

    // The answer's text reached the app as written, in the team's log.
    const log = readFileSync(join(userDataDir, 'events', projectId, `${pairId}.jsonl`), 'utf8')
    const asked = log
      .split('\n')
      .filter(Boolean)
      .map((line) => JSON.parse(line))
      .find((line) => line.type === 'request')
    expect(asked).toMatchObject({ request: 'answer', to: 'reviewer-1', text: TEXT })
    await app.close()
  } finally {
    base.cleanup()
    scenario.cleanup()
  }
})
