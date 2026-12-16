import { expect, test, type Page } from '@playwright/test'
import { tempFolder } from '../test/helpers/git'
import { launchApp } from './launch'
import { addProject, item, setup } from './pair-setup'

// The issue list's label filter (#76), with the fake `gh`.

function issue(number: number, title: string, labels: string[], body = '') {
  return {
    number,
    title,
    body,
    labels: labels.map((name) => ({ id: name, name, description: '', color: 'ffffff' })),
    url: `https://github.com/fredsoe-io/app/issues/${number}`,
    updatedAt: `2026-12-11T1${number}:00:00Z`
  }
}

/** The pair-setup project, with labels on its issues. */
function labelledSetup() {
  const setUp = setup()
  setUp.scenario.setRules('gh', [
    {
      argsPrefix: ['issue', 'list', '-R', 'fredsoe-io/app'],
      stdout: JSON.stringify([
        issue(3, 'Mirror figure', ['priority:must']),
        issue(4, 'Detailed map', ['blocked'], 'Blocked by #5'),
        issue(5, 'Map data', ['priority:must', 'area:ui']),
        issue(6, 'Check-in', ['area:ui'])
      ])
    },
    { argsPrefix: ['pr', 'list', '-R', 'fredsoe-io/app'], stdout: '[]' }
  ])
  return setUp
}

function pane(page: Page) {
  return page.getByRole('region', { name: 'Issues' })
}

function group(page: Page, name: string) {
  return pane(page).getByRole('region', { name })
}

function label(page: Page, name: string) {
  return pane(page)
    .getByRole('region', { name: 'Filter by label' })
    .getByRole('group', { name, exact: true })
}

function activeFilter(page: Page) {
  return pane(page).getByRole('region', { name: 'Active filter' })
}

test('hides and narrows by label, counts what is shown, clears, and keeps the filter across a restart', async () => {
  const { base, work, scenario } = labelledSetup()
  // The restart reuses the data folder, so it is the test's own (#333).
  const data = tempFolder('hecaton-e2e-')
  try {
    const first = await launchApp({ scenario, userDataDir: data.path })
    let page = first.page
    await addProject(first.app, page, work)

    await expect(group(page, 'Ready').getByRole('listitem')).toHaveCount(3)
    await expect(group(page, 'Ready').getByRole('heading')).toHaveText('Ready 3')
    await expect(group(page, 'Blocked').getByRole('heading')).toHaveText('Blocked 1')
    await expect(activeFilter(page)).toHaveCount(0)

    // Every label on the listed issues, by name, with how many issues carry it.
    await pane(page).getByRole('button', { name: 'Filter', exact: true }).click()
    const labels = pane(page).getByRole('region', { name: 'Filter by label' })
    await expect(labels.getByRole('group')).toHaveText([
      'area:ui2OnlyHide',
      'blocked1OnlyHide',
      'priority:must2OnlyHide'
    ])
    // Each label in its colour (#125), as in the list: blocked is orange.
    await expect(label(page, 'blocked').getByText('blocked', { exact: true })).toHaveCSS(
      'background-color',
      'rgb(255, 127, 0)'
    )

    // "Hide" removes the label's issues, and its group goes with them.
    await label(page, 'blocked').getByRole('button', { name: 'Hide' }).click()
    await expect(label(page, 'blocked').getByRole('button', { name: 'Hide' })).toHaveAttribute(
      'aria-pressed',
      'true'
    )
    await expect(group(page, 'Blocked')).toHaveCount(0)
    await expect(activeFilter(page)).toContainText('hide blocked')
    await expect(activeFilter(page)).toContainText('The filter leaves out 1 issue.')
    // The chip shows the label in its colour, and still says that it hides.
    await expect(activeFilter(page).getByText('blocked', { exact: true })).toHaveCSS(
      'background-color',
      'rgb(255, 127, 0)'
    )

    // "Only" narrows the list. The headings count what is shown.
    await label(page, 'priority:must').getByRole('button', { name: 'Only' }).click()
    await expect(group(page, 'Ready').getByRole('listitem')).toHaveCount(2)
    await expect(group(page, 'Ready').getByRole('heading')).toHaveText('Ready 2')
    await expect(item(page, 'Ready', 'Check-in')).toHaveCount(0)
    await expect(activeFilter(page)).toContainText('The filter leaves out 2 issues.')

    // The active filter stays in view with the control closed.
    await pane(page).getByRole('button', { name: 'Filter', exact: true }).click()
    await expect(labels).toHaveCount(0)
    await expect(activeFilter(page)).toContainText('only priority:must')
    await expect(activeFilter(page)).toContainText('hide blocked')

    // The filter is remembered across a restart.
    await first.app.close()
    const second = await launchApp({ scenario, userDataDir: first.userDataDir })
    page = second.page
    await expect(group(page, 'Ready').getByRole('listitem')).toHaveCount(2)
    await expect(group(page, 'Blocked')).toHaveCount(0)
    await expect(activeFilter(page)).toContainText('only priority:must')
    await expect(activeFilter(page)).toContainText('hide blocked')
    await expect(activeFilter(page)).toContainText('The filter leaves out 2 issues.')

    // Each chip is removed on its own.
    await activeFilter(page).getByRole('button', { name: 'Remove only priority:must' }).click()
    await expect(group(page, 'Ready').getByRole('listitem')).toHaveCount(3)
    await expect(activeFilter(page)).not.toContainText('priority:must')
    await expect(activeFilter(page)).toContainText('The filter leaves out 1 issue.')

    // A filter label that no open issue carries stays among the chips, so it can be removed.
    await pane(page).getByRole('button', { name: 'Filter', exact: true }).click()
    await label(page, 'area:ui').getByRole('button', { name: 'Only' }).click()
    await expect(activeFilter(page)).toContainText('only area:ui')
    scenario.setRules('gh', [
      {
        argsPrefix: ['issue', 'list', '-R', 'fredsoe-io/app'],
        stdout: JSON.stringify([issue(3, 'Mirror figure', ['priority:must'])])
      },
      { argsPrefix: ['pr', 'list', '-R', 'fredsoe-io/app'], stdout: '[]' }
    ])
    await pane(page).getByRole('button', { name: 'Refresh' }).click()
    await expect(pane(page)).toContainText('No issue matches the filter.')
    await expect(activeFilter(page)).toContainText('only area:ui')
    await expect(label(page, 'area:ui')).toContainText('area:ui0')

    // "Clear" brings everything back.
    await activeFilter(page).getByRole('button', { name: 'Clear' }).click()
    await expect(activeFilter(page)).toHaveCount(0)
    await expect(group(page, 'Ready').getByRole('listitem')).toHaveCount(1)
    await expect(item(page, 'Ready', 'Mirror figure')).toBeVisible()
    await second.app.close()
  } finally {
    base.cleanup()
    scenario.cleanup()
    data.cleanup()
  }
})

test('keeps the issue of a running pair listed under a filter that would leave it out', async () => {
  const { base, work, scenario } = labelledSetup()
  try {
    const { app, page } = await launchApp({ scenario })
    await addProject(app, page, work)

    await item(page, 'Ready', 'Mirror figure').getByRole('button', { name: 'Start' }).click()
    await expect(item(page, 'Running', 'Mirror figure')).toContainText('Running')

    await pane(page).getByRole('button', { name: 'Filter', exact: true }).click()
    await label(page, 'priority:must').getByRole('button', { name: 'Hide' }).click()
    await expect(activeFilter(page)).toContainText('hide priority:must')
    // Map data carries the label too, and is left out; the running one stays.
    await expect(item(page, 'Ready', 'Map data')).toHaveCount(0)
    await expect(item(page, 'Running', 'Mirror figure')).toBeVisible()
    await expect(activeFilter(page)).toContainText('The filter leaves out 1 issue.')
    await app.close()
  } finally {
    base.cleanup()
    scenario.cleanup()
  }
})
