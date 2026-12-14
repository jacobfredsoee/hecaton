import { expect, test } from '@playwright/test'
import { existsSync } from 'node:fs'
import { join, resolve } from 'node:path'
import type { FakeCall } from '../test/helpers/fakes'
import { launchApp } from './launch'
import { addProject, item, newChat, setup } from './pair-setup'

/** The app's skills folder in a run from the source folder (design section 20). */
const SKILLS = resolve(__dirname, '..', 'resources', 'skills')

/** The folder a `claude --bg` call loads with --plugin-dir, or null when it has none. */
function pluginDir(call: FakeCall | undefined): string | null {
  const at = call?.args.indexOf('--plugin-dir') ?? -1
  return at === -1 ? null : (call?.args[at + 1] ?? null)
}

// #202: the skills that ship with the app, loaded into its sessions with a role only.
test("starts a pair's agent with the app's skills, a chat without, and gives them again on a model change", async () => {
  const { base, work, scenario } = setup()
  try {
    const { app, page } = await launchApp({ scenario })
    await addProject(app, page, work)
    const starts = () => scenario.calls().filter((call) => call.args[0] === '--bg')
    const startOf = (name: string) =>
      starts().filter((call) => call.args[call.args.indexOf('--name') + 1] === name)

    // A pair's worker: an agent with a role.
    await item(page, 'Ready', 'Mirror figure').getByRole('button', { name: 'Start' }).click()
    const pair = page.getByRole('region', { name: 'Pair on #3' })
    const worker = pair.getByRole('button', { name: /^Worker/ })
    // The folder is not taken for its prompt: the worker started on its kickoff.
    await expect(worker).toContainText('working')
    const [first] = startOf('hecaton-work-3-worker')
    expect(pluginDir(first)).toBe(SKILLS)
    expect(existsSync(join(SKILLS, '.claude-plugin', 'plugin.json'))).toBe(true)
    expect(existsSync(join(SKILLS, 'skill-check', 'SKILL.md'))).toBe(true)
    expect(first?.args.indexOf('--plugin-dir')).toBeLessThan(
      first?.args.indexOf('Start on issue fredsoe-io/app#3. Your brief has the steps.') ?? -1
    )
    // #203: the worker's brief ends by naming its skill, which is in that folder.
    expect(existsSync(join(SKILLS, 'implementing', 'SKILL.md'))).toBe(true)
    expect(scenario.briefs()['hecaton-work-3-worker']?.trimEnd()).toMatch(
      /\n## Skills\n\nThis role uses these Claude Code skills: `hecaton:implementing`\.\nLoad each of them with the Skill tool before you start, and follow them where they apply\.$/
    )

    // A chat has no role, and gets no skills.
    await newChat(page)
    const pane = page.getByRole('region', { name: 'Agents' })
    await expect(pane.getByRole('button', { name: /^Chat 1/ })).toContainText('idle')
    const [chat] = startOf('hecaton-work-chat-1')
    expect(chat).toBeDefined()
    expect(pluginDir(chat)).toBeNull()

    // The worker restarted on another model: a new start on the same
    // conversation, which keeps no plugin, so the skills are given again.
    const [session] = scenario.sessions().filter((s) => s.name === 'hecaton-work-3-worker')
    scenario.updateSession(session?.id ?? '', { status: 'idle', state: 'done' })
    await expect(worker).toContainText('idle')
    await worker.click()
    await pane.getByRole('button', { name: 'Model and effort', exact: true }).click()
    const dialog = pane.getByRole('dialog', { name: /^Model and effort for Worker/ })
    await dialog.getByLabel('Model').fill('sonnet')
    await dialog.getByRole('button', { name: 'Restart', exact: true }).click()
    await expect.poll(() => startOf('hecaton-work-3-worker').length, { timeout: 20_000 }).toBe(2)
    const restart = startOf('hecaton-work-3-worker')[1]
    expect(restart?.args).toEqual(
      expect.arrayContaining(['--resume', `${session?.sessionId as string}`, '--model', 'sonnet'])
    )
    expect(pluginDir(restart)).toBe(SKILLS)
    await app.close()
  } finally {
    base.cleanup()
    scenario.cleanup()
  }
})
