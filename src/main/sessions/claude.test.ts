import { mkdirSync, realpathSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'
import { createFakeScenario, type FakeScenario } from '../../../test/helpers/fakes'
import { tempFolder } from '../../../test/helpers/git'
import { run } from '../platform/exec'
import { ClaudeBackgroundRunner, jobStateFile, startArgs, transcriptFile } from './claude'
import { SessionStartError, WorkspaceNotTrustedError, isSessionMarker, sessionEnv } from './runner'

let scenario: FakeScenario | undefined
afterEach(() => scenario?.cleanup())

/**
 * A runner whose `claude` is the fake, and whose `~/.claude` is the folder
 * where the fake keeps job states (#574).
 */
function setup(): { runner: ClaudeBackgroundRunner; scenario: FakeScenario; cwd: string } {
  scenario = createFakeScenario()
  const fake = scenario
  const runner = new ClaudeBackgroundRunner(fake.run, { claudeDir: fake.claudeDir })
  return { runner, scenario: fake, cwd: realpathSync(fake.dir) }
}

/** Writes a session's job state as it stands. */
function writeJobState(claudeDir: string, id: string, text: string): void {
  const file = jobStateFile(claudeDir, id)
  mkdirSync(dirname(file), { recursive: true })
  writeFileSync(file, text)
}

describe('ClaudeBackgroundRunner against the fake claude', () => {
  it('starts a session with its name, brief and kickoff, and returns its id', async () => {
    const { runner, scenario, cwd } = setup()
    const id = await runner.start({
      name: 'hecaton-app-app-3-worker',
      cwd,
      kickoff: 'Start on issue fredsoe-io/app#3.',
      briefFile: '/tmp/brief.md'
    })
    expect(id).toMatch(/^[0-9a-f]{8}$/)
    expect(scenario.calls().at(-1)).toMatchObject({
      args: [
        '--bg',
        '--name',
        'hecaton-app-app-3-worker',
        '--append-system-prompt-file',
        '/tmp/brief.md',
        'Start on issue fredsoe-io/app#3.'
      ],
      cwd
    })
  })

  it('gives every session the status line command through --settings, before the prompt', async () => {
    scenario = createFakeScenario()
    const fake = scenario
    const runner = new ClaudeBackgroundRunner(fake.run, {
      statusLine: "node /x/statusline.cjs --dir '/data dir/usage'"
    })
    await runner.start({ name: 'hecaton-app-chat-1', cwd: realpathSync(fake.dir), kickoff: 'Hi' })
    const args = fake.calls().at(-1)?.args ?? []
    const at = args.indexOf('--settings')
    expect(JSON.parse(args[at + 1] ?? '')).toEqual({
      statusLine: { type: 'command', command: "node /x/statusline.cjs --dir '/data dir/usage'" }
    })
    expect(at).toBeLessThan(args.indexOf('Hi'))
    // Still read as a prompt by the fake, so the session started busy.
    expect(fake.sessions()[0]?.status).toBe('busy')
  })

  it("gives a guarded session the guard as a PreToolUse hook on the edit tools, in the status line's settings (#300)", () => {
    const guard = "node /x/guard.cjs --log '/data dir/p.jsonl' --agent worker-1 --checkout /code/c"
    const args = startArgs(
      {
        name: 'hecaton-app-3-worker',
        cwd: '/code',
        kickoff: 'Start.',
        editGuard: guard,
        allowedTools: ['Bash(node /x/report.cjs *)']
      },
      'node /x/statusline.cjs'
    )
    const at = args.indexOf('--settings')
    expect(JSON.parse(args[at + 1] ?? '')).toEqual({
      statusLine: { type: 'command', command: 'node /x/statusline.cjs' },
      hooks: {
        PreToolUse: [
          { matcher: 'Edit|Write|NotebookEdit', hooks: [{ type: 'command', command: guard }] }
        ]
      }
    })
    expect(args.filter((arg) => arg === '--settings')).toHaveLength(1)
    expect(at).toBeLessThan(args.indexOf('Start.'))
    expect(args.slice(-2)).toEqual(['--allowed-tools', 'Bash(node /x/report.cjs *)'])
    // With no status line, the settings hold the hook alone.
    const alone = startArgs({ name: 'hecaton-app-3-worker', cwd: '/code', editGuard: guard })
    expect(JSON.parse(alone[alone.indexOf('--settings') + 1] ?? '')).toEqual({
      hooks: {
        PreToolUse: [
          { matcher: 'Edit|Write|NotebookEdit', hooks: [{ type: 'command', command: guard }] }
        ]
      }
    })
  })

  it('leaves the settings as they were for a session with no guard (#300)', () => {
    const args = startArgs({ name: 'hecaton-app-chat-1', cwd: '/code' }, 'node /x/statusline.cjs')
    expect(args).toEqual([
      '--bg',
      '--name',
      'hecaton-app-chat-1',
      '--settings',
      '{"statusLine":{"type":"command","command":"node /x/statusline.cjs"}}'
    ])
    expect(startArgs({ name: 'hecaton-app-chat-1', cwd: '/code' })).not.toContain('--settings')
  })

  it('passes the model as --model, and leaves it out for the default (#39)', async () => {
    const { runner, scenario, cwd } = setup()
    await runner.start({ name: 'hecaton-app-chat-1', cwd, model: 'opus' })
    expect(scenario.calls().at(-1)?.args).toEqual([
      '--bg',
      '--name',
      'hecaton-app-chat-1',
      '--model',
      'opus'
    ])
    await runner.start({ name: 'hecaton-app-chat-2', cwd, model: 'claude-sonnet-5-5[1m]' })
    expect(scenario.calls().at(-1)?.args).toContain('claude-sonnet-5-5[1m]')
    await runner.start({ name: 'hecaton-app-chat-3', cwd })
    expect(scenario.calls().at(-1)?.args).toEqual(['--bg', '--name', 'hecaton-app-chat-3'])
    expect(scenario.sessions().map((session) => session.model)).toEqual([
      'opus',
      'claude-sonnet-5-5[1m]',
      null
    ])
  })

  it('continues a conversation with --resume, on another model', async () => {
    const { runner, scenario, cwd } = setup()
    const conversation = 'a0000001-0000-4000-8000-000000000000'
    await runner.start({ name: 'hecaton-app-chat-1', cwd, model: 'opus', resume: conversation })
    expect(scenario.calls().at(-1)?.args).toEqual([
      '--bg',
      '--name',
      'hecaton-app-chat-1',
      '--model',
      'opus',
      '--resume',
      conversation
    ])
  })

  it("loads the app's skills with --plugin-dir, and the first prompt is still the prompt (#202)", async () => {
    const { runner, scenario, cwd } = setup()
    await runner.start({
      name: 'hecaton-app-3-worker',
      cwd,
      kickoff: 'Start on issue o/app#3.',
      briefFile: '/data/briefs/worker.md',
      skillsDir: '/Apps/Hecaton.app/Contents/Resources/app.asar.unpacked/resources/skills',
      model: 'opus',
      allowedTools: ['Bash(node /x/report.cjs *)']
    })
    expect(scenario.calls().at(-1)?.args).toEqual([
      '--bg',
      '--name',
      'hecaton-app-3-worker',
      '--append-system-prompt-file',
      '/data/briefs/worker.md',
      '--plugin-dir',
      '/Apps/Hecaton.app/Contents/Resources/app.asar.unpacked/resources/skills',
      '--model',
      'opus',
      'Start on issue o/app#3.',
      '--allowed-tools',
      'Bash(node /x/report.cjs *)'
    ])
    // The folder is one value, not the prompt: the session started on its prompt.
    expect(scenario.sessions().at(-1)).toMatchObject({ status: 'busy', model: 'opus' })

    // A session with no role, such as a chat, gets no skills.
    await runner.start({ name: 'hecaton-app-chat-1', cwd, kickoff: 'Hi' })
    expect(scenario.calls().at(-1)?.args).toEqual(['--bg', '--name', 'hecaton-app-chat-1', 'Hi'])
  })

  it("loads a project role's repo skills as a second plugin, after the app's, and the prompt is still the prompt (#538)", async () => {
    const { runner, scenario, cwd } = setup()
    await runner.start({
      name: 'hecaton-game-game-dev-1',
      cwd,
      kickoff: 'Start on issue o/godot#3.',
      briefFile: '/data/briefs/game/hecaton-game-game-dev-1.md',
      skillsDir: '/app/resources/skills',
      repoSkillsDir: '/data/briefs/game/hecaton-game-game-dev-1.skills'
    })
    expect(scenario.calls().at(-1)?.args).toEqual([
      '--bg',
      '--name',
      'hecaton-game-game-dev-1',
      '--append-system-prompt-file',
      '/data/briefs/game/hecaton-game-game-dev-1.md',
      '--plugin-dir',
      '/app/resources/skills',
      '--plugin-dir',
      '/data/briefs/game/hecaton-game-game-dev-1.skills',
      'Start on issue o/godot#3.'
    ])
    expect(scenario.sessions().at(-1)).toMatchObject({ status: 'busy' })
  })

  it("refuses a repo's skills folder that is not an absolute path", () => {
    for (const repoSkillsDir of ['game.skills', '--dangerously-skip-permissions']) {
      expect(() =>
        startArgs({ name: 'hecaton-app-3-worker', cwd: '/code', repoSkillsDir })
      ).toThrow(`The repo's skills folder must be an absolute path: ${repoSkillsDir}`)
    }
  })

  it('refuses a skills folder that is not an absolute path', () => {
    for (const skillsDir of ['resources/skills', '--dangerously-skip-permissions']) {
      expect(() => startArgs({ name: 'hecaton-app-3-worker', cwd: '/code', skillsDir })).toThrow(
        `The skills folder must be an absolute path: ${skillsDir}`
      )
    }
  })

  it('refuses a model or a conversation that is not one', async () => {
    const { runner, cwd } = setup()
    await expect(
      runner.start({ name: 'hecaton-app-chat-1', cwd, model: '--dangerous' })
    ).rejects.toThrow('Not a model: --dangerous')
    await expect(runner.start({ name: 'hecaton-app-chat-1', cwd, resume: '../x' })).rejects.toThrow(
      'Not a session id to resume: ../x'
    )
  })

  it('passes the effort as --effort, with the model and a conversation to resume (#103)', async () => {
    const { runner, scenario, cwd } = setup()
    const conversation = 'a0000001-0000-4000-8000-000000000000'
    await runner.start({ name: 'hecaton-app-chat-1', cwd, effort: 'high' })
    await runner.start({
      name: 'hecaton-app-chat-1',
      cwd,
      model: 'opus',
      effort: 'low',
      resume: conversation
    })
    expect(scenario.calls().map((call) => call.args)).toEqual([
      ['--bg', '--name', 'hecaton-app-chat-1', '--effort', 'high'],
      [
        '--bg',
        '--name',
        'hecaton-app-chat-1',
        '--model',
        'opus',
        '--effort',
        'low',
        '--resume',
        conversation
      ]
    ])
    expect(scenario.sessions().map((session) => session.effort)).toEqual(['high', 'low'])
  })

  it('lists only the app sessions, with their state as Claude Code reports it', async () => {
    const { runner, scenario, cwd } = setup()
    const worker = await runner.start({ name: 'hecaton-app-app-3-worker', cwd, kickoff: 'Go.' })
    const reviewer = await runner.start({ name: 'hecaton-app-app-3-reviewer', cwd, kickoff: 'Go.' })
    // A session someone started by hand, not by the app.
    await run('claude', ['--bg', '--name', 'my-own-session', 'hi'], { env: scenario.env })
    scenario.updateSession(reviewer, {
      status: 'waiting',
      state: 'blocked',
      waitingFor: 'permission prompt'
    })

    const sessions = await runner.list()
    expect(
      sessions.map(({ id, name, status, state, waitingFor, kind, cwd: folder }) => ({
        id,
        name,
        status,
        state,
        waitingFor,
        kind,
        cwd: folder
      }))
    ).toEqual([
      {
        id: worker,
        name: 'hecaton-app-app-3-worker',
        status: 'busy',
        state: 'working',
        waitingFor: null,
        kind: 'background',
        cwd
      },
      {
        id: reviewer,
        name: 'hecaton-app-app-3-reviewer',
        status: 'waiting',
        state: 'blocked',
        waitingFor: 'permission prompt',
        kind: 'background',
        cwd
      }
    ])
  })

  it('lists a stopped session with no status, and a removed one not at all', async () => {
    const { runner, scenario, cwd } = setup()
    const id = await runner.start({ name: 'hecaton-app-chat-1', cwd, kickoff: 'Hello.' })
    await runner.stop(id)
    expect(await runner.list()).toMatchObject([{ id, status: null, state: 'done' }])

    await runner.remove(id)
    expect(await runner.list()).toEqual([])
    expect(scenario.sessions()).toEqual([])
    expect(scenario.calls().filter((call) => call.args[0] === 'agents')).toMatchObject([
      { args: ['agents', '--json', '--all'] },
      { args: ['agents', '--json', '--all'] }
    ])
  })

  it('lists a session Claude Code could not start as failed, with its reason from its job state (#574)', async () => {
    const { runner, scenario, cwd } = setup()
    const id = await runner.start({ name: 'hecaton-app-chat-1', cwd })
    scenario.failSession(id, 'source session c929ff19-fb73-423c-beb2-8248c0a56508 not found')
    expect(await runner.list()).toMatchObject([
      {
        id,
        status: null,
        state: 'failed',
        failure: 'source session c929ff19-fb73-423c-beb2-8248c0a56508 not found'
      }
    ])
  })

  it('lists a copy of a conversation that is not there as failed, with the reason Claude Code gives (#573, #574)', async () => {
    const { runner, cwd } = setup()
    const missing = 'c929ff19-fb73-423c-beb2-8248c0a56508'
    const id = await runner.start({ name: 'hecaton-app-chat-1', cwd, resume: missing })
    expect(await runner.list()).toMatchObject([
      { id, status: null, state: 'failed', failure: `source session ${missing} not found` }
    ])
  })

  it('reads no reason for a failed session whose job state is missing or is not JSON (#574)', async () => {
    const { runner, scenario, cwd } = setup()
    const missing = await runner.start({ name: 'hecaton-app-chat-1', cwd })
    const broken = await runner.start({ name: 'hecaton-app-chat-2', cwd })
    scenario.failSession(missing, null)
    scenario.failSession(broken, null)
    writeJobState(scenario.claudeDir, broken, '{"state": "failed", "detail": "cut sh')
    // Still listed as failed: the app shows it failed, with no reason.
    expect(await runner.list()).toMatchObject([
      { id: missing, status: null, state: 'failed', failure: null },
      { id: broken, status: null, state: 'failed', failure: null }
    ])
  })

  it('reads the job state of a failed session only, never of one that runs or is stopped (#574)', async () => {
    const { runner, scenario, cwd } = setup()
    const running = await runner.start({ name: 'hecaton-app-chat-1', cwd })
    const stopped = await runner.start({ name: 'hecaton-app-chat-2', cwd })
    await runner.stop(stopped)
    // Job states that would give a reason, were they read.
    for (const id of [running, stopped]) {
      writeJobState(scenario.claudeDir, id, JSON.stringify({ state: 'failed', detail: 'Not read' }))
    }
    expect(await runner.list()).toMatchObject([
      { id: running, status: 'idle', failure: null },
      { id: stopped, status: null, state: 'done', failure: null }
    ])
  })

  it("prints a session's recent terminal output with claude logs, escape codes included (#305)", async () => {
    const { runner, scenario, cwd } = setup()
    const id = await runner.start({ name: 'hecaton-app-3-worker', cwd, kickoff: 'Hello.' })
    expect(await runner.logs(id)).toBe('\x1b[1mhecaton-app-3-worker\x1b[0m recent output\r\n')
    expect(scenario.calls().filter((call) => call.args[0] === 'logs')).toMatchObject([
      { args: ['logs', id] }
    ])
    await expect(runner.logs('--all')).rejects.toThrow('Not a session id')
  })

  it('reports a folder Claude Code does not trust yet, with the folder', async () => {
    const { runner, scenario, cwd } = setup()
    scenario.untrust(cwd)
    const error = await runner
      .start({ name: 'hecaton-app-chat-1', cwd, kickoff: 'Hello.' })
      .catch((reason: unknown) => reason)
    expect(error).toBeInstanceOf(WorkspaceNotTrustedError)
    expect((error as WorkspaceNotTrustedError).folder).toBe(cwd)
  })

  it('starts sessions without the markers of a Claude Code session the app runs inside', async () => {
    const { runner, scenario, cwd } = setup()
    const saved = { ...process.env }
    Object.assign(process.env, {
      CLAUDECODE: '1',
      CLAUDE_CODE_CHILD_SESSION: '1',
      CLAUDE_CODE_MESSAGING_TOKEN: 'secret',
      // Set by current Claude Code, and not on the list the app used to have (#84).
      CLAUDE_CODE_HOST_SHORT_TEMP_DIRS: '1',
      // One Claude Code may add later.
      CLAUDE_CODE_NOT_KNOWN_YET: '1',
      CLAUDE_PID: '123',
      AI_AGENT: 'claude-code',
      // The host background session's own folder (#99).
      CLAUDE_JOB_DIR: '/Users/me/.claude/jobs/3afc1eb5'
    })
    try {
      const id = await runner.start({ name: 'hecaton-app-chat-1', cwd, kickoff: 'Hello.' })
      await runner.list()
      await runner.stop(id)
      expect(scenario.calls().map((call) => call.markers)).toEqual([[], [], []])
    } finally {
      process.env = saved
    }
  })

  it('refuses a name without the prefix, a kickoff that looks like an option, and a bad id', async () => {
    const { runner, cwd } = setup()
    await expect(runner.start({ name: 'other', cwd, kickoff: 'Hi.' })).rejects.toThrow(
      SessionStartError
    )
    await expect(
      runner.start({ name: 'hecaton-x', cwd, kickoff: '--dangerously-skip-permissions' })
    ).rejects.toThrow('must not start with a dash')
    await expect(runner.stop('--all')).rejects.toThrow('Not a session id')
    expect(() => runner.attachCommand('../x')).toThrow('Not a session id')
  })

  it('gives the attach command without the session markers', () => {
    const { runner } = setup()
    const saved = { ...process.env }
    Object.assign(process.env, {
      CLAUDECODE: '1',
      CLAUDE_CODE_NOT_KNOWN_YET: '1',
      CLAUDE_JOB_DIR: '/Users/me/.claude/jobs/3afc1eb5'
    })
    try {
      const attach = runner.attachCommand('1bc2dc82')
      expect(attach).toMatchObject({ command: 'claude', args: ['attach', '1bc2dc82'] })
      // toEqual would ignore keys whose value is undefined: check the removals by name.
      expect(Object.keys(attach.env)).toEqual(
        expect.arrayContaining(['CLAUDECODE', 'CLAUDE_CODE_NOT_KNOWN_YET', 'CLAUDE_JOB_DIR'])
      )
      expect(Object.values(attach.env).every((value) => value === undefined)).toBe(true)
    } finally {
      process.env = saved
    }
  })
})

describe('ClaudeBackgroundRunner: the conversation a restart resumes (#573)', () => {
  // A folder with a dot, a space and an underscore, each of which Claude Code
  // writes as a dash in its transcripts' folder (checked by hand on 2.1.352).
  const CWD = '/Users/me/my_work dir/godot.app'
  const CHAT = { id: 'a07a4f55', cwd: CWD, sessionId: 'a07a4f55-3140-47fa-96b9-2e5b6ea797fc' }
  const SOURCE = '874de933-81ce-40f2-81c3-e06e6937a1a2'

  /** A runner whose Claude Code folder is a temporary one, and what it writes there. */
  function claudeSetup() {
    const folder = tempFolder('hecaton-claude-dir-')
    const runner = new ClaudeBackgroundRunner(
      () => Promise.reject(new Error('No claude command is run to find a conversation')),
      { claudeDir: folder.path }
    )
    const write = (path: string, text: string): void => {
      mkdirSync(dirname(path), { recursive: true })
      writeFileSync(path, text)
    }
    const transcript = (sessionId: string): void =>
      write(transcriptFile(folder.path, CWD, sessionId), '{"type":"user"}\n')
    const jobState = (id: string, text: string): void =>
      write(join(folder.path, 'jobs', id, 'state.json'), text)
    return { folder, runner, transcript, jobState }
  }

  it('finds a transcript in a folder named for the session folder, every character not a letter or digit as a dash', () => {
    expect(transcriptFile('/home/me/.claude', CWD, CHAT.sessionId)).toBe(
      join(
        '/home/me/.claude',
        'projects',
        '-Users-me-my-work-dir-godot-app',
        'a07a4f55-3140-47fa-96b9-2e5b6ea797fc.jsonl'
      )
    )
  })

  it('resumes its own conversation once its transcript is there', async () => {
    const { folder, runner, transcript } = claudeSetup()
    try {
      transcript(CHAT.sessionId)
      expect(await runner.conversationToResume(CHAT)).toBe(CHAT.sessionId)
    } finally {
      folder.cleanup()
    }
  })

  it('has none for a session with no message yet, whose job state names no source', async () => {
    const { folder, runner, jobState } = claudeSetup()
    try {
      jobState(CHAT.id, JSON.stringify({ state: 'working', sessionId: CHAT.sessionId }))
      expect(await runner.conversationToResume(CHAT)).toBeNull()
      jobState(CHAT.id, JSON.stringify({ sessionId: CHAT.sessionId, copiedFromSessionId: null }))
      expect(await runner.conversationToResume(CHAT)).toBeNull()
    } finally {
      folder.cleanup()
    }
  })

  it('resumes the session a copy came from while the copy has had no message, and none when that has no transcript either', async () => {
    const { folder, runner, transcript, jobState } = claudeSetup()
    try {
      jobState(CHAT.id, JSON.stringify({ sessionId: CHAT.sessionId, copiedFromSessionId: SOURCE }))
      // A copy of a chat that never had a message, as the failed restart of #573 left it.
      expect(await runner.conversationToResume(CHAT)).toBeNull()
      transcript(SOURCE)
      expect(await runner.conversationToResume(CHAT)).toBe(SOURCE)
      // Once the copy has its own transcript, that one is the conversation.
      transcript(CHAT.sessionId)
      expect(await runner.conversationToResume(CHAT)).toBe(CHAT.sessionId)
    } finally {
      folder.cleanup()
    }
  })

  it('throws, so nothing restarts, when its job state is missing or not understood', async () => {
    const { folder, runner, jobState } = claudeSetup()
    try {
      await expect(runner.conversationToResume(CHAT)).rejects.toThrow(
        'Could not tell whether it has a conversation, from its job state: ENOENT'
      )
      jobState(CHAT.id, 'not json')
      await expect(runner.conversationToResume(CHAT)).rejects.toThrow(
        'Could not tell whether it has a conversation'
      )
      jobState(CHAT.id, JSON.stringify({ copiedFromSessionId: 7 }))
      await expect(runner.conversationToResume(CHAT)).rejects.toThrow(
        "The job state's copiedFromSessionId is not text: 7"
      )
      jobState(CHAT.id, JSON.stringify({ copiedFromSessionId: '../../secrets' }))
      await expect(runner.conversationToResume(CHAT)).rejects.toThrow(
        `Not a conversation's id: "../../secrets"`
      )
    } finally {
      folder.cleanup()
    }
  })

  it('refuses a session whose folder or ids are not what Claude Code lists', async () => {
    const { folder, runner } = claudeSetup()
    try {
      await expect(runner.conversationToResume({ ...CHAT, cwd: '' })).rejects.toThrow(
        'Claude Code did not say which folder it runs in'
      )
      await expect(runner.conversationToResume({ ...CHAT, sessionId: '' })).rejects.toThrow(
        "Not a conversation's id"
      )
      await expect(runner.conversationToResume({ ...CHAT, id: '../a07a4f55' })).rejects.toThrow(
        'Not a session id'
      )
    } finally {
      folder.cleanup()
    }
  })
})

describe('session markers', () => {
  it('removes every marker variable the app inherited, and nothing else', () => {
    const changes = sessionEnv({
      PATH: '/usr/bin',
      HOME: '/Users/me',
      CLAUDECODE: '1',
      CLAUDE_PID: '123',
      AI_AGENT: 'claude-code',
      CLAUDE_CODE_CHILD_SESSION: '1',
      CLAUDE_CODE_HOST_SHORT_TEMP_DIRS: '1',
      CLAUDE_CODE_NOT_KNOWN_YET: '1',
      CLAUDE_JOB_DIR: '/Users/me/.claude/jobs/3afc1eb5',
      // Every session sets its own, so an inherited one changes nothing (#99).
      CLAUDE_EFFORT: 'xhigh',
      CLAUDE_CONFIG_DIR: '/Users/me/.claude',
      ANTHROPIC_API_KEY: 'key'
    })
    expect(Object.keys(changes).sort()).toEqual([
      'AI_AGENT',
      'CLAUDECODE',
      'CLAUDE_CODE_CHILD_SESSION',
      'CLAUDE_CODE_HOST_SHORT_TEMP_DIRS',
      'CLAUDE_CODE_NOT_KNOWN_YET',
      'CLAUDE_JOB_DIR',
      'CLAUDE_PID'
    ])
    expect(Object.values(changes).every((value) => value === undefined)).toBe(true)
  })

  it('removes nothing from an app started outside Claude Code', () => {
    expect(sessionEnv({ PATH: '/usr/bin', HOME: '/Users/me' })).toEqual({})
  })

  it.each([
    ['CLAUDECODE', true],
    ['CLAUDE_PID', true],
    ['AI_AGENT', true],
    ['CLAUDE_CODE_HOST_SHORT_TEMP_DIRS', true],
    ['CLAUDE_JOB_DIR', true],
    ['CLAUDE_EFFORT', false],
    ['CLAUDE_JOB_DIR_X', false],
    ['CLAUDE_CONFIG_DIR', false],
    ['CLAUDE_CODE', false],
    ['AI_AGENT_NAME', false],
    ['MY_CLAUDE_CODE_X', false]
  ])('tells whether %s is a marker', (name, marker) => {
    expect(isSessionMarker(name)).toBe(marker)
  })
})
