// Project roles (#533): a role file in a repo of the project, at
// .hecaton/roles/<name>.md, is a variant of the built-in role at its step. It
// is listed in its own project's settings, on, with where it comes from, and
// in its agent bar, where it starts on the brief the app builds for its step;
// no other project sees it. An issue's team takes the built-in roles, unless
// its taskmaster picks a project role for a step (#222): then that role runs
// the step, on the brief of the built-in role there, from Start to the merge.
// Its icon (#534) is the drawing next to its file, of which the app keeps only
// simple shapes. A project role's own skills, in its repo's .claude/skills/,
// reach its session also where the base folder holds several repos (#538).
// The fake `claude` and `gh` only.

import { expect, test } from '@playwright/test'
import {
  mkdirSync,
  readdirSync,
  readFileSync,
  readlinkSync,
  realpathSync,
  writeFileSync
} from 'node:fs'
import { basename, join, resolve } from 'node:path'
import { EMBLEMS } from '../src/shared/emblems'
import { createFakeScenario, flagValue } from '../test/helpers/fakes'
import { createRepo, tempFolder } from '../test/helpers/git'
import { firstTeam, github, merges, requests, script, SHA1 } from './fix-setup'
import { launchApp } from './launch'
import {
  addProject,
  agentBar,
  agentsPane,
  barColumn,
  columnNames,
  item,
  openSettings,
  setup,
  switchRolesOn,
  teamBlock,
  teamStrip
} from './pair-setup'

const SLOW = { timeout: 20_000 }

/** The app's skills folder in a run from the source folder (docs/wiki/stack-and-tooling.md). */
const SKILLS = resolve(__dirname, '..', 'resources', 'skills')

/** Every folder a `claude --bg` call loads as a plugin, in its order. */
function pluginDirs(args: readonly string[] | undefined): string[] {
  return (args ?? []).flatMap((arg, at) => (arg === '--plugin-dir' ? [args?.[at + 1] ?? ''] : []))
}

/** A project role at `step`, with a skill of its own. */
function projectRole(title: string, step: string): string {
  return `---
name: game-dev
title: ${title}
description: Builds gameplay in Godot
step: ${step}
skills: [game-dev]
---
`
}

test("lists a repo's project role in its project only, on, starts it from the bar on its step's brief, and keeps the team built-in", async () => {
  // Two projects, a change to the file and a team.
  test.setTimeout(120_000)
  const { work, scenario, cleanup } = setup()
  const other = tempFolder('hecaton-project-roles-other-')
  const roles = join(work, '.hecaton', 'roles')
  mkdirSync(roles, { recursive: true })
  writeFileSync(join(roles, 'game-dev.md'), projectRole('Game dev', 'build'))
  // Not a role: a project role has no brief of its own.
  writeFileSync(
    join(roles, 'tester.md'),
    `${projectRole('Tester', 'review').replace('game-dev', 'tester')}Play it.\n`
  )
  const repo = basename(work)
  try {
    const { app, page, userDataDir } = await launchApp({ scenario })
    await addProject(app, page, work)
    // Saved with its role switches: the session names start with it.
    const id = firstTeam(userDataDir).projectId

    // On once it is in the repo: in the bar after the built-in roles, as in the Roles part (#610).
    await expect
      .poll(() => columnNames(page))
      .toEqual(['Generalist', 'Worker', 'Reviewer', 'Game dev'])
    const icon = agentBar(page).getByRole('button', { name: 'Game dev', exact: true })
    // The shared emblem, with the first letter of its title.
    await expect(icon.locator('svg path')).toHaveCount(EMBLEMS.yours.large.charge.length)
    await expect(icon.locator('svg text')).toHaveText('G')

    // Its row says where it comes from, with a switch that is on; the file
    // that is not a role is listed with the reason.
    const dialog = await openSettings(page)
    const part = dialog.getByRole('group', { name: 'Roles', exact: true })
    const row = part.getByRole('group', { name: 'Game dev', exact: true })
    await expect(row).toContainText(`From ${repo}: .hecaton/roles/game-dev.md`)
    await expect(row).toContainText('Builds gameplay in Godot')
    await expect(row.getByRole('switch', { name: 'Game dev' })).toBeChecked()
    await expect(row.getByRole('switch', { name: 'Game dev' })).toBeEnabled()
    await expect(row).toContainText('hecaton:implementing, game-dev')
    await expect(
      part.getByRole('list', { name: "These files in the project's repos are not roles:" })
    ).toHaveText(
      `.hecaton/roles/tester.md in ${repo}: A project role has no brief of its own. It runs on the Reviewer's. Put what it knows in a skill.`
    )
    await expect(
      part.getByRole('list', { name: 'These files in your roles folder are not roles:' })
    ).toHaveCount(0)
    await dialog.getByRole('button', { name: 'Close' }).click()

    // One click, on what is chosen under its icon: the brief the app builds for
    // a role at build, with the worker's skill and its own.
    await barColumn(page, 'Game dev').getByLabel('Model').fill('opus')
    await barColumn(page, 'Game dev').getByLabel('Effort').selectOption('high')
    await icon.click()
    const agent = agentsPane(page).getByRole('button', { name: /^Game dev/ })
    await expect(agent).toHaveAttribute('data-selected', 'true')
    await expect(agent.locator('.agent-emblem')).toHaveAttribute('data-emblem', 'yours')
    const start = scenario.starts()[0]
    expect(flagValue(start, '--name')).toBe(`hecaton-${id}-game-dev-1`)
    expect(flagValue(start, '--model')).toBe('opus')
    expect(flagValue(start, '--effort')).toBe('high')
    // Its repo is the base folder, where Claude Code finds the repo's skills
    // itself: the app's skills alone, as before (#538).
    expect(pluginDirs(start)).toEqual([SKILLS])
    const brief = scenario.briefs()[`hecaton-${id}-game-dev-1`] ?? ''
    expect(brief).toContain('# You are the Game dev')
    expect(brief).toContain('You were started from the agent bar, with no issue.')
    expect(brief).toContain('You may change files in the project')
    expect(brief).toContain('`hecaton:implementing`, `game-dev`')

    // A change to the file reaches the bar within a few seconds.
    writeFileSync(join(roles, 'game-dev.md'), projectRole('Gameplay dev', 'build'))
    await expect
      .poll(() => columnNames(page), { timeout: 15_000 })
      .toEqual(['Generalist', 'Worker', 'Reviewer', 'Gameplay dev'])

    // An issue's team takes the built-in role at each step, also with it on.
    await item(page, 'Ready', 'Mirror figure').getByRole('button', { name: 'Start' }).click()
    const team = teamBlock(page, 3)
    await expect(team.getByRole('button', { name: /^Worker/ })).toBeVisible(SLOW)
    const { record } = firstTeam(userDataDir)
    expect(record().assignment.roles.map((entry: { role: string }) => entry.role)).toEqual([
      'worker',
      'reviewer'
    ])
    expect(record().agents.map((member: { role: string }) => member.role)).toEqual([
      'worker',
      'reviewer'
    ])

    // Another project does not see it.
    await addProject(app, page, other.path)
    await expect.poll(() => columnNames(page)).toEqual(['Generalist', 'Worker', 'Reviewer'])
    const otherSettings = await openSettings(page)
    await expect(otherSettings.getByRole('switch', { name: 'Gameplay dev' })).toHaveCount(0)
    await expect(
      otherSettings.getByRole('list', { name: "These files in the project's repos are not roles:" })
    ).toHaveCount(0)
    await otherSettings.getByRole('button', { name: 'Close' }).click()
    await app.close()
  } finally {
    cleanup()
    other.cleanup()
  }
})

test("starts a project role from a base folder of two repos with the skills in its own repo's .claude/skills/, and no other role with them (#538)", async () => {
  const base = tempFolder('hecaton-project-roles-repos-')
  const scenario = createFakeScenario({
    gh: ['game-api', 'game-web'].flatMap((name) => [
      { argsPrefix: ['issue', 'list', '-R', `fredsoe-io/${name}`], stdout: '[]' },
      { argsPrefix: ['pr', 'list', '-R', `fredsoe-io/${name}`], stdout: '[]' }
    ])
  })
  try {
    createRepo(join(base.path, 'api'), {
      origin: 'https://github.com/fredsoe-io/game-api.git',
      originHead: 'main'
    })
    const web = createRepo(join(base.path, 'web'), {
      origin: 'https://github.com/fredsoe-io/game-web.git',
      originHead: 'main'
    })
    // The role in web, and its own skill next to it, where a session started in web finds it.
    mkdirSync(join(web, '.hecaton', 'roles'), { recursive: true })
    writeFileSync(join(web, '.hecaton', 'roles', 'game-dev.md'), projectRole('Game dev', 'build'))
    mkdirSync(join(web, '.claude', 'skills', 'game-dev'), { recursive: true })
    writeFileSync(
      join(web, '.claude', 'skills', 'game-dev', 'SKILL.md'),
      '---\nname: game-dev\ndescription: Builds gameplay in Godot.\n---\n\nBuild it in Godot.\n'
    )
    const { app, page, userDataDir } = await launchApp({ scenario })
    await addProject(app, page, base.path)
    const id = firstTeam(userDataDir).projectId
    await expect
      .poll(() => columnNames(page))
      .toEqual(['Generalist', 'Worker', 'Reviewer', 'Game dev'])

    // Its session starts in the base folder, with the app's skills and, as a
    // second plugin next to its brief, a link to web's skills folder: never
    // api's, and nothing else of web's .claude.
    await agentBar(page).getByRole('button', { name: 'Game dev', exact: true }).click()
    await expect(agentsPane(page).getByRole('button', { name: /^Game dev/ })).toBeVisible()
    const start = scenario.starts()[0]
    expect(flagValue(start, '--name')).toBe(`hecaton-${id}-game-dev-1`)
    const plugin = (flagValue(start, '--append-system-prompt-file') ?? '').replace(
      /\.md$/,
      '.skills'
    )
    expect(pluginDirs(start)).toEqual([SKILLS, plugin])
    expect(readdirSync(plugin).sort()).toEqual(['.claude-plugin', 'skills'])
    expect(JSON.parse(readFileSync(join(plugin, '.claude-plugin', 'plugin.json'), 'utf8'))).toEqual(
      { name: 'hecaton-repo', skills: './skills' }
    )
    expect(readlinkSync(join(plugin, 'skills'))).toBe(join(realpathSync(web), '.claude', 'skills'))
    expect(readFileSync(join(plugin, 'skills', 'game-dev', 'SKILL.md'), 'utf8')).toContain(
      'Build it in Godot.'
    )
    expect(scenario.briefs()[`hecaton-${id}-game-dev-1`] ?? '').toContain(
      '`hecaton:implementing`, `game-dev`'
    )

    // The built-in worker has no repo of its own: the app's skills alone.
    await agentBar(page).getByRole('button', { name: 'Worker', exact: true }).click()
    await expect.poll(() => scenario.starts().length).toBe(2)
    expect(flagValue(scenario.starts()[1], '--name')).toBe(`hecaton-${id}-worker-1`)
    expect(pluginDirs(scenario.starts()[1])).toEqual([SKILLS])
    await app.close()
  } finally {
    base.cleanup()
    scenario.cleanup()
  }
})

test("a led team's taskmaster picks a project role at build, which builds the issue on the worker's brief, from Start to a cleaned-up merge (#222)", async () => {
  test.setTimeout(120_000)
  const { work, scenario, cleanup } = setup()
  // A name with no dash: the fake `claude` reads a session's role from the last part of its name.
  const roles = join(work, '.hecaton', 'roles')
  mkdirSync(roles, { recursive: true })
  writeFileSync(
    join(roles, 'gamedev.md'),
    projectRole('Game dev', 'build').replaceAll('game-dev', 'gamedev')
  )
  const PICK = ['pick', '--step', 'build', '--name', 'gamedev']
  try {
    scenario.setRules('gh', [
      ...github({ head: SHA1, checks: 'pass', main: 'success' }),
      { argsPrefix: ['pr', 'merge', '12'], stdout: '' }
    ])
    script(scenario, [
      {
        role: 'taskmaster',
        on: 'start',
        reports: [],
        requests: [PICK, ['skip-step', '--step', 'before']]
      },
      {
        role: 'gamedev',
        on: 'start',
        reports: [['implementing'], ['pr-opened', '--pr', '12', '--sha', SHA1], ['waiting']]
      },
      {
        role: 'reviewer',
        on: 'start',
        reports: [['reviewing'], ['verdict', '--verdict', 'approve', '--sha', SHA1], ['waiting']]
      },
      { role: 'gamedev', on: 'posted a verdict', reports: [] }
    ])
    const { app, page, userDataDir } = await launchApp({ scenario })
    await addProject(app, page, work)
    await switchRolesOn(page, 'Taskmaster')
    await item(page, 'Ready', 'Mirror figure').getByRole('button', { name: 'Start' }).click()

    // The taskmaster picks the game dev for the build step, then skips planning.
    await expect
      .poll(
        () => requests(scenario).map(({ args, status, stdout }) => ({ args, status, stdout })),
        SLOW
      )
      .toEqual([
        { args: PICK, status: 0, stdout: 'Done: picked Game dev for the build step.\n' },
        {
          args: ['skip-step', '--step', 'before'],
          status: 0,
          stdout: 'Done: skipped the before step.\n'
        }
      ])

    // The game dev builds in the worker's place: by its title, with its own emblem.
    const team = teamBlock(page, 3)
    const gameDev = team.getByRole('button', { name: /^Game dev/ })
    await expect(gameDev).toBeVisible(SLOW)
    await expect(gameDev.locator('.agent-emblem')).toHaveAttribute('data-emblem', 'yours')
    await expect(team.getByRole('button', { name: /^Worker/ })).toHaveCount(0)
    const { projectId, record } = firstTeam(userDataDir)
    expect(record().agents.map((member: { id: string }) => member.id)).toEqual([
      'taskmaster-1',
      'gamedev-1',
      'reviewer-1'
    ])
    const brief = scenario.briefs()[`hecaton-${projectId}-3-gamedev`] ?? ''
    expect(brief).toContain('# You are the worker')
    expect(brief).toContain('--agent gamedev-1 --role gamedev')
    expect(brief).toContain('`hecaton:implementing`, `gamedev`')

    // Its pull request is reviewed and approved, and it merges.
    await expect(team.getByRole('button', { name: /^Reviewer/ })).toBeVisible(SLOW)
    await team.getByRole('button', { name: /^Taskmaster/ }).click()
    const strip = teamStrip(page)
    const timeline = strip.getByRole('list', { name: 'Timeline' })
    await expect(timeline).toContainText(
      'Taskmaster asked to pick gamedev for the build step',
      SLOW
    )
    await expect(timeline).toContainText('Done: picked Game dev for the build step.')
    const merge = strip.getByRole('button', { name: 'Merge' })
    await expect(merge).toBeEnabled(SLOW)
    await merge.click()
    await expect(page.locator('details.agents-done summary')).toHaveText('Done (1)', SLOW)
    expect(merges(scenario)).toHaveLength(1)
    // Clean-up stopped every agent of the team, the game dev with the others.
    await expect
      .poll(() => scenario.sessions().filter((session) => session.status !== undefined), SLOW)
      .toEqual([])
    // No worker was ever started.
    expect(scenario.starts().map((args) => flagValue(args, '--name'))).toEqual([
      `hecaton-${projectId}-3-taskmaster`,
      `hecaton-${projectId}-3-gamedev`,
      `hecaton-${projectId}-3-reviewer`
    ])
    await app.close()
  } finally {
    cleanup()
  }
})

test("shows a project role's own icon, kept to simple shapes in the emblem's colours, in the bar and on its tile, and the letter with the reason when its drawing is wrongly sized", async () => {
  const { work, scenario, cleanup } = setup()
  const roles = join(work, '.hecaton', 'roles')
  mkdirSync(roles, { recursive: true })
  writeFileSync(join(roles, 'game-dev.md'), projectRole('Game dev', 'build'))
  // A gold disc in a cream ring, with what the app drops around it.
  writeFileSync(
    join(roles, 'game-dev.svg'),
    `<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" viewBox="0 0 48 48">
  <style>circle { fill: red }</style>
  <script>document.title = 'ran'</script>
  <image href="https://example.com/x.png" width="48" height="48"/>
  <a href="https://example.com"><rect width="48" height="48" fill="#fff"/></a>
  <g stroke="#ffffff" stroke-width="3">
    <circle cx="24" cy="24" r="18" fill="none" onclick="document.title = 'ran'"/>
    <circle cx="24" cy="24" r="8" fill="#ffd700" stroke="none" style="fill: red"/>
  </g>
</svg>
`
  )
  writeFileSync(
    join(roles, 'tester.md'),
    projectRole('Tester', 'review').replace('name: game-dev', 'name: tester')
  )
  writeFileSync(
    join(roles, 'tester.svg'),
    '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="8" fill="#fff"/></svg>'
  )
  try {
    const { app, page } = await launchApp({ scenario })
    const loads: string[] = []
    page.on('request', (request) => loads.push(request.url()))
    await addProject(app, page, work)
    await expect
      .poll(() => columnNames(page))
      .toEqual(['Generalist', 'Worker', 'Reviewer', 'Game dev', 'Tester'])

    // Its own drawing, large in the bar: the two circles, in the emblem's
    // cream and gold, and nothing else.
    const art = agentBar(page).getByRole('button', { name: 'Game dev', exact: true }).locator('svg')
    await expect(art.locator('path')).toHaveCount(2)
    await expect(art.locator('*')).toHaveCount(2)
    await expect(art.locator('path').nth(0)).toHaveAttribute(
      'style',
      /stroke: var\(--emblem-cream\)/
    )
    await expect(art.locator('path').nth(0)).toHaveAttribute('style', /fill: none/)
    await expect(art.locator('path').nth(1)).toHaveAttribute('style', /fill: var\(--emblem-gold\)/)
    // The tester's drawing is not 48 by 48: the shared emblem with its letter.
    const tester = agentBar(page).getByRole('button', { name: 'Tester', exact: true })
    await expect(tester.locator('svg path')).toHaveCount(EMBLEMS.yours.large.charge.length)
    await expect(tester.locator('svg text')).toHaveText('T')

    // The row says why the tester shows its letter; the game dev's says nothing of it.
    const dialog = await openSettings(page)
    const part = dialog.getByRole('group', { name: 'Roles', exact: true })
    await expect(part.getByRole('group', { name: 'Tester', exact: true })).toContainText(
      'tester.svg is not 48 by 48, so the role shows its letter.'
    )
    await expect(part.getByRole('group', { name: 'Game dev', exact: true })).not.toContainText(
      'shows its letter'
    )
    await expect(
      part.getByRole('list', { name: "These files in the project's repos are not roles:" })
    ).toHaveCount(0)
    await dialog.getByRole('button', { name: 'Close' }).click()

    // Small, on its tile in front of its agent: the same drawing.
    await agentBar(page).getByRole('button', { name: 'Game dev', exact: true }).click()
    const agent = agentsPane(page).getByRole('button', { name: /^Game dev/ })
    await expect(agent.locator('.agent-emblem svg path')).toHaveCount(2)
    await expect(agent.locator('.agent-emblem svg text')).toHaveCount(0)

    // Nothing in the drawing ran or was loaded.
    expect(await page.title()).not.toBe('ran')
    expect(loads.filter((url) => url.includes('example.com'))).toEqual([])
    await app.close()
  } finally {
    cleanup()
  }
})
