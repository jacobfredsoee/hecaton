// #305: Explain on a running team's heading starts an explainer, a chat that
// reads the team and explains where it stands, and opens that one again on
// the next click. The fake `claude` plays the team's worker and the
// explainer, and the fake `gh` is GitHub.

import { expect, test } from '@playwright/test'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { folderReadRule } from '../src/main/events/command'
import { firstTeam, github, script, SHA1 } from './fix-setup'
import { launchApp } from './launch'
import { addProject, agentsPane, item, setup, teamBlock, terminalText } from './pair-setup'

/** The explainer's first prompt, with the team's folder filled in. */
function explainPrompt(folder: string): string {
  return (
    'Explain where the team on issue fredsoe-io/app#3 stands, and what holds it up. ' +
    `Read the team's status and its whole timeline in ${join(folder, 'status.json')}, and the recent terminal output of each of its agents in the files in ${join(folder, 'output')}. ` +
    'Read issue fredsoe-io/app#3 on GitHub with its comments, and its pull request if it has one. ' +
    'Then tell me in a few lines where the team stands, what it waits on and why, and what I could do, with the exact words to send where that helps. ' +
    'Then wait for my questions. ' +
    'The app writes the output files again each time I press Explain, so read them again when I ask again. ' +
    'Only read and explain. ' +
    'Do not type into any session, and do not stop, restart or remove one. ' +
    'Do not change anything on GitHub, and do not change any files.'
  )
}

test("Explain on a running team starts one explainer that may read the team's folder, listed with the chats, and opens it on the next click", async () => {
  test.setTimeout(60_000)
  const { work, scenario, cleanup } = setup()
  try {
    scenario.setRules('gh', github({ head: SHA1, checks: 'pending', main: 'success' }))
    script(scenario, [{ role: 'worker', on: 'start', reports: [['implementing']] }])
    const { app, page, userDataDir } = await launchApp({ scenario })
    await addProject(app, page, work)
    await item(page, 'Ready', 'Mirror figure').getByRole('button', { name: 'Start' }).click()
    const block = teamBlock(page, 3)
    // The worker has a session, so it has output to read.
    await expect(block.getByRole('button', { name: /^Worker/ })).toBeVisible()
    const explain = block.getByRole('button', { name: 'Explain', exact: true })
    await expect(explain).toHaveAttribute(
      'title',
      'Start a session that reads this team and explains where it stands'
    )

    // A double click starts one explainer, and it is selected.
    await explain.dblclick()
    const pane = agentsPane(page)
    const explainer = pane.getByRole('button', { name: /^Explain #3/ })
    await expect(explainer).toHaveAttribute('data-selected', 'true')
    await expect(terminalText(page)).toContainText('Attached to hecaton-')
    // Listed with the chats. Until it names itself (#532), its second line
    // says what it is, on your default model.
    const top = pane.getByRole('list', { name: 'Agents', exact: true })
    await expect(top.getByRole('button', { name: /^Explain #3/ })).toBeVisible()
    await expect(pane.getByLabel('Type and model of Explain #3')).toHaveText('Explain #3')

    const explainers = () =>
      scenario.starts().filter((args) => (args[2] ?? '').endsWith('-3-explain'))
    expect(explainers()).toHaveLength(1)
    const started = explainers()[0] ?? []
    const folder = firstTeam(userDataDir).folder()
    // The fixed prompt as one argument, with only the key and the team's files in it.
    expect(started).toContain(explainPrompt(folder))
    expect(started.join(' ')).not.toContain('Mirror figure')
    // It reads the team's folder, and names itself (#532), with no permission
    // prompt, on your default model and effort.
    expect(started.slice(started.indexOf('--allowed-tools'))).toEqual([
      '--allowed-tools',
      folderReadRule(folder),
      expect.stringMatching(/^Bash\(node \S*[\\/]out[\\/]cli[\\/]chat-name\.cjs'? \*\)$/)
    ])
    expect(started).not.toContain('--model')
    expect(started).not.toContain('--effort')
    // In the base folder, named as a team agent of the project whose role were "explain".
    expect(
      scenario.sessions().filter((session) => session.name.endsWith('-explain'))
    ).toMatchObject([{ name: 'hecaton-work-3-explain', cwd: work }])
    // The worker's recent output, written before it started, escape codes taken out.
    expect(readFileSync(join(folder, 'output', 'worker-1.txt'), 'utf8')).toBe(
      'hecaton-work-3-worker recent output\n'
    )

    // Another agent selected, Explain opens the same explainer and starts no other.
    await block.getByRole('button', { name: /^Worker/ }).click()
    await expect(explainer).toHaveAttribute('data-selected', 'false')
    await explain.click()
    await expect(explainer).toHaveAttribute('data-selected', 'true')
    expect(explainers()).toHaveLength(1)
    await app.close()
  } finally {
    cleanup()
  }
})
