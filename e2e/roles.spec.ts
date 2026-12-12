import { expect, test } from '@playwright/test'
import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { launchApp } from './launch'
import { addProject, setup } from './pair-setup'

const PLANNER = `---
name: planner
title: Planner
description: Turns ideas into issues.
belongs-to: project
started-by: you
edits-files: false
approval-counts: false
---

You plan for {{project}}, starting in {{baseFolder}}. The repos are {{repos}}.
`

const RESERVED = PLANNER.replace('name: planner', 'name: chat')

test('starts an agent with one of your own roles, and greys out a role file that is not valid', async () => {
  const { base, work, scenario } = setup()
  try {
    const { app, page, userDataDir } = await launchApp({ scenario })
    await addProject(app, page, work)
    writeFileSync(join(userDataDir, 'roles', 'planner.md'), PLANNER)
    writeFileSync(join(userDataDir, 'roles', 'chat.md'), RESERVED)

    const pane = page.getByRole('region', { name: 'Agents' })
    await pane.getByRole('button', { name: 'New agent' }).click()
    const menu = pane.getByRole('menu', { name: 'New agent' })
    // The roles folder is read again within a few seconds.
    await expect(menu.getByRole('menuitem', { name: /^Planner/ })).toContainText(
      'Turns ideas into issues.',
      { timeout: 15_000 }
    )
    const invalid = menu.getByRole('menuitem', { name: /^chat\.md/ })
    await expect(invalid).toHaveAttribute('aria-disabled', 'true')
    await expect(invalid).toContainText('"chat" is reserved. Choose another name.')

    await menu.getByRole('menuitem', { name: /^Planner/ }).click()
    const agent = pane
      .getByRole('list', { name: 'Agents' })
      .getByRole('button', { name: /^Planner/ })
    await expect(agent).toBeVisible()
    const projectId = JSON.parse(readFileSync(join(userDataDir, 'projects.json'), 'utf8'))
      .selectedProjectId as string
    const name = `hecaton-${projectId}-planner-1`
    expect(scenario.calls().find((call) => call.args[0] === '--bg')?.args).toEqual(
      expect.arrayContaining(['--name', name, '--append-system-prompt-file'])
    )
    expect(scenario.briefs()[name]).toBe(
      `You plan for ${projectId}, starting in ${work}. The repos are fredsoe-io/app at ${work}.\n`
    )
    await expect(page.locator('[data-terminal-id]:visible .xterm-rows')).toContainText(
      `Attached to ${name}`
    )
    await app.close()
  } finally {
    base.cleanup()
    scenario.cleanup()
  }
})

test('opens the roles folder, with an example in it that is not loaded as a role', async () => {
  const { base, work, scenario } = setup()
  try {
    const { app, page, userDataDir } = await launchApp({ scenario })
    await addProject(app, page, work)
    const pane = page.getByRole('region', { name: 'Agents' })
    await pane.getByRole('button', { name: 'New agent' }).click()
    // A test run opens nothing on screen; the example is still put there.
    await pane.getByRole('menuitem', { name: 'Open roles folder' }).click()
    await expect.poll(() => existsSync(join(userDataDir, 'roles', 'example.md.txt'))).toBe(true)
    await expect(pane.getByRole('alert')).toHaveCount(0)
    const example = join(userDataDir, 'roles', 'example.md.txt')
    expect(existsSync(example)).toBe(true)
    expect(readFileSync(example, 'utf8')).toContain('It is not loaded, because its name does not')

    // Not a role: the menu lists no role and no invalid file for it.
    await pane.getByRole('button', { name: 'New agent' }).click()
    await page.waitForTimeout(6_000)
    await pane.getByRole('button', { name: 'New agent' }).click()
    await pane.getByRole('button', { name: 'New agent' }).click()
    await expect(pane.getByRole('menu', { name: 'New agent' }).getByRole('menuitem')).toHaveText([
      /^Chat/,
      'Open roles folder'
    ])
    await app.close()
  } finally {
    base.cleanup()
    scenario.cleanup()
  }
})
