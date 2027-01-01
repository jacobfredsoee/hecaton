// Role packs (#600): a role file anywhere on this Mac, in a project role's
// format, with its icon next to it and its skills in the nearest
// .claude/skills/ above it, that a project loads with Load role… in Settings >
// Roles. Only that project has it: a row of the project, on, with where it
// comes from and Remove, saved in its settings; it is in the agent bar, its
// sessions get its folder's skills, and a change to its file reaches every
// project that loaded it. A file that is gone or is no valid role keeps its
// row with the reason. The taskmaster's brief lists a loaded role and picks it
// as it picks a project role (#222). The fake `claude` and `gh` only.

import { expect, test, type ElectronApplication, type Locator, type Page } from '@playwright/test'
import { mkdirSync, readFileSync, readlinkSync, rmSync, writeFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { createRepo, tempFolder } from '../test/helpers/git'
import { flagValue } from '../test/helpers/fakes'
import { firstTeam, requests, script } from './fix-setup'
import { launchApp } from './launch'
import {
  addProject,
  agentBar,
  agentsPane,
  answerFilePicker,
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

/** Under Load role… and Open roles folder. */
const NOTE =
  'Load role… adds a role file to this project only. Your roles folder holds roles for every project, which start from the agent bar only.'

/** Every folder a `claude --bg` call loads as a plugin, in its order. */
function pluginDirs(args: readonly string[] | undefined): string[] {
  return (args ?? []).flatMap((arg, at) => (arg === '--plugin-dir' ? [args?.[at + 1] ?? ''] : []))
}

/**
 * A role file in a project role's format. Names with no dash: the fake
 * `claude` reads a team agent's role from the last part of its session's name.
 */
function roleFile(name: string, title: string, step: string, description: string): string {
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
 * The repo jacobfredsoee/gamedev-notes keeps roles for other projects in:
 * in `roles/`, outside .hecaton/roles/, a game tester at review with its icon,
 * a game dev and a level designer at build, and a file that is no role. The
 * skill `game-feel` they share is kept once in the repo's .claude/skills/.
 */
function notesRepo(folder: string): { roles: string } {
  createRepo(folder, {
    origin: 'https://github.com/fredsoe-io/gamedev-notes.git',
    originHead: 'main'
  })
  const roles = join(folder, 'roles')
  mkdirSync(roles, { recursive: true })
  writeFileSync(
    join(roles, 'gametester.md'),
    roleFile('gametester', 'Game tester', 'review', TESTER)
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
    roleFile('gamedev', 'Game dev', 'build', 'Builds gameplay in Godot')
  )
  writeFileSync(
    join(roles, 'leveldesigner.md'),
    roleFile('leveldesigner', 'Level designer', 'build', 'Lays out levels')
  )
  writeFileSync(join(roles, 'notes.md'), '# Notes on roles\n')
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

/** Picks these files in the system file picker with Load role… in the Roles part. */
async function loadRoles(app: ElectronApplication, part: Locator, paths: string[]): Promise<void> {
  await answerFilePicker(app, paths)
  await part.getByRole('button', { name: 'Load role…' }).click()
}

/** The start of the session of this name, as the fake `claude` saw it. */
function startNamed(starts: readonly (readonly string[])[], name: string): readonly string[] {
  return starts.find((start) => flagValue(start, '--name') === name) ?? []
}

/** The skills folder a session's repo skills plugin links to, next to its brief. */
function linkedSkills(start: readonly string[]): string {
  const plugin = (flagValue(start, '--append-system-prompt-file') ?? '').replace(/\.md$/, '.skills')
  expect(pluginDirs(start)).toEqual([SKILLS, plugin])
  return readlinkSync(join(plugin, 'skills'))
}

test('loads role files from anywhere with Load role…, several at once, each a row of that project alone, with its icon and the skills above it, keeps them across a restart, and keeps a row with the reason for a file that is gone or no role', async () => {
  test.setTimeout(180_000)
  const { work, scenario, cleanup } = setup()
  const base = tempFolder('hecaton-role-packs-')
  const data = tempFolder('hecaton-e2e-')
  const notes = join(base.path, 'gamedev-notes')
  const { roles } = notesRepo(notes)
  const tester = join(roles, 'gametester.md')
  // A role file outside any git repo, with a skill in a folder above it.
  const loose = join(base.path, 'loose')
  mkdirSync(join(loose, 'roles'), { recursive: true })
  mkdirSync(join(loose, '.claude', 'skills', 'pixel-art'), { recursive: true })
  writeFileSync(
    join(loose, '.claude', 'skills', 'pixel-art', 'SKILL.md'),
    '---\nname: pixel-art\ndescription: Pixel art.\n---\n\nFew colours.\n'
  )
  const artist = join(loose, 'roles', 'artist.md')
  writeFileSync(artist, roleFile('artist', 'Artist', 'build', 'Draws the sprites'))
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
    // The repo that keeps the roles outside .hecaton/roles/ does not have them.
    await addProject(app, page, notes)
    await expect.poll(() => columnNames(page)).toEqual(['Generalist', 'Worker', 'Reviewer'])

    await addProject(app, page, work)
    const dialog = await openSettings(page)
    const part = dialog.getByRole('group', { name: 'Roles', exact: true })
    // No custom role yet: their section says so, and still has the two
    // buttons side by side, with the note under them (#610). No list of
    // other projects' roles.
    const custom = part.getByRole('group', { name: 'Custom roles', exact: true })
    await expect(custom.getByText('This project has no custom roles.')).toBeVisible()
    await expect(custom.getByRole('switch')).toHaveCount(0)
    await expect(part.getByRole('list', { name: 'Roles from other projects:' })).toHaveCount(0)
    await expect(part.getByRole('button', { name: /^Add / })).toHaveCount(0)
    const actions = custom.locator('.settings-roles-actions')
    await expect(actions.getByRole('button')).toHaveText(['Load role…', 'Open roles folder'])
    await expect(custom.locator('.settings-roles-actions + p')).toHaveText(NOTE)
    await expect(custom.getByRole('button', { name: 'Load role…' })).toHaveAccessibleDescription(
      NOTE
    )

    // Two files picked at once: a row each, on, with where it comes from and
    // Remove, among the custom roles.
    await loadRoles(app, custom, [tester, join(roles, 'gamedev.md')])
    await expect(custom.getByText('This project has no custom roles.')).toHaveCount(0)
    const row = custom.getByRole('group', { name: 'Game tester', exact: true })
    await expect(row.getByRole('switch', { name: 'Game tester' })).toBeChecked()
    await expect(row).toContainText(`From ${tester}`)
    await expect(row).toContainText('hecaton:reviewing, game-feel')
    await expect(row.getByRole('button', { name: 'Remove Game tester' })).toBeVisible()
    await expect(part.getByRole('switch', { name: 'Game dev', exact: true })).toBeChecked()

    // The tester again, with a file that is no role: the tester stays one
    // row, and the other file is a row with the reason and Remove.
    await loadRoles(app, part, [tester, join(roles, 'notes.md')])
    await expect(part.getByRole('switch', { name: 'Game tester', exact: true })).toHaveCount(1)
    const broken = custom.getByRole('group', { name: 'notes', exact: true })
    await expect(broken).toContainText(`From ${join(roles, 'notes.md')}`)
    await expect(broken).toContainText('notes.md: ')
    await expect(broken.getByRole('switch')).toHaveCount(0)

    // Remove takes a row out again; nothing is saved before Save.
    await broken.getByRole('button', { name: 'Remove notes' }).click()
    await expect(broken).toHaveCount(0)
    await part.getByRole('button', { name: 'Remove Game dev' }).click()
    await expect(part.getByRole('switch', { name: 'Game dev', exact: true })).toHaveCount(0)
    await expect.poll(() => columnNames(page)).toEqual(['Generalist', 'Worker', 'Reviewer'])
    await saveSettings(dialog)

    // In the bar, after the built-in roles, with its own icon: the two circles.
    await expect
      .poll(() => columnNames(page))
      .toEqual(['Generalist', 'Worker', 'Reviewer', 'Game tester'])
    const icon = agentBar(page).getByRole('button', { name: 'Game tester', exact: true })
    await expect(icon.locator('svg path')).toHaveCount(2)
    await expect(icon.locator('svg text')).toHaveCount(0)

    // Started from the bar, on the reviewer's brief with its own skill, and
    // with the skills of the repo its file is in: a link to its .claude/skills/.
    await icon.click()
    await expect(agentsPane(page).getByRole('button', { name: /^Game tester/ })).toBeVisible()
    const start = startNamed(scenario.starts(), 'hecaton-work-gametester-1')
    const skills = linkedSkills(start)
    expect(skills).toBe(join(notes, '.claude', 'skills'))
    expect(readFileSync(join(skills, 'game-feel', 'SKILL.md'), 'utf8')).toContain('Keep it juicy.')
    const brief = scenario.briefs()['hecaton-work-gametester-1'] ?? ''
    expect(brief).toContain('# You are the Game tester')
    expect(brief).toContain('`hecaton:reviewing`, `game-feel`')

    // The project whose repo holds the file did not load it, and has it nowhere.
    await selectProject(page, 'gamedev-notes')
    await expect.poll(() => columnNames(page)).toEqual(['Generalist', 'Worker', 'Reviewer'])
    const other = await openSettings(page)
    await expect(other.getByRole('switch', { name: 'Game tester' })).toHaveCount(0)
    await other.getByRole('button', { name: 'Close' }).click()

    // A third project loads the same file, and one outside any git repo,
    // which runs with the skills of the folder above it.
    await addProject(app, page, arcade)
    const third = await openSettings(page)
    await loadRoles(app, third.getByRole('group', { name: 'Roles', exact: true }), [tester, artist])
    await expect(third.getByRole('switch', { name: 'Artist', exact: true })).toBeChecked()
    await saveSettings(third)
    await expect
      .poll(() => columnNames(page))
      .toEqual(['Generalist', 'Worker', 'Reviewer', 'Artist', 'Game tester'])
    await agentBar(page).getByRole('button', { name: 'Artist', exact: true }).click()
    await expect(agentsPane(page).getByRole('button', { name: /^Artist/ })).toBeVisible()
    expect(linkedSkills(startNamed(scenario.starts(), 'hecaton-arcade-artist-1'))).toBe(
      join(loose, '.claude', 'skills')
    )

    // A change to the file reaches both projects that loaded it within a few seconds.
    writeFileSync(tester, roleFile('gametester', 'Playtester', 'review', TESTER))
    await expect
      .poll(() => columnNames(page), { timeout: 15_000 })
      .toEqual(['Generalist', 'Worker', 'Reviewer', 'Artist', 'Playtester'])
    await selectProject(page, 'work')
    await expect
      .poll(() => columnNames(page), { timeout: 15_000 })
      .toEqual(['Generalist', 'Worker', 'Reviewer', 'Playtester'])
    await app.close()

    // What a project loaded holds across a restart.
    const second = await launchApp({ scenario, userDataDir: data.path })
    await selectProject(second.page, 'work')
    await expect
      .poll(() => columnNames(second.page))
      .toEqual(['Generalist', 'Worker', 'Reviewer', 'Playtester'])

    // Its file gone: it leaves the bar, and its row stays with the reason and Remove.
    rmSync(tester)
    await expect
      .poll(() => columnNames(second.page), { timeout: 15_000 })
      .toEqual(['Generalist', 'Worker', 'Reviewer'])
    const gone = await openSettings(second.page)
    const goneRow = gone
      .getByRole('group', { name: 'Roles', exact: true })
      .getByRole('group', { name: 'gametester', exact: true })
    await expect(goneRow).toContainText('The file is gone, or cannot be read.')
    await expect(goneRow).toContainText(`From ${tester}`)
    await expect(goneRow.getByRole('switch')).toHaveCount(0)
    await expect(goneRow.getByRole('button', { name: 'Remove gametester' })).toBeVisible()
    await gone.getByRole('button', { name: 'Close' }).click()

    // It comes back with its file.
    writeFileSync(tester, roleFile('gametester', 'Game tester', 'review', TESTER))
    await expect
      .poll(() => columnNames(second.page), { timeout: 15_000 })
      .toEqual(['Generalist', 'Worker', 'Reviewer', 'Game tester'])

    // Removed and saved, it is in the project no longer.
    const settings = await openSettings(second.page)
    await settings
      .getByRole('group', { name: 'Roles', exact: true })
      .getByRole('button', { name: 'Remove Game tester' })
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

test("a led team's taskmaster has the role files its project loaded in its brief, picks one for its step, and a pick of one whose file is gone or that it never loaded is refused (#222)", async () => {
  test.setTimeout(120_000)
  const { work, scenario, cleanup } = setup()
  const base = tempFolder('hecaton-role-packs-pick-')
  const notes = join(base.path, 'gamedev-notes')
  const { roles } = notesRepo(notes)
  const GONE = ['pick', '--step', 'build', '--name', 'gamedev']
  const NOT_LOADED = ['pick', '--step', 'build', '--name', 'leveldesigner']
  const PICK = ['pick', '--step', 'review', '--name', 'gametester']
  try {
    script(scenario, [
      { role: 'taskmaster', on: 'start', reports: [], requests: [GONE, NOT_LOADED, PICK] }
    ])
    const { app, page, userDataDir } = await launchApp({ scenario })
    await addProject(app, page, work)
    const dialog = await openSettings(page)
    const part = dialog.getByRole('group', { name: 'Roles', exact: true })
    await loadRoles(app, part, [join(roles, 'gametester.md'), join(roles, 'gamedev.md')])
    await expect(part.getByRole('switch', { name: 'Game dev', exact: true })).toBeChecked()
    await saveSettings(dialog)
    await switchRolesOn(page, 'Taskmaster')
    await expect
      .poll(() => columnNames(page))
      .toEqual(['Generalist', 'Taskmaster', 'Worker', 'Reviewer', 'Game dev', 'Game tester'])

    // The game dev's file is gone: it cannot run, and leaves the bar.
    rmSync(join(roles, 'gamedev.md'))
    await expect
      .poll(() => columnNames(page), { timeout: 15_000 })
      .toEqual(['Generalist', 'Taskmaster', 'Worker', 'Reviewer', 'Game tester'])

    await item(page, 'Ready', 'Mirror figure').getByRole('button', { name: 'Start' }).click()
    await expect
      .poll(() => requests(scenario).map(({ args, stdout }) => ({ args, stdout })), SLOW)
      .toEqual([
        { args: GONE, stdout: 'Refused: This project has no role named gamedev.\n' },
        { args: NOT_LOADED, stdout: 'Refused: This project has no role named leveldesigner.\n' },
        { args: PICK, stdout: 'Done: picked Game tester for the review step.\n' }
      ])
    const { projectId } = firstTeam(userDataDir)
    const brief = scenario.briefs()[`hecaton-${projectId}-3-taskmaster`] ?? ''
    expect(brief).toContain(`At the review step: \`reviewer\` (Reviewer, built in): `)
    expect(brief).toContain(`; \`gametester\` (Game tester): ${TESTER}.`)
    expect(brief).not.toContain('`gamedev`')
    expect(brief).not.toContain('`leveldesigner`')
    await app.close()
  } finally {
    cleanup()
    base.cleanup()
  }
})
