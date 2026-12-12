import { describe, expect, it } from 'vitest'
import { quote, reportCommandLine, statusLineCommandLine } from './command'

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
