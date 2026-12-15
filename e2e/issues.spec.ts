import { expect, test, type ElectronApplication } from '@playwright/test'
import { join } from 'node:path'
import { createFakeScenario } from '../test/helpers/fakes'
import { createRepo, tempFolder } from '../test/helpers/git'
import { launchApp } from './launch'

async function pickFolderWith(app: ElectronApplication, folder: string): Promise<void> {
  await app.evaluate(({ dialog }, picked) => {
    dialog.showOpenDialog = (async () => ({
      canceled: false,
      filePaths: [picked]
    })) as typeof dialog.showOpenDialog
  }, folder)
}

function issue(repo: string, number: number, title: string, labels: string[], updatedAt: string) {
  return {
    number,
    title,
    body: '',
    labels: labels.map((name) => ({ id: name, name, description: '', color: 'ffffff' })),
    url: `https://github.com/${repo}/issues/${number}`,
    updatedAt
  }
}

test('lists the open issues of every repo in the project, with repo names and labels', async () => {
  const base = tempFolder('hecaton-issues-')
  const scenario = createFakeScenario({
    gh: [
      {
        argsPrefix: ['issue', 'list', '-R', 'fredsoe-io/finans-api'],
        stdout: JSON.stringify([
          issue(
            'fredsoe-io/finans-api',
            12,
            'Export to CSV',
            ['area:api', 'bug'],
            '2026-12-11T10:00:00Z'
          ),
          issue(
            'fredsoe-io/finans-api',
            13,
            'Waiting on Jacob',
            ['needs:jacob'],
            '2026-12-11T11:00:00Z'
          )
        ])
      },
      {
        argsPrefix: ['issue', 'list', '-R', 'fredsoe-io/finans-web'],
        stdout: JSON.stringify([
          issue(
            'fredsoe-io/finans-web',
            4,
            'Dark mode',
            ['area:ui', 'blocked'],
            '2026-12-11T12:00:00Z'
          ),
          issue('fredsoe-io/finans-web', 5, 'Fix the chart', [], '2026-12-10T09:00:00Z')
        ])
      },
      { argsPrefix: ['pr', 'list', '-R', 'fredsoe-io/finans-api'], stdout: '[]' },
      {
        argsPrefix: ['pr', 'list', '-R', 'fredsoe-io/finans-web'],
        stdout: JSON.stringify([
          {
            number: 20,
            headRefName: 'fix-chart',
            url: 'https://github.com/fredsoe-io/finans-web/pull/20',
            closingIssuesReferences: [
              { number: 5, repository: { name: 'finans-web', owner: { login: 'fredsoe-io' } } }
            ]
          }
        ])
      }
    ]
  })
  try {
    createRepo(join(base.path, 'api'), {
      origin: 'https://github.com/fredsoe-io/finans-api.git',
      originHead: 'main'
    })
    createRepo(join(base.path, 'web'), {
      origin: 'git@github.com:fredsoe-io/finans-web.git',
      originHead: 'main'
    })

    const { app, page } = await launchApp({ scenario })
    await pickFolderWith(app, base.path)
    await page.getByRole('button', { name: 'Add project' }).click()

    const pane = page.getByRole('region', { name: 'Issues' })
    const ready = pane.getByRole('region', { name: 'Ready' })
    const hasOpenPr = pane.getByRole('region', { name: 'Has open PR' })
    await expect(ready.getByRole('listitem')).toHaveCount(3)

    // By number, lowest first, across repos (#241), each with its repo name,
    // since the project has two repos. #13 was updated after #12, but no longer comes first.
    await expect(ready.getByRole('listitem').nth(0)).toContainText('#4Dark mode')
    await expect(ready.getByRole('listitem').nth(0)).toContainText('finans-web')
    await expect(ready.getByRole('listitem').nth(1)).toContainText('#12Export to CSV')
    await expect(ready.getByRole('listitem').nth(1)).toContainText('finans-api')
    // No label is hidden by default (#77): needs:jacob is listed with its label like any other.
    await expect(ready.getByRole('listitem').nth(2)).toContainText('#13Waiting on Jacob')
    await expect(ready.getByRole('listitem').nth(2)).toContainText('needs:jacob')
    // Labels are drawn in their colours (#125): a bug red with white text, and
    // blocked orange with black, so the two never look alike.
    const bug = ready.getByRole('listitem').nth(1).getByText('bug', { exact: true })
    const blocked = ready.getByRole('listitem').nth(0).getByText('blocked', { exact: true })
    await expect(bug).toHaveCSS('background-color', 'rgb(227, 26, 28)')
    await expect(bug).toHaveCSS('color', 'rgb(255, 255, 255)')
    await expect(blocked).toHaveCSS('background-color', 'rgb(255, 127, 0)')
    await expect(blocked).toHaveCSS('color', 'rgb(0, 0, 0)')
    // The title shows the issue in the middle (#85), where "Open on GitHub" links to it.
    await ready.getByRole('button', { name: 'Export to CSV' }).click()
    const shown = page.getByRole('region', { name: 'Issue', exact: true })
    await expect(shown.getByRole('link', { name: 'Open on GitHub' })).toHaveAttribute(
      'href',
      'https://github.com/fredsoe-io/finans-api/issues/12'
    )
    // The issue view draws its labels in the same colours.
    await expect(shown.getByText('bug', { exact: true })).toHaveCSS(
      'background-color',
      'rgb(227, 26, 28)'
    )

    await expect(hasOpenPr.getByRole('listitem')).toHaveCount(1)
    await expect(hasOpenPr).toContainText('Fix the chart')
    await expect(hasOpenPr).toContainText('PR #20')
    await app.close()
  } finally {
    base.cleanup()
    scenario.cleanup()
  }
})

test('shows a repo gh cannot read, and still lists the others', async () => {
  const base = tempFolder('hecaton-issues-')
  const scenario = createFakeScenario({
    gh: [
      {
        argsPrefix: ['issue', 'list', '-R', 'fredsoe-io/open'],
        stdout: JSON.stringify([
          issue('fredsoe-io/open', 1, 'Visible issue', [], '2026-12-11T10:00:00Z')
        ])
      },
      { argsPrefix: ['pr', 'list', '-R', 'fredsoe-io/open'], stdout: '[]' },
      {
        argsPrefix: ['issue', 'list', '-R', 'fredsoe-io/secret'],
        stderr: "GraphQL: Could not resolve to a Repository with the name 'fredsoe-io/secret'.",
        exitCode: 1
      },
      {
        argsPrefix: ['pr', 'list', '-R', 'fredsoe-io/secret'],
        stderr: "GraphQL: Could not resolve to a Repository with the name 'fredsoe-io/secret'.",
        exitCode: 1
      }
    ]
  })
  try {
    createRepo(join(base.path, 'open'), {
      origin: 'https://github.com/fredsoe-io/open.git',
      originHead: 'main'
    })
    createRepo(join(base.path, 'secret'), {
      origin: 'https://github.com/fredsoe-io/secret.git',
      originHead: 'main'
    })

    const { app, page } = await launchApp({ scenario })
    await pickFolderWith(app, base.path)
    await page.getByRole('button', { name: 'Add project' }).click()

    const pane = page.getByRole('region', { name: 'Issues' })
    await expect(pane.getByRole('alert')).toContainText(
      'fredsoe-io/secret: No access to this repository'
    )
    await expect(pane.getByRole('region', { name: 'Ready' })).toContainText('Visible issue')
    await app.close()
  } finally {
    base.cleanup()
    scenario.cleanup()
  }
})
