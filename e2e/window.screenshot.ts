// The picture of the window in README.md (#554): a project with its issues, a
// team working on one of them and its worker's terminal. Everything in it is
// demo data from the fakes the end-to-end tests use, never a real project.
// `npm run screenshot` builds the app, runs this as the end-to-end tests run,
// through `launchApp` with a window that is never shown, and writes
// docs/images/window.png. It is not a test: `npm run e2e` never runs it, and
// nothing compares the picture.

import { expect, test } from '@playwright/test'
import { mkdirSync, renameSync } from 'node:fs'
import { join } from 'node:path'
import { createFakeScenario } from '../test/helpers/fakes'
import { createRepo, createRepoWithOrigin, git, tempFolder } from '../test/helpers/git'
import { ghIssue, ghLabels, script } from './fix-setup'
import { launchApp, PROJECT_ROOT, recordNotifications } from './launch'
import { addProject, item, teamBlock, teamStrip, terminalText } from './pair-setup'

const PICTURE = join(PROJECT_ROOT, 'docs', 'images', 'window.png')
const SLOW = { timeout: 30_000 }

/** The demo project's repo on GitHub, which the fake `gh` stands in for. */
const REPO = 'example/bookshelf'

function issue(number: number, title: string, labels: string[], body = '') {
  return ghIssue(number, title, {
    body,
    labels: ghLabels(labels),
    url: `https://github.com/${REPO}/issues/${number}`,
    updatedAt: `2026-12-${number - 30}T10:00:00Z`
  })
}

const ISSUES = [
  issue(42, 'Import books from a CSV file', ['enhancement']),
  issue(45, 'Search the shelf by author and title', ['enhancement']),
  issue(47, 'Covers are cut off on small screens', ['bug']),
  issue(48, 'Reading goals for the year', ['enhancement'], 'Blocked by #45'),
  issue(51, 'Export the reading list', ['enhancement']),
  issue(53, 'Sort the shelf by date added', [])
]

/**
 * What the worker's terminal shows: an agent at work on #42. It starts on the
 * alternate screen, as `claude attach` draws, over the fake's own first line,
 * with the cursor hidden. It fits the 80 by 24 the terminal starts at, since
 * the alternate screen drops the lines that scroll off its top.
 */
const TRANSCRIPT =
  '\x1b[?1049h\x1b[H\x1b[?25l' +
  [
    '\x1b[2m>\x1b[0m Start on issue #42. Your brief has the steps.',
    '',
    '\x1b[32m⏺\x1b[0m \x1b[1mBash\x1b[0m(gh issue view 42 --comments)',
    '  \x1b[2m⎿  Import books from a CSV file\x1b[0m',
    '',
    '⏺ I will read the CSV next to the JSON import, map its columns to a',
    '  book, and skip the rows with no title.',
    '',
    '\x1b[32m⏺\x1b[0m \x1b[1mRead\x1b[0m(src/import/json.ts)',
    '  \x1b[2m⎿  Read 64 lines\x1b[0m',
    '',
    '\x1b[32m⏺\x1b[0m \x1b[1mWrite\x1b[0m(src/import/csv.ts)',
    '  \x1b[2m⎿  Wrote 88 lines to src/import/csv.ts\x1b[0m',
    '',
    '\x1b[32m⏺\x1b[0m \x1b[1mBash\x1b[0m(npm test -- csv)',
    '  \x1b[2m⎿  ✓ src/import/csv.test.ts (7 tests) 41ms\x1b[0m',
    '  \x1b[2m   Tests  7 passed (7)\x1b[0m',
    '',
    '\x1b[32m⏺\x1b[0m \x1b[1mUpdate\x1b[0m(src/ui/ImportMenu.tsx)',
    '  \x1b[2m⎿  Updated src/ui/ImportMenu.tsx with 9 additions and 2 removals\x1b[0m',
    '',
    '\x1b[38;5;173m✶ Adding the import to the menu…\x1b[0m \x1b[2m(2m 14s)\x1b[0m'
  ].join('\n')

test('the window, for the README', async () => {
  const base = tempFolder('hecaton-demo-')
  const scenario = createFakeScenario()
  try {
    // The projects sit deep enough in the temporary folder that the end of
    // the path, which the project box shows, has no random name in it.
    const projects = join(base.path, 'Users', 'demo', 'projects')
    mkdirSync(projects, { recursive: true })
    // The repo names GitHub as its origin but fetches from a local bare
    // repository, so the app runs real git with no network.
    const github = `https://github.com/${REPO}.git`
    const repo = createRepoWithOrigin(base.path)
    const bookshelf = join(projects, 'bookshelf')
    renameSync(repo.work, bookshelf)
    git(bookshelf, 'remote', 'set-url', 'origin', github)
    git(bookshelf, 'config', `url.${repo.origin}.insteadOf`, github)
    // A second project, with nothing running in it.
    const garden = createRepo(join(projects, 'garden'), {
      origin: 'https://github.com/example/garden.git',
      originHead: 'main',
      commit: true
    })

    scenario.setRules('gh', [
      { argsPrefix: ['issue', 'list', '-R', REPO], stdout: JSON.stringify(ISSUES) },
      { argsPrefix: ['issue', 'list', '-R', 'example/garden'], stdout: '[]' },
      { argsPrefix: ['pr', 'list'], stdout: '[]' }
    ])
    // The session and weekly limits, as Claude Code pipes them to the status line.
    const inHours = (hours: number) => Math.floor(Date.now() / 1000 + hours * 3600)
    scenario.statusLine({
      model: { id: 'claude-opus-5-5' },
      rate_limits: {
        five_hour: { used_percentage: 38, resets_at: inHours(3) },
        seven_day: { used_percentage: 21, resets_at: inHours(4 * 24) }
      }
    })
    scenario.attachPrints(TRANSCRIPT)
    // The taskmaster goes straight to the build, and the worker starts on it.
    script(scenario, [
      {
        role: 'taskmaster',
        on: 'start',
        reports: [],
        requests: [['skip-step', '--step', 'before']],
        chatName: 'Leads the CSV import'
      },
      { role: 'worker', on: 'start', reports: [['implementing']], chatName: 'CSV import' }
    ])

    const { app, page } = await launchApp({ scenario })
    // No system notification reaches your screen.
    await recordNotifications(app)
    // The appearance stays at System, the default, and the window is drawn
    // dark, whatever the Mac making the picture is set to.
    await page.emulateMedia({ colorScheme: 'dark' })
    // Every built-in role on, as in a new project.
    await addProject(app, page, garden, { fullSuite: true })
    await addProject(app, page, bookshelf, { fullSuite: true })
    await expect(
      page.getByRole('tablist', { name: 'Projects' }).getByRole('tab', { name: 'bookshelf' })
    ).toHaveAttribute('aria-selected', 'true', SLOW)

    await item(page, 'Ready', 'Import books from a CSV file')
      .getByRole('button', { name: 'Start' })
      .click()
    const worker = teamBlock(page, 42)
      .getByRole('listitem')
      .filter({ hasText: 'Worker' })
      .getByRole('button')
    await expect(worker).toHaveAccessibleName(/^CSV import/, SLOW)
    // Once its step has ended its turn, the turn goes on, as a worker's does
    // while it builds.
    const session = () =>
      scenario.sessions().find((candidate) => candidate.name.endsWith('-worker'))
    await expect.poll(() => session()?.status, SLOW).toBe('idle')
    scenario.updateSession(session()?.id ?? '', { status: 'busy', state: 'working' })
    await expect(worker).toHaveAccessibleName('CSV import working', SLOW)

    await worker.click()
    await expect(terminalText(page)).toContainText('Adding the import to the menu', SLOW)
    await expect(teamStrip(page)).toContainText('Build step started', SLOW)
    await expect(page.getByRole('meter', { name: /^This week/ })).toBeVisible(SLOW)
    await page.screenshot({
      path: PICTURE,
      animations: 'disabled',
      // The installed app has no development terminal opener.
      style: '.dev-opener { display: none }'
    })
    await app.close()
  } finally {
    scenario.cleanup()
    base.cleanup()
  }
})
