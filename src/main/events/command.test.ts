import { describe, expect, it } from 'vitest'
import {
  chatNameAllowRule,
  chatNameCommandLine,
  folderReadRule,
  guardCommandLine,
  quote,
  reportCommandLine,
  requestAllowRule,
  requestCommandLine,
  statusLineCommandLine,
  teamStatusAllowRule,
  teamStatusCommandLine
} from './command'

const identity = {
  log: '/Users/me/Library/Application Support/Hecaton/events/app/pair-1.jsonl',
  agent: 'worker-1',
  role: 'worker',
  token: '0123456789abcdef0123456789abcdef'
}

describe('reportCommandLine', () => {
  it('uses plain node in development', () => {
    expect(
      reportCommandLine({ kind: 'node', script: '/code/hecaton/out/cli/report.cjs' }, identity)
    ).toBe(
      "node /code/hecaton/out/cli/report.cjs --log '/Users/me/Library/Application Support/Hecaton/events/app/pair-1.jsonl' --agent worker-1 --role worker --token 0123456789abcdef0123456789abcdef"
    )
  })

  it('uses the app binary in Node mode in a packaged app', () => {
    const line = reportCommandLine(
      {
        kind: 'electron',
        executable: '/Applications/Hecaton.app/Contents/MacOS/Hecaton',
        script: '/Applications/Hecaton.app/Contents/Resources/app.asar.unpacked/out/cli/report.cjs'
      },
      identity
    )
    expect(line).toMatch(
      /^ELECTRON_RUN_AS_NODE=1 \/Applications\/Hecaton\.app\/Contents\/MacOS\/Hecaton \/Applications\/.*report\.cjs --log '/
    )
  })
})

describe('statusLineCommandLine', () => {
  it('runs the statusline script next to the report script, the same way', () => {
    expect(
      statusLineCommandLine(
        { kind: 'node', script: '/code/hecaton/out/cli/report.cjs' },
        '/Users/me/Library/Application Support/Hecaton/usage'
      )
    ).toBe(
      "node /code/hecaton/out/cli/statusline.cjs --dir '/Users/me/Library/Application Support/Hecaton/usage'"
    )
    expect(
      statusLineCommandLine(
        {
          kind: 'electron',
          executable: '/Applications/Hecaton.app/Contents/MacOS/Hecaton',
          script:
            '/Applications/Hecaton.app/Contents/Resources/app.asar.unpacked/out/cli/report.cjs'
        },
        '/data/usage'
      )
    ).toBe(
      'ELECTRON_RUN_AS_NODE=1 /Applications/Hecaton.app/Contents/MacOS/Hecaton /Applications/Hecaton.app/Contents/Resources/app.asar.unpacked/out/cli/statusline.cjs --dir /data/usage'
    )
  })
})

describe('chatNameCommandLine and chatNameAllowRule (#144)', () => {
  const node = { kind: 'node', script: '/code/hecaton/out/cli/report.cjs' } as const
  const packaged = {
    kind: 'electron',
    executable: '/Applications/Hecaton.app/Contents/MacOS/Hecaton',
    script: '/Applications/Hecaton.app/Contents/Resources/app.asar.unpacked/out/cli/report.cjs'
  } as const
  const file =
    '/Users/me/Library/Application Support/Hecaton/chat-names/0123456789abcdef0123456789abcdef.json'

  it('runs the chat-name script next to the report script, the same way, with the chat file', () => {
    expect(chatNameCommandLine(node, file)).toBe(
      `node /code/hecaton/out/cli/chat-name.cjs --file '${file}'`
    )
    expect(chatNameCommandLine(packaged, '/data/chat-names/k.json')).toBe(
      'ELECTRON_RUN_AS_NODE=1 /Applications/Hecaton.app/Contents/MacOS/Hecaton /Applications/Hecaton.app/Contents/Resources/app.asar.unpacked/out/cli/chat-name.cjs --file /data/chat-names/k.json'
    )
  })

  it('allows that program with any arguments, and nothing else', () => {
    expect(chatNameAllowRule(node)).toBe('Bash(node /code/hecaton/out/cli/chat-name.cjs *)')
    expect(chatNameAllowRule(packaged)).toBe(
      'Bash(ELECTRON_RUN_AS_NODE=1 /Applications/Hecaton.app/Contents/MacOS/Hecaton /Applications/Hecaton.app/Contents/Resources/app.asar.unpacked/out/cli/chat-name.cjs *)'
    )
  })
})

describe('requestCommandLine and requestAllowRule (#208)', () => {
  const node = { kind: 'node', script: '/code/hecaton/out/cli/report.cjs' } as const
  const packaged = {
    kind: 'electron',
    executable: '/Applications/Hecaton.app/Contents/MacOS/Hecaton',
    script: '/Applications/Hecaton.app/Contents/Resources/app.asar.unpacked/out/cli/report.cjs'
  } as const

  it('runs the request script next to the report script, with the report command flags', () => {
    expect(requestCommandLine(node, identity)).toBe(
      reportCommandLine(node, identity).replace('/report.cjs', '/request.cjs')
    )
    expect(requestCommandLine(packaged, identity)).toBe(
      reportCommandLine(packaged, identity).replace('/report.cjs', '/request.cjs')
    )
    expect(requestCommandLine(node, identity)).toMatch(
      /^node \/code\/hecaton\/out\/cli\/request\.cjs --log '.*' --agent worker-1 --role worker --token 0123456789abcdef0123456789abcdef$/
    )
  })

  it('allows that program with any arguments, and nothing else', () => {
    expect(requestAllowRule(node)).toBe('Bash(node /code/hecaton/out/cli/request.cjs *)')
    expect(requestAllowRule(packaged)).toBe(
      'Bash(ELECTRON_RUN_AS_NODE=1 /Applications/Hecaton.app/Contents/MacOS/Hecaton /Applications/Hecaton.app/Contents/Resources/app.asar.unpacked/out/cli/request.cjs *)'
    )
  })
})

describe('folderReadRule (#209)', () => {
  it('lets a session read the files in one folder, by its absolute path, spaces and all', () => {
    expect(
      folderReadRule(
        '/Users/me/Library/Application Support/Hecaton/teams/memini/pair-1/messages',
        'darwin'
      )
    ).toBe('Read(//Users/me/Library/Application Support/Hecaton/teams/memini/pair-1/messages/**)')
  })

  it('takes only an absolute folder', () => {
    expect(() => folderReadRule('teams/memini/pair-1/messages')).toThrow('Not an absolute folder')
  })

  // #460: Claude Code's rules write a Windows path in POSIX form, C:\Users\alice as /c/Users/alice.
  it('writes a Windows folder in POSIX form, and the same rule as before on macOS', () => {
    expect(folderReadRule('C:\\Users\\you\\x', 'win32')).toBe('Read(//c/Users/you/x/**)')
    expect(
      folderReadRule(
        'C:\\Users\\me\\AppData\\Roaming\\Hecaton\\teams\\memini\\pair-1\\messages',
        'win32'
      )
    ).toBe('Read(//c/Users/me/AppData/Roaming/Hecaton/teams/memini/pair-1/messages/**)')
    expect(folderReadRule('/Users/me/x', 'darwin')).toBe('Read(//Users/me/x/**)')
  })

  it('takes only an absolute folder of the system', () => {
    expect(() => folderReadRule('teams\\memini', 'win32')).toThrow('Not an absolute folder')
    expect(() => folderReadRule('C:\\Users\\you\\x', 'darwin')).toThrow('Not an absolute folder')
  })
})

describe('teamStatusCommandLine and teamStatusAllowRule (#210)', () => {
  const node = { kind: 'node', script: '/code/hecaton/out/cli/report.cjs' } as const
  const packaged = {
    kind: 'electron',
    executable: '/Applications/Hecaton.app/Contents/MacOS/Hecaton',
    script: '/Applications/Hecaton.app/Contents/Resources/app.asar.unpacked/out/cli/report.cjs'
  } as const
  const file = '/Users/me/Library/Application Support/Hecaton/teams/app/pair-1/status.json'

  it('runs the status script next to the report script, the same way, with the team status file and no token', () => {
    expect(teamStatusCommandLine(node, file)).toBe(
      `node /code/hecaton/out/cli/status.cjs --file '${file}'`
    )
    expect(teamStatusCommandLine(packaged, '/data/teams/app/pair-1/status.json')).toBe(
      'ELECTRON_RUN_AS_NODE=1 /Applications/Hecaton.app/Contents/MacOS/Hecaton /Applications/Hecaton.app/Contents/Resources/app.asar.unpacked/out/cli/status.cjs --file /data/teams/app/pair-1/status.json'
    )
  })

  it('allows that program with any arguments, and not the status line command', () => {
    expect(teamStatusAllowRule(node)).toBe('Bash(node /code/hecaton/out/cli/status.cjs *)')
    expect(teamStatusAllowRule(packaged)).toBe(
      'Bash(ELECTRON_RUN_AS_NODE=1 /Applications/Hecaton.app/Contents/MacOS/Hecaton /Applications/Hecaton.app/Contents/Resources/app.asar.unpacked/out/cli/status.cjs *)'
    )
    expect(teamStatusAllowRule(node)).not.toContain('statusline')
  })
})

describe('guardCommandLine (#300)', () => {
  const node = { kind: 'node', script: '/code/hecaton/out/cli/report.cjs' } as const
  const packaged = {
    kind: 'electron',
    executable: '/Applications/Hecaton.app/Contents/MacOS/Hecaton',
    script: '/Applications/Hecaton.app/Contents/Resources/app.asar.unpacked/out/cli/report.cjs'
  } as const

  it("runs the guard script next to the report script, the same way, with the team's log, the agent and its checkout", () => {
    expect(
      guardCommandLine(node, {
        log: identity.log,
        agent: 'worker-1',
        checkout: '/code/app/.claude/worktrees/hecaton-1'
      })
    ).toBe(
      `node /code/hecaton/out/cli/guard.cjs --log '${identity.log}' --agent worker-1 --checkout /code/app/.claude/worktrees/hecaton-1`
    )
    expect(
      guardCommandLine(packaged, {
        log: '/data/p.jsonl',
        agent: 'worker-1',
        checkout: '/my code/c'
      })
    ).toBe(
      "ELECTRON_RUN_AS_NODE=1 /Applications/Hecaton.app/Contents/MacOS/Hecaton /Applications/Hecaton.app/Contents/Resources/app.asar.unpacked/out/cli/guard.cjs --log /data/p.jsonl --agent worker-1 --checkout '/my code/c'"
    )
  })

  it('leaves the checkout out for a team with none', () => {
    expect(
      guardCommandLine(node, { log: '/data/p.jsonl', agent: 'planner-1', checkout: null })
    ).toBe('node /code/hecaton/out/cli/guard.cjs --log /data/p.jsonl --agent planner-1')
  })
})

describe('the scripts next to the report script, on Windows (#582)', () => {
  it('keeps the folder as the report command writes it, in quotes', () => {
    const packaged = {
      kind: 'electron',
      executable: 'C:\\Programs\\hecaton\\Hecaton.exe',
      script: 'C:\\Programs\\hecaton\\out\\cli\\report.cjs'
    } as const
    expect(requestAllowRule(packaged)).toBe(
      "Bash(ELECTRON_RUN_AS_NODE=1 'C:\\Programs\\hecaton\\Hecaton.exe' 'C:\\Programs\\hecaton\\out\\cli\\request.cjs' *)"
    )
    expect(teamStatusCommandLine(packaged, 'C:\\data\\status.json')).toBe(
      "ELECTRON_RUN_AS_NODE=1 'C:\\Programs\\hecaton\\Hecaton.exe' 'C:\\Programs\\hecaton\\out\\cli\\status.cjs' --file 'C:\\data\\status.json'"
    )
  })
})

describe('quote', () => {
  it.each([
    ['plain/path-1.jsonl', 'plain/path-1.jsonl'],
    ['with space', "'with space'"],
    ["it's", "'it'\\''s'"],
    ['$HOME', "'$HOME'"],
    ['', "''"]
  ])('quotes %j as %j', (value, quoted) => {
    expect(quote(value)).toBe(quoted)
  })
})
