// #220: the taskmaster asks a librarian a question, and gets the answer back
// as a message file. The fake `claude` plays the taskmaster, the worker and
// the librarian, and runs the real report and request commands from their
// briefs: the worker asks the taskmaster, the taskmaster asks a librarian
// with `ask-librarian`, the app starts one for the question, the librarian
// answers the taskmaster, and the taskmaster passes the answer on to the
// worker. The app stops the librarian once it answered. Nothing needs you.
// The fake `gh` is GitHub.

import { expect, test, type Page } from '@playwright/test'
import { existsSync, readdirSync, readFileSync, realpathSync } from 'node:fs'
import { join } from 'node:path'
import type { FakeScenario } from '../test/helpers/fakes'
import { github, script, SHA1 } from './fix-setup'
import { launchApp } from './launch'
import { addProject, item, setup, teamBlock, teamStrip } from './pair-setup'

const SLOW = { timeout: 30_000 }
const ASKED_BY_WORKER = 'Why are archived rows kept?'
/** The taskmaster's question, as it writes it for a librarian: two lines, with code. */
const QUESTION = 'Why does `listRows` keep archived rows?\nWhich issue decided it?\n'
const LOOKED_UP = 'Since #41: the audit reads them, see `src/audit.ts`.\n'
const PASSED = 'Keep them: the audit needs them (#41).\n'
const QUESTION_FILE = '001-taskmaster-1-to-librarian-q1.md'
const ANSWER_FILE = '002-librarian-q1-to-taskmaster-1.md'
const PASSED_FILE = '003-taskmaster-1-to-worker-1.md'
const ASKED = 'The worker has a question. Run the status command and decide.'
const LIBRARIAN_ANSWERED = `The librarian answered your question. Read ${ANSWER_FILE} in your messages folder and continue.`
const TASKMASTER_ANSWERED = `The taskmaster answered your question. Read ${PASSED_FILE} in your messages folder and continue.`

/** Switches the Taskmaster and the Librarian on in the project's settings. */
async function switchRolesOn(page: Page): Promise<void> {
  await page.getByRole('button', { name: 'Settings', exact: true }).click()
  const dialog = page.getByRole('dialog', { name: 'Project settings' })
  const roles = dialog.getByRole('group', { name: 'Roles' })
  await roles.getByRole('switch', { name: 'Taskmaster' }).check()
  await roles.getByRole('switch', { name: 'Librarian' }).check()
  await dialog.getByRole('button', { name: 'Save' }).click()
  await expect(dialog).toHaveCount(0)
}

/** The lines the app typed, by the session they went to: not what you typed. */
function typedByApp(scenario: FakeScenario, yours: string[]): [string, string][] {
  return scenario
    .typed()
    .filter(({ line }) => !yours.includes(line))
    .map(({ name, line }) => [name, line])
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

test('the taskmaster asks a librarian, which answers it in a message file and is stopped', async () => {
  test.setTimeout(120_000)
  const { base, work, scenario } = setup()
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
        reports: [['implementing'], ['needs-you', '--question', ASKED_BY_WORKER]]
      },
      {
        role: 'taskmaster',
        on: 'has a question',
        reports: [],
        requests: [{ args: ['ask-librarian'], stdin: QUESTION }]
      },
      // Started for the question, it reads it; you tell it to answer.
      { role: 'librarian', on: 'start', reports: [] },
      {
        role: 'librarian',
        on: 'Answer it',
        reports: [],
        requests: [{ args: ['answer', '--to', 'taskmaster-1'], stdin: LOOKED_UP }]
      },
      {
        role: 'taskmaster',
        on: 'The librarian answered your question',
        reports: [],
        requests: [{ args: ['answer', '--to', 'worker-1'], stdin: PASSED }]
      },
      { role: 'worker', on: 'The taskmaster answered your question', reports: [['implementing']] }
    ])
    const { app, page, userDataDir } = await launchApp({ scenario })
    await addProject(app, page, work)
    await switchRolesOn(page)
    await item(page, 'Ready', 'Mirror figure').getByRole('button', { name: 'Start' }).click()

    // The taskmaster asks a librarian: the app starts one for the question.
    const team = teamBlock(page, 3)
    const worker = team.getByRole('button', { name: /^Worker/ })
    const librarian = team.getByRole('button', { name: /^Librarian/ })
    await expect(librarian).toBeVisible(SLOW)
    await expect
      .poll(() => requests(scenario).map(({ args, stdout }) => [args, stdout]), SLOW)
      .toEqual([
        [['skip-step', '--step', 'before'], 'Done: skipped the before step.\n'],
        [['ask-librarian'], `Done: asked librarian-q1 the question in ${QUESTION_FILE}.\n`]
      ])

    // The question is with the librarian, and still the taskmaster's: nothing needs you.
    await expect(worker).toContainText('asked the taskmaster')
    await worker.click()
    const strip = teamStrip(page)
    await expect(strip.locator('.pair-asked')).toHaveText(
      `Worker asked the taskmaster: ${ASKED_BY_WORKER}`
    )
    const questions = strip.getByRole('list', { name: 'Questions' }).getByRole('listitem')
    await expect(questions.nth(0)).toContainText(`Worker: ${ASKED_BY_WORKER} with a librarian`)
    const timeline = strip.getByRole('list', { name: 'Timeline' })
    await expect(timeline).toContainText('Taskmaster asked a librarian a question')
    await expect(timeline).toContainText(
      `Done: asked librarian-q1 the question in ${QUESTION_FILE}.`
    )
    await expect(strip.getByRole('alert')).toHaveCount(0)

    // Its question is a message file, and its brief says to read it, read-only, for the issue.
    const projectId = JSON.parse(readFileSync(join(userDataDir, 'projects.json'), 'utf8'))
      .selectedProjectId as string
    const pairId = JSON.parse(readFileSync(join(userDataDir, 'pairs', `${projectId}.json`), 'utf8'))
      .pairs[0].id as string
    const messages = join(realpathSync(userDataDir), 'teams', projectId, pairId, 'messages')
    const question = readFileSync(join(messages, QUESTION_FILE), 'utf8')
    expect(question).toMatch(/^From: taskmaster-1 \(taskmaster\)\nTo: librarian-q1 \(librarian\)\n/)
    expect(question).not.toContain('Question:')
    expect(question.endsWith(`\n---\n\n${QUESTION}`)).toBe(true)
    const brief = scenario.briefs()['hecaton-work-3-librarian-q1'] ?? ''
    expect(brief).toContain(
      'You were started by the app for one question of the team that works on issue'
    )
    expect(brief).toContain(`Read the question: the file \`${QUESTION_FILE}\``)
    expect(brief).toContain('Change no files, and do not commit or push.')

    // You tell the librarian to answer: its answer goes to the taskmaster,
    // which passes it on to the worker.
    await librarian.click()
    await page.locator('[data-terminal-id]:visible').click()
    await page.keyboard.type('Answer it')
    await page.keyboard.press('Enter')

    await expect
      .poll(() => typedByApp(scenario, ['Answer it']), SLOW)
      .toEqual([
        ['hecaton-work-3-taskmaster', ASKED],
        ['hecaton-work-3-taskmaster', LIBRARIAN_ANSWERED],
        ['hecaton-work-3-worker', TASKMASTER_ANSWERED]
      ])
    expect(readdirSync(messages).sort()).toEqual([QUESTION_FILE, ANSWER_FILE, PASSED_FILE])
    expect(readFileSync(join(messages, ANSWER_FILE), 'utf8')).toContain(
      `Question: ${QUESTION.replace(/\s+/g, ' ').trim()}`
    )

    // Once it answered, the app stopped it: you can restart it.
    await expect(librarian).toContainText('stopped', SLOW)
    await expect(team.getByRole('button', { name: 'Restart Librarian' })).toBeVisible()

    // The Questions list has what the librarian found, then the answer, in full.
    await worker.click()
    await expect(questions.nth(0)).toContainText(`Worker: ${ASKED_BY_WORKER} answered`, SLOW)
    await expect(questions.nth(0)).toContainText(`Librarian: ${LOOKED_UP.trim()}`)
    await expect(questions.nth(0)).toContainText(`Taskmaster: ${PASSED.trim()}`)
    await expect(timeline).toContainText('Librarian answered taskmaster-1')
    await expect(timeline).toContainText('Answer delivered to taskmaster-1')
    await expect(timeline).toContainText('Stopped librarian-q1')
    await expect(strip.getByRole('alert')).toHaveCount(0)
    await app.close()
  } finally {
    base.cleanup()
    scenario.cleanup()
  }
})
