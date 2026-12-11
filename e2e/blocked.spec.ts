import { expect, test } from '@playwright/test'
import { join } from 'node:path'
import { createFakeScenario, type FakeRule } from '../test/helpers/fakes'
import { createRepo, tempFolder } from '../test/helpers/git'
import { launchApp } from './launch'

function rules(blockerState: 'OPEN' | 'CLOSED'): FakeRule[] {
  return [
    {
      argsPrefix: ['issue', 'list', '-R', 'fredsoe-io/app'],
      stdout: JSON.stringify([
        {
          number: 3,
          title: 'Show the new chart',
          body: 'Needs the library first.\n\n**Blocked by** fredsoe-io/lib#7',
          labels: [],
          url: 'https://github.com/fredsoe-io/app/issues/3',
          updatedAt: '2026-12-11T10:00:00Z'
        }
      ])
    },
    { argsPrefix: ['pr', 'list', '-R', 'fredsoe-io/app'], stdout: '[]' },
    {
      args: ['issue', 'view', '7', '-R', 'fredsoe-io/lib', '--json', 'state'],
      stdout: JSON.stringify({ state: blockerState })
    }
  ]
}

test('shows a blocked issue with its blocker, and moves it to Ready when the blocker closes', async () => {
  const base = tempFolder('hecaton-blocked-')
  const scenario = createFakeScenario({ gh: rules('OPEN') })
  try {
    createRepo(join(base.path, 'app'), {
      origin: 'https://github.com/fredsoe-io/app.git',
      originHead: 'main'
    })
    const { app, page } = await launchApp({ scenario })
    await app.evaluate(({ dialog }, picked) => {
      dialog.showOpenDialog = (async () => ({
        canceled: false,
        filePaths: [picked]
      })) as typeof dialog.showOpenDialog
    }, base.path)
    await page.getByRole('button', { name: 'Add project' }).click()

    const pane = page.getByRole('region', { name: 'Issues' })
    const blocked = pane.getByRole('region', { name: 'Blocked' })
    await expect(blocked).toContainText('Show the new chart')
    const blockers = blocked.getByRole('list', { name: 'Blockers of #3' })
    await expect(blockers).toContainText('Blocked by fredsoe-io/lib#7 open')
    await expect(blockers.getByRole('link', { name: 'fredsoe-io/lib#7' })).toHaveAttribute(
      'href',
      'https://github.com/fredsoe-io/lib/issues/7'
    )
    await expect(pane.getByRole('region', { name: 'Ready' })).toHaveCount(0)

    // The blocker closes on GitHub. The next refresh moves the issue by itself.
    scenario.setRules('gh', rules('CLOSED'))
    await pane.getByRole('button', { name: 'Refresh' }).click()
    const ready = pane.getByRole('region', { name: 'Ready' })
    await expect(ready).toContainText('Show the new chart')
    await expect(ready).toContainText('Blocked by fredsoe-io/lib#7 closed')
    await expect(pane.getByRole('region', { name: 'Blocked' })).toHaveCount(0)
    await app.close()
  } finally {
    base.cleanup()
    scenario.cleanup()
  }
})
