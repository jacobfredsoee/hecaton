// #213: in a team with a taskmaster, a question goes to the taskmaster, not
// to you. The fake `claude` plays the taskmaster and the worker, and runs the
// real report and request commands from their briefs: the worker asks twice,
// and the taskmaster answers the first question with the answer request of
// #209 and passes the second on to you with its note. Only the second needs
// you, on the taskmaster, where you answer it (#544), and the taskmaster
// passes your words on. A question the taskmaster does not answer comes to
// you after the wait, on the worker, which the test shortens. The fake `gh` is
// GitHub.

import { expect, test } from '@playwright/test'
import type { FakeScenario } from '../test/helpers/fakes'
import { github, script, SHA1 } from './fix-setup'
import { launchApp, recordNotifications } from './launch'
import {
  addProject,
  item,
  setup,
  switchRolesOn,
  teamBlock,
  teamStrip,
  terminalText,
  typeLine
} from './pair-setup'

const SLOW = { timeout: 30_000 }
const FIRST = 'Where is the date helper?'
/** An answer about code: quotes, backticks and two lines. */
const ANSWER = 'It is `formatDate` in "src/shared/dates.ts".\nIt takes a Date.\n'
const SECOND = 'Include archived rows?'
const NOTE = 'The issue does not say, and only the owner knows.'
const ASKED = 'The worker has a question. Run the status command and decide.'
const ANSWERED =
  'The taskmaster answered your question. Read 001-taskmaster-1-to-worker-1.md in your messages folder and continue.'
/** What you type into the taskmaster's terminal, and its words to the worker. */
const YOURS = 'Yes, go ahead.'
const PASSED_ANSWER = 'Include them: the owner said yes.\n'
const ANSWERED_AGAIN =
  'The taskmaster answered your question. Read 002-taskmaster-1-to-worker-1.md in your messages folder and continue.'

/** The lines the app typed, by the session they went to: not what you typed. */
function typedByApp(scenario: FakeScenario, yours: string[]): [string, string][] {
  return scenario
    .typed()
    .filter(({ line }) => !yours.includes(line))
    .map(({ name, line }) => [name, line])
}

test('the taskmaster answers one question and passes the other on: only that one needs you', async () => {
  test.setTimeout(120_000)
  const { work, scenario, cleanup } = setup()
  try {
    scenario.setRules('gh', github({ head: SHA1, checks: 'pending', main: 'success' }))
    script(scenario, [
      {
        role: 'taskmaster',
        on: 'start',
        reports: [],
        requests: [['skip-step', '--step', 'before']]
      },
      {
        role: 'worker',
        on: 'start',
        reports: [['implementing'], ['needs-you', '--question', FIRST]]
      },
      // Told of the first question, it reads it; you tell it to answer.
      { role: 'taskmaster', on: 'has a question', reports: [] },
      {
        role: 'taskmaster',
        on: 'Answer it',
        reports: [],
        requests: [{ args: ['answer', '--to', 'worker-1'], stdin: ANSWER }]
      },
      {
        role: 'worker',
        on: 'answered your question',
        reports: [['implementing'], ['needs-you', '--question', SECOND]]
      },
      // Told of the second, it passes it on with its note.
      { role: 'taskmaster', on: 'has a question', reports: [['needs-you', '--question', NOTE]] },
      // You answer in its terminal: it passes your words on to the worker.
      {
        role: 'taskmaster',
        on: YOURS,
        reports: [],
        requests: [{ args: ['answer', '--to', 'worker-1'], stdin: PASSED_ANSWER }]
      },
      { role: 'worker', on: 'answered your question', reports: [['implementing']] }
    ])
    const { app, page } = await launchApp({ scenario })
    const recorded = await recordNotifications(app)
    await addProject(app, page, work)
    await switchRolesOn(page, 'Taskmaster')
    await item(page, 'Ready', 'Mirror figure').getByRole('button', { name: 'Start' }).click()

    // The worker asks: the question goes to the taskmaster, and nothing needs you.
    const team = teamBlock(page, 3)
    const worker = team.getByRole('button', { name: /^Worker/ })
    const taskmaster = team.getByRole('button', { name: /^Taskmaster/ })
    await expect(worker).toContainText('asked the taskmaster', SLOW)
    await expect
      .poll(() => typedByApp(scenario, []), SLOW)
      .toEqual([['hecaton-work-3-taskmaster', ASKED]])
    await worker.click()
    const strip = teamStrip(page)
    await expect(strip.locator('.pair-asked')).toHaveText(`Worker asked the taskmaster: ${FIRST}`)
    const questions = strip.getByRole('list', { name: 'Questions' }).getByRole('listitem')
    await expect(questions).toHaveCount(1)
    await expect(questions.nth(0)).toContainText(`Worker: ${FIRST} with the taskmaster`)
    const timeline = strip.getByRole('list', { name: 'Timeline' })
    await expect(timeline).toContainText('Question delivered to taskmaster-1')
    const tab = page.getByRole('tab', { selected: true })
    // A few rounds of the needs: still nothing.
    await page.waitForTimeout(6000)
    await expect(strip.getByRole('alert')).toHaveCount(0)
    await expect(worker.getByRole('img', { name: 'Needs you' })).toHaveCount(0)
    await expect(tab.getByLabel('1 need you')).toHaveCount(0)
    expect((await recorded()).notifications).toEqual([])
    expect((await recorded()).badges.filter((count) => count > 0)).toEqual([])

    // You tell the taskmaster to answer: the worker reads the answer, and asks again.
    await taskmaster.click()
    await typeLine(page, 'Answer it')

    // The taskmaster passes the second question on: now it needs you, once,
    // on the taskmaster, where you answer it (#544).
    await expect
      .poll(async () => (await recorded()).notifications, SLOW)
      .toEqual([
        {
          title: '#3 Mirror figure: Worker asks, passed on by the taskmaster',
          body: `${SECOND}\nTaskmaster: ${NOTE}`
        }
      ])
    await expect(taskmaster.getByRole('img', { name: 'Needs you' })).toBeVisible()
    await expect(taskmaster).toContainText('needs you')
    await expect(worker).toContainText('asked the taskmaster')
    await expect(worker.getByRole('img', { name: 'Needs you' })).toHaveCount(0)
    await expect(team.getByRole('img', { name: 'Needs you' })).toHaveCount(1)
    await expect(tab.getByLabel('1 need you')).toHaveText('1')
    await expect.poll(async () => (await recorded()).badges.at(-1)).toBe(1)
    await expect(strip.getByRole('alert')).toHaveText(`Worker asks: ${SECOND}Taskmaster: ${NOTE}`)

    // The Questions list, the newest first: each with where it stands, and the answer or the note.
    await expect(questions).toHaveCount(2)
    await expect(questions.nth(0)).toContainText(`Worker: ${SECOND} passed to you`)
    await expect(questions.nth(0)).toContainText(`Taskmaster: ${NOTE}`)
    await expect(questions.nth(1)).toContainText(`Worker: ${FIRST} answered`)
    await expect(questions.nth(1)).toContainText(
      'Taskmaster: It is `formatDate` in "src/shared/dates.ts".'
    )
    await expect(questions.nth(1)).toContainText('It takes a Date.')
    await expect(timeline).toContainText('Answer delivered to worker-1')

    // What the app typed: the taskmaster's line for each question, and the
    // worker's line for the answer. Nothing of the questions or the answer.
    expect(typedByApp(scenario, ['Answer it'])).toEqual([
      ['hecaton-work-3-taskmaster', ASKED],
      ['hecaton-work-3-worker', ANSWERED],
      ['hecaton-work-3-taskmaster', ASKED]
    ])

    // Clicking the notification shows the taskmaster's terminal, where you answer.
    await worker.click()
    await page.getByRole('button', { name: 'Add project' }).focus()
    await app.evaluate(() => {
      const { shown } = globalThis as unknown as { shown: Electron.Notification[] }
      shown[0]?.emit('click')
    })
    await expect(taskmaster).toHaveAttribute('data-selected', 'true')
    await expect(terminalText(page)).toContainText('Attached to hecaton-work-3-taskmaster')
    await page.waitForTimeout(6000)
    expect((await recorded()).notifications).toHaveLength(1)

    // You answer there: the taskmaster passes your words on, and nothing needs you.
    await typeLine(page, YOURS)
    await expect(questions.nth(0)).toContainText(`Worker: ${SECOND} answered`, SLOW)
    await expect(questions.nth(0)).toContainText('Taskmaster: Include them: the owner said yes.')
    await expect(team.getByRole('img', { name: 'Needs you' })).toHaveCount(0)
    await expect(tab.getByLabel('1 need you')).toHaveCount(0)
    await expect
      .poll(() => typedByApp(scenario, ['Answer it', YOURS]), SLOW)
      .toEqual([
        ['hecaton-work-3-taskmaster', ASKED],
        ['hecaton-work-3-worker', ANSWERED],
        ['hecaton-work-3-taskmaster', ASKED],
        ['hecaton-work-3-worker', ANSWERED_AGAIN]
      ])
    expect((await recorded()).notifications).toHaveLength(1)
    await app.close()
  } finally {
    cleanup()
  }
})

test('a question the taskmaster does not answer comes to you after the wait, saying so', async () => {
  test.setTimeout(120_000)
  const { work, scenario, cleanup } = setup()
  try {
    scenario.setRules('gh', github({ head: SHA1, checks: 'pending', main: 'success' }))
    script(scenario, [
      {
        role: 'taskmaster',
        on: 'start',
        reports: [],
        requests: [['skip-step', '--step', 'before']]
      },
      {
        role: 'worker',
        on: 'start',
        reports: [['implementing'], ['needs-you', '--question', SECOND]]
      },
      { role: 'taskmaster', on: 'has a question', reports: [] }
    ])
    // The wait is shortened for the test.
    const { app, page } = await launchApp({ scenario, env: { HECATON_E2E_STUCK_MS: '1500' } })
    const recorded = await recordNotifications(app)
    await addProject(app, page, work)
    await switchRolesOn(page, 'Taskmaster')
    await item(page, 'Ready', 'Mirror figure').getByRole('button', { name: 'Start' }).click()

    const team = teamBlock(page, 3)
    const worker = team.getByRole('button', { name: /^Worker/ })
    await expect
      .poll(async () => (await recorded()).notifications, SLOW)
      .toEqual([
        {
          title: '#3 Mirror figure: Worker asks',
          body: `${SECOND}\nThe taskmaster did not answer.`
        }
      ])
    expect(typedByApp(scenario, [])).toEqual([['hecaton-work-3-taskmaster', ASKED]])
    // On the worker: the taskmaster is not acting on it (#544).
    await expect(worker.getByRole('img', { name: 'Needs you' })).toBeVisible()
    await expect(team.getByRole('img', { name: 'Needs you' })).toHaveCount(1)
    await worker.click()
    const strip = teamStrip(page)
    // The notification comes from a fresh view every 5 seconds, and the
    // strip from the reconciler, which runs every 10 seconds while the log
    // does not change. So the strip can come more than 5 seconds after the
    // notification (#616).
    await expect(strip.getByRole('alert')).toHaveText(
      `Worker asks: ${SECOND}The taskmaster did not answer.`,
      SLOW
    )
    await expect(
      strip.getByRole('list', { name: 'Questions' }).getByRole('listitem').nth(0)
    ).toContainText(`Worker: ${SECOND} with you`)
    await app.close()
  } finally {
    cleanup()
  }
})
