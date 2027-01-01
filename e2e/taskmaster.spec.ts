// #211: the taskmaster leads an issue's team. With it on, Start starts only
// the taskmaster, and the strip says "deciding" until it settles the before
// step: a skip starts the worker, a start brings in the planner, and the
// worker starts once the planner has planned. The team's block lists the
// taskmaster first, then the others in the order of the path. #212: a worker
// that fails wakes the taskmaster, which can send the issue back to planning,
// and a taskmaster that makes no request needs you. #219: with the librarian
// on, an approved and signed-off pull request is put to the taskmaster, which
// skips the after step, and the pull request merges, or starts it, and the
// librarian files. #326: a new project has the taskmaster on, so its team on
// Start begins with it. #432: with the project's option on, the taskmaster
// picks the model and effort of a role left at Default. The fake `claude`
// plays every role, and runs the real request command from the taskmaster's
// brief; the fake `gh` is GitHub.

import { expect, test, type Page } from '@playwright/test'
import { flagValue, type FakeScenario } from '../test/helpers/fakes'
import { github, merges, requests, script, SHA1, typedByRole, type Step } from './fix-setup'
import { launchApp } from './launch'
import {
  addProject,
  item,
  openSettings,
  saveSettings,
  setup,
  switchRolesOn,
  teamBlock,
  teamStrip,
  typeLine
} from './pair-setup'

const SLOW = { timeout: 30_000 }
const QUESTION = 'Round or square corners?'

/**
 * What each request the fake agents ran printed, and its exit code, as the
 * tests here compare them: without the session that ran it and its standard
 * error.
 */
function printed(scenario: FakeScenario): { args: string[]; status: number; stdout: string }[] {
  return requests(scenario).map(({ args, status, stdout }) => ({ args, status, stdout }))
}

/** The roles of the team's block, from the top. */
function shown(page: Page): Promise<string[]> {
  return teamBlock(page, 3)
    .getByRole('button', { name: /^(Taskmaster|Planner|Worker|Reviewer)/ })
    .evaluateAll((buttons) =>
      buttons.map((button) => button.querySelector('.agent-label')?.textContent ?? '')
    )
}

/** The worker opens the pull request, and the reviewer approves it. */
const TO_APPROVAL: Step[] = [
  {
    role: 'worker',
    on: 'start',
    reports: [['implementing'], ['pr-opened', '--pr', '12', '--sha', SHA1], ['waiting']]
  },
  {
    role: 'reviewer',
    on: 'start',
    reports: [['reviewing'], ['verdict', '--verdict', 'approve', '--sha', SHA1], ['waiting']]
  },
  { role: 'worker', on: 'posted a verdict', reports: [] }
]

test("a new project's team begins with the taskmaster alone on Start (#326)", async () => {
  test.setTimeout(60_000)
  const { work, scenario, cleanup } = setup()
  try {
    script(scenario, [{ role: 'taskmaster', on: 'start', reports: [] }])
    const { app, page } = await launchApp({ scenario })
    // As added, with no switch changed: every built-in role is on.
    await addProject(app, page, work, { fullSuite: true })
    await item(page, 'Ready', 'Mirror figure').getByRole('button', { name: 'Start' }).click()

    const team = teamBlock(page, 3)
    const taskmaster = team.getByRole('button', { name: /^Taskmaster/ })
    await expect(taskmaster).toBeVisible(SLOW)
    await taskmaster.click()
    await expect(teamStrip(page).locator('.pair-phase')).toHaveText('#3: deciding', SLOW)
    expect(scenario.sessions().map((session) => session.name)).toEqual([
      'hecaton-work-3-taskmaster'
    ])
    await expect(
      team.getByRole('button', { name: /^(Planner|Worker|Reviewer|Librarian)/ })
    ).toHaveCount(0)
    await app.close()
  } finally {
    cleanup()
  }
})

test('the taskmaster skips planning: the strip says deciding until it does, then the worker builds and it merges', async () => {
  test.setTimeout(120_000)
  const { work, scenario, cleanup } = setup()
  try {
    scenario.setRules('gh', [
      ...github({ head: SHA1, checks: 'pass', main: 'success' }),
      { argsPrefix: ['pr', 'merge', '12'], stdout: '' }
    ])
    // The taskmaster reads the issue on its own; you tell it in its terminal to go on.
    script(scenario, [
      { role: 'taskmaster', on: 'start', reports: [] },
      {
        role: 'taskmaster',
        on: 'Go ahead',
        reports: [],
        requests: [['skip-step', '--step', 'before']]
      },
      ...TO_APPROVAL
    ])
    const { app, page } = await launchApp({ scenario })
    await addProject(app, page, work)
    await switchRolesOn(page, 'Taskmaster')
    await item(page, 'Ready', 'Mirror figure').getByRole('button', { name: 'Start' }).click()

    // Only the taskmaster starts, and the team is deciding.
    const team = teamBlock(page, 3)
    const taskmaster = team.getByRole('button', { name: /^Taskmaster/ })
    await expect(taskmaster).toBeVisible(SLOW)
    await taskmaster.click()
    const strip = teamStrip(page)
    await expect(strip.locator('.pair-phase')).toHaveText('#3: deciding', SLOW)
    await expect(taskmaster).not.toContainText('waiting for')
    expect(scenario.sessions().map((session) => session.name)).toEqual([
      'hecaton-work-3-taskmaster'
    ])
    await expect(team.getByRole('button', { name: /^Worker/ })).toHaveCount(0)

    // It skips the before step: the app says so, and starts the worker.
    await typeLine(page, 'Go ahead')
    await expect
      .poll(() => printed(scenario), SLOW)
      .toEqual([
        {
          args: ['skip-step', '--step', 'before'],
          status: 0,
          stdout: 'Done: skipped the before step.\n'
        }
      ])
    const timeline = strip.getByRole('list', { name: 'Timeline' })
    await expect(timeline).toContainText('Taskmaster asked to skip the before step', SLOW)
    await expect(timeline).toContainText('Done: skipped the before step.')
    await expect(timeline).toContainText('Build step started', SLOW)
    await expect(team.getByRole('button', { name: /^Worker/ })).toBeVisible(SLOW)

    // The worker builds, the reviewer approves: the taskmaster first, the others in path order.
    await expect(team.getByRole('button', { name: /^Reviewer/ })).toBeVisible(SLOW)
    await expect.poll(() => shown(page), SLOW).toEqual(['Taskmaster', 'Worker', 'Reviewer'])
    await expect(taskmaster).not.toContainText('waiting for')
    await team.getByRole('button', { name: /^Worker/ }).click()
    const merge = strip.getByRole('button', { name: 'Merge' })
    await expect(merge).toBeEnabled(SLOW)
    await merge.click()
    await expect(page.locator('details.agents-done summary')).toHaveText('Done (1)', SLOW)
    expect(merges(scenario)).toHaveLength(1)
    // Clean-up stopped the taskmaster with the others.
    await expect
      .poll(() => scenario.sessions().filter((session) => session.status !== undefined), SLOW)
      .toEqual([])
    await app.close()
  } finally {
    cleanup()
  }
})

test('the taskmaster plans first: the planner settles it with you, then the worker starts', async () => {
  test.setTimeout(120_000)
  const { work, scenario, cleanup } = setup()
  try {
    scenario.setRules('gh', github({ head: SHA1, checks: 'pending', main: 'success' }))
    script(scenario, [
      {
        role: 'taskmaster',
        on: 'start',
        reports: [],
        requests: [['start-step', '--step', 'before']]
      },
      {
        role: 'planner',
        on: 'start',
        reports: [['planning'], ['needs-you', '--question', QUESTION]]
      },
      { role: 'planner', on: 'Square', reports: [['planning'], ['planned']] },
      { role: 'worker', on: 'start', reports: [['implementing']] }
    ])
    const { app, page } = await launchApp({ scenario })
    await addProject(app, page, work)
    await switchRolesOn(page, 'Taskmaster', 'Planner')
    await item(page, 'Ready', 'Mirror figure').getByRole('button', { name: 'Start' }).click()

    // The taskmaster asks for the before step: the planner joins the team and asks you.
    const team = teamBlock(page, 3)
    const planner = team.getByRole('button', { name: /^Planner/ })
    await expect(planner).toBeVisible(SLOW)
    await planner.click()
    const strip = teamStrip(page)
    await expect(strip.getByRole('alert')).toHaveText(`Planner asks: ${QUESTION}`, SLOW)
    await expect
      .poll(() => printed(scenario), SLOW)
      .toEqual([
        {
          args: ['start-step', '--step', 'before'],
          status: 0,
          stdout: 'Done: started the before step.\n'
        }
      ])
    const timeline = strip.getByRole('list', { name: 'Timeline' })
    await expect(timeline).toContainText('Taskmaster asked to start the before step')
    await expect(timeline).toContainText('Done: started the before step.')
    // No worker while the planner plans.
    await expect(team.getByRole('button', { name: /^Worker/ })).toHaveCount(0)
    expect(scenario.sessions().map((session) => session.name)).toEqual([
      'hecaton-work-3-taskmaster',
      'hecaton-work-3-planner'
    ])

    // You answer in its terminal; it plans, and the worker starts.
    await typeLine(page, 'Square')
    const worker = team.getByRole('button', { name: /^Worker/ })
    await expect(worker).toBeVisible(SLOW)
    await expect(timeline).toContainText('Build step started', SLOW)
    await worker.click()
    await expect(strip.locator('.pair-phase')).toHaveText('#3: implementing', SLOW)
    // The taskmaster first, then the planner and the worker, as the path runs.
    await expect.poll(() => shown(page), SLOW).toEqual(['Taskmaster', 'Planner', 'Worker'])
    await expect(team.getByRole('button', { name: /^Taskmaster/ })).not.toContainText('waiting for')
    await app.close()
  } finally {
    cleanup()
  }
})

/** The lines the app typed into the team's sessions, by role: not what you typed. */
function appLines(scenario: FakeScenario): [role: string, line: string][] {
  return typedByRole(scenario).filter(([role]) => role !== 'planner')
}

// #212: a worker that fails wakes the taskmaster, which sends the issue back to planning.
test('a worker that fails wakes the taskmaster, which sends the issue back to planning, and the worker reads it again', async () => {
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
        reports: [
          ['implementing'],
          ['failed', '--reason', 'The issue asks for round and square corners.']
        ]
      },
      {
        role: 'taskmaster',
        on: 'The worker failed',
        reports: [],
        requests: [['start-step', '--step', 'before']]
      },
      {
        role: 'planner',
        on: 'start',
        reports: [['planning'], ['needs-you', '--question', QUESTION]]
      },
      { role: 'planner', on: 'Square', reports: [['planning'], ['planned']] },
      { role: 'worker', on: 'updated issue', reports: [['implementing']] }
    ])
    const { app, page } = await launchApp({ scenario })
    await addProject(app, page, work)
    await switchRolesOn(page, 'Taskmaster', 'Planner')
    await item(page, 'Ready', 'Mirror figure').getByRole('button', { name: 'Start' }).click()

    // The worker fails: the taskmaster is told once, with nothing of the reason, and asks for planning.
    const team = teamBlock(page, 3)
    const planner = team.getByRole('button', { name: /^Planner/ })
    await expect(planner).toBeVisible(SLOW)
    expect(appLines(scenario)).toEqual([
      ['taskmaster', 'The worker failed. Run the status command and decide what to do.']
    ])
    await expect
      .poll(() => requests(scenario).map(({ stdout }) => stdout), SLOW)
      .toEqual(['Done: skipped the before step.\n', 'Done: started the before step.\n'])

    // The planner asks you in its terminal, as it does at the start.
    await planner.click()
    const strip = teamStrip(page)
    await expect(strip.getByRole('alert')).toHaveText(`Planner asks: ${QUESTION}`, SLOW)
    const timeline = strip.getByRole('list', { name: 'Timeline' })
    await expect(timeline).toContainText('Taskmaster asked to start the before step')
    await typeLine(page, 'Square')

    // Once it planned, the worker is told to read the issue again, once, and goes on.
    await expect
      .poll(() => appLines(scenario), SLOW)
      .toEqual([
        ['taskmaster', 'The worker failed. Run the status command and decide what to do.'],
        ['worker', 'The planner updated issue fredsoe-io/app#3. Read it again, and continue.']
      ])
    const worker = team.getByRole('button', { name: /^Worker/ })
    await worker.click()
    await expect(strip.locator('.pair-phase')).toHaveText('#3: implementing', SLOW)
    await expect(worker).not.toContainText('failed')
    await app.close()
  } finally {
    cleanup()
  }
})

test('a taskmaster that makes no request needs you, until it decides', async () => {
  test.setTimeout(90_000)
  const { work, scenario, cleanup } = setup()
  try {
    scenario.setRules('gh', github({ head: SHA1, checks: 'pending', main: 'success' }))
    script(scenario, [
      { role: 'taskmaster', on: 'start', reports: [] },
      {
        role: 'taskmaster',
        on: 'Go ahead',
        reports: [],
        requests: [['skip-step', '--step', 'before']]
      },
      { role: 'worker', on: 'start', reports: [['implementing']] }
    ])
    // The wait is shortened for the test.
    const { app, page } = await launchApp({ scenario, env: { HECATON_E2E_STUCK_MS: '1500' } })
    await addProject(app, page, work)
    await switchRolesOn(page, 'Taskmaster')
    await item(page, 'Ready', 'Mirror figure').getByRole('button', { name: 'Start' }).click()

    // It reads the issue and stops without a request: the team needs you, and nothing is typed into it.
    const team = teamBlock(page, 3)
    const taskmaster = team.getByRole('button', { name: /^Taskmaster/ })
    await taskmaster.click()
    const strip = teamStrip(page)
    await expect(strip.getByRole('alert')).toHaveText(
      'The taskmaster has not decided whether #3 is planned first. Ask it in its terminal, or stop the team.',
      SLOW
    )
    const tab = page.getByRole('tab', { selected: true })
    await expect(tab.getByLabel('1 need you')).toHaveText('1')
    expect(appLines(scenario)).toEqual([])

    // You ask it in its terminal; it skips the before step, and the team no longer needs you.
    await typeLine(page, 'Go ahead')
    await expect(team.getByRole('button', { name: /^Worker/ })).toBeVisible(SLOW)
    await expect(strip.getByRole('alert')).toHaveCount(0, SLOW)
    await expect(tab.getByLabel('1 need you')).toHaveCount(0)
    await app.close()
  } finally {
    cleanup()
  }
})

// #219: the taskmaster decides whether the librarian runs.
const AFTER_LINE =
  'PR #12 is approved and signed off. Run the status command and decide whether the librarian runs.'

/** The taskmaster skips planning, the worker opens the pull request, the reviewer approves, the worker signs off. */
const TO_SIGN_OFF: Step[] = [
  { role: 'taskmaster', on: 'start', reports: [], requests: [['skip-step', '--step', 'before']] },
  ...TO_APPROVAL.slice(0, 2),
  { role: 'worker', on: 'posted a verdict', reports: [['signed-off', '--pr', '12']] }
]

test('the taskmaster skips the after step: Merge waits for it, then the pull request merges with no librarian', async () => {
  test.setTimeout(120_000)
  const { work, scenario, cleanup } = setup()
  try {
    scenario.setRules('gh', [
      ...github({ head: SHA1, checks: 'pass', main: 'success' }),
      { argsPrefix: ['pr', 'merge', '12'], stdout: '' }
    ])
    // Told of the sign-off, it waits; you tell it in its terminal to skip.
    script(scenario, [
      ...TO_SIGN_OFF,
      { role: 'taskmaster', on: AFTER_LINE, reports: [] },
      {
        role: 'taskmaster',
        on: 'Nothing to file',
        reports: [],
        requests: [['skip-step', '--step', 'after']]
      }
    ])
    const { app, page } = await launchApp({ scenario })
    await addProject(app, page, work)
    await switchRolesOn(page, 'Taskmaster', 'Librarian')
    await item(page, 'Ready', 'Mirror figure').getByRole('button', { name: 'Start' }).click()

    // The line goes to the taskmaster, once, and the librarian is not started.
    await expect.poll(() => appLines(scenario), SLOW).toContainEqual(['taskmaster', AFTER_LINE])
    const team = teamBlock(page, 3)
    const taskmaster = team.getByRole('button', { name: /^Taskmaster/ })
    await taskmaster.click()
    const strip = teamStrip(page)
    const merge = strip.getByRole('button', { name: 'Merge' })
    await expect(strip.getByText('Waiting for the taskmaster.')).toBeVisible(SLOW)
    await expect(merge).toBeDisabled()
    await expect(team.getByRole('button', { name: /^Librarian/ })).toHaveCount(0)

    // It skips the after step: the app says so, and the merge no longer waits.
    await typeLine(page, 'Nothing to file')
    await expect
      .poll(() => printed(scenario).at(-1), SLOW)
      .toEqual({
        args: ['skip-step', '--step', 'after'],
        status: 0,
        stdout: 'Done: skipped the after step.\n'
      })
    const timeline = strip.getByRole('list', { name: 'Timeline' })
    await expect(timeline).toContainText('After step put to taskmaster-1')
    await expect(timeline).toContainText('Taskmaster asked to skip the after step', SLOW)
    await expect(timeline).toContainText('Done: skipped the after step.')
    await expect(merge).toBeEnabled(SLOW)
    await expect(strip.getByText('Waiting for the taskmaster.')).toHaveCount(0)

    await merge.click()
    await expect(page.locator('details.agents-done summary')).toHaveText('Done (1)', SLOW)
    expect(merges(scenario)).toHaveLength(1)
    expect(appLines(scenario).filter(([, line]) => line === AFTER_LINE)).toHaveLength(1)
    expect(scenario.sessions().map((session) => session.name)).not.toContain(
      'hecaton-work-3-librarian'
    )
    await app.close()
  } finally {
    cleanup()
  }
})

test('the taskmaster starts the after step: the librarian files, and the pull request merges once it reported', async () => {
  test.setTimeout(120_000)
  const { work, scenario, cleanup } = setup()
  try {
    scenario.setRules('gh', [
      ...github({ head: SHA1, checks: 'pass', main: 'success' }),
      { argsPrefix: ['pr', 'merge', '12'], stdout: '' }
    ])
    script(scenario, [
      ...TO_SIGN_OFF,
      {
        role: 'taskmaster',
        on: AFTER_LINE,
        reports: [],
        requests: [['start-step', '--step', 'after']]
      },
      { role: 'librarian', on: 'start', reports: [['filing'], ['nothing-to-file']] }
    ])
    const { app, page } = await launchApp({ scenario })
    await addProject(app, page, work)
    await switchRolesOn(page, 'Taskmaster', 'Librarian')
    await item(page, 'Ready', 'Mirror figure').getByRole('button', { name: 'Start' }).click()

    // Asked, it starts the after step: the app starts the librarian.
    const team = teamBlock(page, 3)
    const librarian = team.getByRole('button', { name: /^Librarian/ })
    await expect(librarian).toBeVisible(SLOW)
    await expect
      .poll(() => printed(scenario).at(-1), SLOW)
      .toEqual({
        args: ['start-step', '--step', 'after'],
        status: 0,
        stdout: 'Done: started the after step.\n'
      })
    expect(appLines(scenario).filter(([, line]) => line === AFTER_LINE)).toEqual([
      ['taskmaster', AFTER_LINE]
    ])

    // It finds nothing to file, and the pull request merges.
    await librarian.click()
    const strip = teamStrip(page)
    const timeline = strip.getByRole('list', { name: 'Timeline' })
    await expect(timeline).toContainText('Taskmaster asked to start the after step', SLOW)
    await expect(timeline).toContainText('Done: started the after step.')
    await expect(timeline).toContainText('Librarian found nothing to file', SLOW)
    const merge = strip.getByRole('button', { name: 'Merge' })
    await expect(merge).toBeEnabled(SLOW)
    await merge.click()
    await expect(page.locator('details.agents-done summary')).toHaveText('Done (1)', SLOW)
    expect(merges(scenario)).toHaveLength(1)
    await app.close()
  } finally {
    cleanup()
  }
})

test('the taskmaster picks the model and effort of the worker left at Default, and the worker starts on them (#432)', async () => {
  test.setTimeout(60_000)
  const { work, scenario, cleanup } = setup()
  try {
    const CHOOSE = ['choose', '--step', 'build', '--model', 'sonnet', '--effort', 'high']
    script(scenario, [
      {
        role: 'taskmaster',
        on: 'start',
        reports: [],
        requests: [CHOOSE, ['skip-step', '--step', 'before']]
      },
      { role: 'worker', on: 'start', reports: [['implementing']] }
    ])
    const { app, page } = await launchApp({ scenario })
    await addProject(app, page, work)
    // The taskmaster on, and the option next to the roles' Model and Effort; the Worker at Default.
    const settings = await openSettings(page)
    await settings
      .getByRole('group', { name: 'Roles', exact: true })
      .getByRole('switch', { name: 'Taskmaster', exact: true })
      .check()
    const option = settings.getByLabel(
      'The taskmaster picks the model and effort of roles left at Default'
    )
    await expect(option).not.toBeChecked()
    await option.check()
    await saveSettings(settings)
    await item(page, 'Ready', 'Mirror figure').getByRole('button', { name: 'Start' }).click()

    await expect
      .poll(() => printed(scenario), SLOW)
      .toEqual([
        {
          args: CHOOSE,
          status: 0,
          stdout: 'Done: chose sonnet, high effort for the Worker.\n'
        },
        {
          args: ['skip-step', '--step', 'before'],
          status: 0,
          stdout: 'Done: skipped the before step.\n'
        }
      ])

    // The worker is started with what was chosen for it.
    const workerStarts = () =>
      scenario.starts().filter((args) => flagValue(args, '--name') === 'hecaton-work-3-worker')
    await expect.poll(() => workerStarts().length, SLOW).toBe(1)
    const [start] = workerStarts()
    expect(flagValue(start, '--model')).toBe('sonnet')
    expect(flagValue(start, '--effort')).toBe('high')

    // Its row says what it runs on, and the timeline what was chosen and by whom.
    const team = teamBlock(page, 3)
    await expect(team.getByLabel('Type and model of Worker')).toContainText(
      'sonnet, high effort',
      SLOW
    )
    await team.getByRole('button', { name: /^Taskmaster/ }).click()
    const timeline = teamStrip(page).getByRole('list', { name: 'Timeline' })
    await expect(timeline).toContainText(
      'Taskmaster asked to choose sonnet, high effort for the build step',
      SLOW
    )
    await expect(timeline).toContainText('Done: chose sonnet, high effort for the Worker.')
    await app.close()
  } finally {
    cleanup()
  }
})
