// Role packs (#577): a project role of one project of the app, with its icon
// next to its file and its skills in its repo's .claude/skills/, that any
// other project adds from Settings > Roles, where the other projects' project
// roles are listed with Add. An added pack is a row of the project, on, with
// Remove, saved in its settings; it is in the agent bar, its sessions get its
// repo's skills, and a change to it reaches every project that added it. A
// pack whose project is removed keeps its row with the reason and leaves the
// bar. The taskmaster's brief lists an added pack and picks it as it picks a
// project role (#222). The fake `claude` and `gh` only.

import { expect, test, type Page } from '@playwright/test'
import { mkdirSync, readFileSync, readlinkSync, realpathSync, rmSync, writeFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { createRepo, tempFolder } from '../test/helpers/git'
import { flagValue } from '../test/helpers/fakes'
import { firstTeam, requests, script } from './fix-setup'
import { launchApp } from './launch'
import {
  addProject,
  agentBar,
  agentsPane,
  columnNames,
  item,
  openSettings,
  saveSettings,
  setup,
  switchRolesOn
} from './pair-setup'

const SLOW = { timeout: 20_000 }

/** The app's skills folder in a run from the source folder (docs/wiki/stack-and-tooling.md). */
const SKILLS = resolve(__dirname, '..', 'resources', 'skills')

/** Every folder a `claude --bg` call loads as a plugin, in its order. */
function pluginDirs(args: readonly string[] | undefined): string[] {
  return (args ?? []).flatMap((arg, at) => (arg === '--plugin-dir' ? [args?.[at + 1] ?? ''] : []))
}

/**
 * A project role with a skill shared with the other. Names with no dash: the
 * fake `claude` reads a team agent's role from the last part of its session's name.
 */
function packRole(name: string, title: string, step: string, description: string): string {
  return `---
name: ${name}
title: ${title}
description: ${description}
step: ${step}
skills: [game-feel]
---
`
}

const TESTER = 'Plays every build for game feel and bugs'

/**
 * The repo of the project `godot` that holds the packs: a game tester at
 * review with its icon and a game dev at build, both with the skill
 * `game-feel`, kept once in the repo's .claude/skills/.
 */
function packsRepo(folder: string): { roles: string } {
  createRepo(folder, {
    origin: 'https://github.com/fredsoe-io/gamedev-notes.git',
    originHead: 'main'
  })
  const roles = join(folder, '.hecaton', 'roles')
  mkdirSync(roles, { recursive: true })
  writeFileSync(
    join(roles, 'gametester.md'),
    packRole('gametester', 'Game tester', 'review', TESTER)
  )
  // A gold disc in a cream ring.
  writeFileSync(
    join(roles, 'gametester.svg'),
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 48 48">
  <circle cx="24" cy="24" r="18" fill="none" stroke="#f3eee3" stroke-width="3"/>
  <circle cx="24" cy="24" r="8" fill="#f2b544"/>
</svg>
`
  )
  writeFileSync(
    join(roles, 'gamedev.md'),
    packRole('gamedev', 'Game dev', 'build', 'Builds gameplay in Godot')
  )
  mkdirSync(join(folder, '.claude', 'skills', 'game-feel'), { recursive: true })
  writeFileSync(
    join(folder, '.claude', 'skills', 'game-feel', 'SKILL.md'),
    '---\nname: game-feel\ndescription: What makes a game feel good.\n---\n\nKeep it juicy.\n'
  )
  return { roles }
}

/** Selects a project's tab, by its name. */
async function selectProject(page: Page, name: string): Promise<void> {
  await page.getByRole('tablist', { name: 'Projects' }).getByRole('tab', { name }).click()
}

/** Adds the role pack of this title to the selected project in its settings, and saves. */
async function addPack(page: Page, title: string): Promise<void> {
  const dialog = await openSettings(page)
  const part = dialog.getByRole('group', { name: 'Roles' })
  await part.getByRole('button', { name: `Add ${title}` }).click()
  await expect(part.getByRole('switch', { name: title, exact: true })).toBeChecked()
  await saveSettings(dialog)
}

test("adds one role pack of another project to two projects, from Settings > Roles, with its icon and its repo's skills, keeps it across a restart, and keeps its row with the reason once its project is removed", async () => {
  test.setTimeout(150_000)
  const { work, scenario, cleanup } = setup()
  const base = tempFolder('hecaton-role-packs-')
  const data = tempFolder('hecaton-e2e-')
  const godot = join(base.path, 'godot')
  const { roles } = packsRepo(godot)
  // A third project, a folder with no repo of its own.
  const arcade = join(base.path, 'arcade')
  mkdirSync(arcade)
  scenario.setRules('gh', [
    ...scenario.rules('gh'),
    { argsPrefix: ['issue', 'list', '-R', 'fredsoe-io/gamedev-notes'], stdout: '[]' },
    { argsPrefix: ['pr', 'list', '-R', 'fredsoe-io/gamedev-notes'], stdout: '[]' }
  ])
  try {
    const first = await launchApp({ scenario, userDataDir: data.path })
    const { app, page } = first
    // The project that holds the packs has them as its own project roles.
    await addProject(app, page, godot)
    await expect
      .poll(() => columnNames(page))
      .toEqual(['Generalist', 'Worker', 'Game dev', 'Reviewer', 'Game tester'])

    // Another project lists them under its rows, each with Add, and has neither.
    await addProject(app, page, work)
    await expect.poll(() => columnNames(page)).toEqual(['Generalist', 'Worker', 'Reviewer'])
    const dialog = await openSettings(page)
    const part = dialog.getByRole('group', { name: 'Roles' })
    const offered = part.getByRole('list', { name: 'Roles from other projects:' })
    await expect(offered.getByRole('listitem')).toHaveCount(2)
    const offer = offered.getByRole('listitem').filter({ hasText: 'Game tester' })
    await expect(offer).toContainText(TESTER)
    await expect(offer).toContainText(
      'From the project godot: .hecaton/roles/gametester.md in godot'
    )
    await expect(part.getByRole('switch', { name: 'Game tester' })).toHaveCount(0)

    // Add: a row of the project, on, with where it comes from and Remove. The
    // game dev stays to add: a project adds only the packs it wants.
    await offer.getByRole('button', { name: 'Add Game tester' }).click()
    const row = part.getByRole('group', { name: 'Game tester', exact: true })
    await expect(row.getByRole('switch', { name: 'Game tester' })).toBeChecked()
    await expect(row).toContainText('From the project godot: .hecaton/roles/gametester.md in godot')
    await expect(row).toContainText('hecaton:reviewing, game-feel')
    await expect(row.getByRole('button', { name: 'Remove Game tester' })).toBeVisible()
    await expect(offered.getByRole('listitem')).toHaveCount(1)
    await expect(offered).toContainText('Game dev')

    // Remove takes it out again, and Add brings it back; nothing is saved before Save.
    await row.getByRole('button', { name: 'Remove Game tester' }).click()
    await expect(row).toHaveCount(0)
    await expect(offered.getByRole('listitem')).toHaveCount(2)
    await expect.poll(() => columnNames(page)).toEqual(['Generalist', 'Worker', 'Reviewer'])
    await offer.getByRole('button', { name: 'Add Game tester' }).click()
    await expect(row.getByRole('switch', { name: 'Game tester' })).toBeChecked()
    await saveSettings(dialog)

    // In the bar, after the reviewer, with its own icon: the two circles.
    await expect
      .poll(() => columnNames(page))
      .toEqual(['Generalist', 'Worker', 'Reviewer', 'Game tester'])
    const icon = agentBar(page).getByRole('button', { name: 'Game tester', exact: true })
    await expect(icon.locator('svg path')).toHaveCount(2)
    await expect(icon.locator('svg text')).toHaveCount(0)

    // Started from the bar, on the reviewer's brief with its own skill, and
    // with the skills of the repo it comes from, found among the app's
    // projects: a link to godot's .claude/skills/ next to its brief.
    await icon.click()
    await expect(agentsPane(page).getByRole('button', { name: /^Game tester/ })).toBeVisible()
    const start = scenario.starts()[0]
    expect(flagValue(start, '--name')).toBe('hecaton-work-gametester-1')
    const plugin = (flagValue(start, '--append-system-prompt-file') ?? '').replace(
      /\.md$/,
      '.skills'
    )
    expect(pluginDirs(start)).toEqual([SKILLS, plugin])
    expect(readlinkSync(join(plugin, 'skills'))).toBe(
      join(realpathSync(godot), '.claude', 'skills')
    )
    expect(readFileSync(join(plugin, 'skills', 'game-feel', 'SKILL.md'), 'utf8')).toContain(
      'Keep it juicy.'
    )
    const brief = scenario.briefs()['hecaton-work-gametester-1'] ?? ''
    expect(brief).toContain('# You are the Game tester')
    expect(brief).toContain('`hecaton:reviewing`, `game-feel`')

    // A third project adds the same pack.
    await addProject(app, page, arcade)
    await addPack(page, 'Game tester')
    await expect
      .poll(() => columnNames(page))
      .toEqual(['Generalist', 'Worker', 'Reviewer', 'Game tester'])

    // A change to the pack in its repo reaches both within a few seconds.
    writeFileSync(
      join(roles, 'gametester.md'),
      packRole('gametester', 'Playtester', 'review', TESTER)
    )
    await expect
      .poll(() => columnNames(page), { timeout: 15_000 })
      .toEqual(['Generalist', 'Worker', 'Reviewer', 'Playtester'])
    await selectProject(page, 'work')
    await expect
      .poll(() => columnNames(page), { timeout: 15_000 })
      .toEqual(['Generalist', 'Worker', 'Reviewer', 'Playtester'])
    await app.close()

    // What a project added holds across a restart.
    const second = await launchApp({ scenario, userDataDir: data.path })
    await selectProject(second.page, 'work')
    await expect
      .poll(() => columnNames(second.page))
      .toEqual(['Generalist', 'Worker', 'Reviewer', 'Playtester'])

    // Its project removed: it leaves the bar, and its row stays with the reason and Remove.
    await second.page.getByRole('button', { name: 'Remove godot' }).click()
    await second.page
      .getByRole('dialog', { name: 'Remove project' })
      .getByRole('button', { name: 'Remove' })
      .click()
    await selectProject(second.page, 'work')
    await expect.poll(() => columnNames(second.page)).toEqual(['Generalist', 'Worker', 'Reviewer'])
    const gone = await openSettings(second.page)
    const goneRow = gone
      .getByRole('group', { name: 'Roles' })
      .getByRole('group', { name: 'gametester', exact: true })
    await expect(goneRow).toContainText('The project godot is no longer in the app.')
    await expect(goneRow.getByRole('switch')).toHaveCount(0)
    await expect(goneRow.getByRole('button', { name: 'Remove gametester' })).toBeVisible()
    await expect(gone.getByRole('list', { name: 'Roles from other projects:' })).toHaveCount(0)
    await gone.getByRole('button', { name: 'Close' }).click()

    // It comes back with its project.
    await addProject(second.app, second.page, godot)
    await selectProject(second.page, 'work')
    await expect
      .poll(() => columnNames(second.page))
      .toEqual(['Generalist', 'Worker', 'Reviewer', 'Playtester'])

    // Removed and saved, it is in the project no longer.
    const settings = await openSettings(second.page)
    await settings
      .getByRole('group', { name: 'Roles' })
      .getByRole('button', { name: 'Remove Playtester' })
      .click()
    await saveSettings(settings)
    await expect.poll(() => columnNames(second.page)).toEqual(['Generalist', 'Worker', 'Reviewer'])
    await second.app.close()
  } finally {
    cleanup()
    base.cleanup()
    data.cleanup()
  }
})

test("a led team's taskmaster has the role packs its project added in its brief, picks one for its step, and a pack whose file is gone is refused (#222)", async () => {
  test.setTimeout(120_000)
  const { work, scenario, cleanup } = setup()
  const base = tempFolder('hecaton-role-packs-pick-')
  const godot = join(base.path, 'godot')
  const { roles } = packsRepo(godot)
  const REFUSED = ['pick', '--step', 'build', '--name', 'gamedev']
  const PICK = ['pick', '--step', 'review', '--name', 'gametester']
  try {
    script(scenario, [{ role: 'taskmaster', on: 'start', reports: [], requests: [REFUSED, PICK] }])
    const { app, page, userDataDir } = await launchApp({ scenario })
    await addProject(app, page, godot)
    await addProject(app, page, work)
    const dialog = await openSettings(page)
    const part = dialog.getByRole('group', { name: 'Roles' })
    await part.getByRole('button', { name: 'Add Game tester' }).click()
    await part.getByRole('button', { name: 'Add Game dev' }).click()
    await expect(part.getByRole('switch', { name: 'Game dev', exact: true })).toBeChecked()
    await saveSettings(dialog)
    await switchRolesOn(page, 'Taskmaster')
    await expect
      .poll(() => columnNames(page))
      .toEqual(['Generalist', 'Taskmaster', 'Worker', 'Game dev', 'Reviewer', 'Game tester'])

    // The game dev's file is gone: it cannot run, and leaves the bar.
    rmSync(join(roles, 'gamedev.md'))
    await expect
      .poll(() => columnNames(page), { timeout: 15_000 })
      .toEqual(['Generalist', 'Taskmaster', 'Worker', 'Reviewer', 'Game tester'])

    await item(page, 'Ready', 'Mirror figure').getByRole('button', { name: 'Start' }).click()
    await expect
      .poll(() => requests(scenario).map(({ args, stdout }) => ({ args, stdout })), SLOW)
      .toEqual([
        { args: REFUSED, stdout: 'Refused: This project has no role named gamedev.\n' },
        { args: PICK, stdout: 'Done: picked Game tester for the review step.\n' }
      ])
    const { projectId } = firstTeam(userDataDir)
    const brief = scenario.briefs()[`hecaton-${projectId}-3-taskmaster`] ?? ''
    expect(brief).toContain(`At the review step: \`reviewer\` (Reviewer, built in): `)
    expect(brief).toContain(`; \`gametester\` (Game tester): ${TESTER}.`)
    expect(brief).not.toContain('`gamedev`')
    await app.close()
  } finally {
    cleanup()
    base.cleanup()
  }
})
