import { chmodSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { tempFolder } from '../../../test/helpers/git'
import { ALL_GATES_ON, type ProjectSettings } from '../../shared/projects'
import { checkTokenFile, type FileCheck } from '../platform/token-file'
import { checkSettings } from './settings'

const DEFAULTS: ProjectSettings = {
  pairsAtOnce: 1,
  autoMerge: false,
  mergeMethod: 'squash',
  firstPairUsesMainCheckout: false,
  keepInCheckout: true,
  hiddenLabels: [],
  maxRounds: 3,
  roleModels: {},
  roleEfforts: {},
  leadChoosesModels: false,
  rolesOn: {},
  roleSkills: {},
  gates: ALL_GATES_ON,
  wikiFolder: 'docs/wiki',
  autoQueue: false,
  autoQueueLeaveAlone: ['idea', 'needs:human'],
  rolePacks: []
}

const privateFile = (): FileCheck => ({ exists: true, isFile: true, sharedRead: false })

/** What is wrong, by the rules of macOS, where a full path starts with /. */
function errors(change: Partial<ProjectSettings>, file: () => FileCheck = privateFile) {
  const result = checkSettings({ ...DEFAULTS, ...change }, file, new Map(), new Map(), 'darwin')
  return result.ok ? {} : result.errors
}

describe('checkSettings', () => {
  it('accepts the defaults', () => {
    expect(checkSettings(DEFAULTS, privateFile)).toEqual({
      ok: true,
      settings: DEFAULTS,
      warnings: {}
    })
  })

  // #432: the taskmaster's choice of a model and effort for a role left at Default.
  it('saves whether the taskmaster picks the model and effort of roles left at Default', () => {
    expect(checkSettings({ ...DEFAULTS, leadChoosesModels: true }, privateFile)).toEqual({
      ok: true,
      settings: { ...DEFAULTS, leadChoosesModels: true },
      warnings: {}
    })
  })

  it.each([0, 9, 1.5, Number.NaN])('refuses %s pairs at once', (pairsAtOnce) => {
    expect(errors({ pairsAtOnce })).toEqual({
      pairsAtOnce: 'Teams at once must be a whole number from 1 to 8.'
    })
  })

  it.each([1, 8])('accepts %s pairs at once', (pairsAtOnce) => {
    expect(errors({ pairsAtOnce })).toEqual({})
  })

  it.each([0, 11, 2.5])('refuses %s review rounds', (maxRounds) => {
    expect(errors({ maxRounds })).toEqual({
      maxRounds: 'Maximum review rounds must be a whole number from 1 to 10.'
    })
  })

  it('needs the review account and the token file together', () => {
    expect(errors({ reviewAccount: 'hansi-bot' })).toEqual({
      reviewTokenFile: 'A review account needs a token file.'
    })
    expect(errors({ reviewTokenFile: '/x/token' })).toEqual({
      reviewAccount: 'A token file needs a review account.'
    })
  })

  it.each(['hansi-bot', 'Hansi', 'my-app[bot]', 'a'])('accepts the login %j', (reviewAccount) => {
    expect(errors({ reviewAccount, reviewTokenFile: '/x/token' })).toEqual({})
  })

  it.each(['-bad', 'bad-', 'two--dashes', 'has space', 'x'.repeat(40), 'name@host'])(
    'refuses the login %j',
    (reviewAccount) => {
      expect(errors({ reviewAccount, reviewTokenFile: '/x/token' })).toMatchObject({
        reviewAccount: expect.any(String)
      })
    }
  )

  it('checks the token file exists, is a file and is a full path', () => {
    const review = { reviewAccount: 'hansi-bot' }
    expect(errors({ ...review, reviewTokenFile: '/missing' }, () => ({ exists: false }))).toEqual({
      reviewTokenFile: 'There is no file at this path.'
    })
    expect(
      errors({ ...review, reviewTokenFile: '/folder' }, () => ({
        exists: true,
        isFile: false,
        sharedRead: false
      }))
    ).toEqual({
      reviewTokenFile: 'This path is not a file.'
    })
    expect(errors({ ...review, reviewTokenFile: 'token.txt' })).toEqual({
      reviewTokenFile: 'Enter the full path of the token file, starting with /.'
    })
    expect(errors({ ...review, reviewTokenFile: 'C:\\Users\\you\\token' })).toEqual({
      reviewTokenFile: 'Enter the full path of the token file, starting with /.'
    })
  })

  // #460: a full path on Windows starts with a drive, not with /.
  it('on Windows, takes a full path with a drive, and asks for one by an example', () => {
    const review = { reviewAccount: 'hansi-bot' }
    const windows = (change: Partial<ProjectSettings>) =>
      checkSettings(
        { ...DEFAULTS, ...review, ...change },
        privateFile,
        new Map(),
        new Map(),
        'win32'
      )
    for (const reviewTokenFile of ['C:\\Users\\you\\token', 'C:/Users/you/token']) {
      expect(windows({ reviewTokenFile })).toEqual({
        ok: true,
        warnings: {},
        settings: { ...DEFAULTS, ...review, reviewTokenFile }
      })
    }
    for (const reviewTokenFile of ['token.txt', 'C:token']) {
      expect(windows({ reviewTokenFile })).toMatchObject({
        ok: false,
        errors: {
          reviewTokenFile: 'Enter the full path of the token file, such as C:\\Users\\you\\token'
        }
      })
    }
  })

  it('warns, but saves, when other users can read the token file', () => {
    const result = checkSettings(
      { ...DEFAULTS, reviewAccount: 'hansi-bot', reviewTokenFile: '/x/token' },
      () => ({ exists: true, isFile: true, sharedRead: true })
    )
    expect(result).toMatchObject({
      ok: true,
      warnings: {
        reviewTokenFile: 'Other users on this computer can read this file. Run chmod 600 on it.'
      }
    })
  })

  it('trims, drops empty and repeated labels, and treats blank review fields as unset', () => {
    const result = checkSettings(
      {
        ...DEFAULTS,
        hiddenLabels: [' needs:human ', '', 'later', 'later'],
        reviewAccount: '  ',
        reviewTokenFile: ''
      },
      privateFile
    )
    expect(result).toEqual({
      ok: true,
      warnings: {},
      settings: { ...DEFAULTS, hiddenLabels: ['needs:human', 'later'] }
    })
  })

  it('refuses a label that is too long', () => {
    expect(errors({ hiddenLabels: ['x'.repeat(51)] })).toMatchObject({
      hiddenLabels: expect.stringContaining('at most 50')
    })
  })

  describe('auto queue (#430)', () => {
    it('keeps the switch, and the labels it leaves alone trimmed, each once', () => {
      expect(
        checkSettings(
          { ...DEFAULTS, autoQueue: true, autoQueueLeaveAlone: [' idea ', '', 'later', 'later'] },
          privateFile
        )
      ).toEqual({
        ok: true,
        warnings: {},
        settings: { ...DEFAULTS, autoQueue: true, autoQueueLeaveAlone: ['idea', 'later'] }
      })
    })

    it('keeps an empty list: auto queue then leaves no label alone', () => {
      const result = checkSettings({ ...DEFAULTS, autoQueueLeaveAlone: [' '] }, privateFile)
      expect(result).toMatchObject({ ok: true, settings: { autoQueueLeaveAlone: [] } })
    })

    it('refuses a label that is too long, and too many labels, by the rule of hidden labels', () => {
      expect(errors({ autoQueueLeaveAlone: ['x'.repeat(51)] })).toEqual({
        autoQueueLeaveAlone: `A label can be at most 50 characters: ${'x'.repeat(20)}...`
      })
      const many = Array.from({ length: 51 }, (_, index) => `label-${index}`)
      expect(errors({ autoQueueLeaveAlone: many })).toEqual({
        autoQueueLeaveAlone: 'At most 50 labels to leave alone.'
      })
      expect(errors({ hiddenLabels: many })).toEqual({ hiddenLabels: 'At most 50 hidden labels.' })
    })
  })

  describe('the switch per role (#195)', () => {
    const locked = new Map([['worker', 'Always on. Every issue needs a worker.']])

    it('keeps a switch per role, on or off', () => {
      const rolesOn = { researcher: true, scribe: false, worker: true }
      expect(checkSettings({ ...DEFAULTS, rolesOn }, privateFile, locked)).toEqual({
        ok: true,
        warnings: {},
        settings: { ...DEFAULTS, rolesOn }
      })
    })

    it('refuses to switch a locked role off, with the reason, and saves nothing', () => {
      expect(
        checkSettings(
          { ...DEFAULTS, rolesOn: { worker: false, researcher: true } },
          privateFile,
          locked
        )
      ).toEqual({
        ok: false,
        warnings: {},
        errors: { rolesOn: 'worker: Always on. Every issue needs a worker.' }
      })
      // The reviewer can be switched off (#198).
      expect(
        checkSettings({ ...DEFAULTS, rolesOn: { reviewer: false } }, privateFile, locked)
      ).toMatchObject({ ok: true, settings: { rolesOn: { reviewer: false } } })
    })

    it('refuses a key that is not a role name', () => {
      expect(
        checkSettings({ ...DEFAULTS, rolesOn: { 'Not A Role': true } }, privateFile, locked)
      ).toEqual({
        ok: false,
        warnings: {},
        errors: { rolesOn: '"Not A Role" is not a role name.' }
      })
    })
  })

  describe('the switch per merge gate (#197)', () => {
    it('has every gate on by default', () => {
      expect(DEFAULTS.gates).toEqual({
        approved: true,
        checks: true,
        blockers: true,
        mainHealthy: true
      })
    })

    it('keeps each gate on or off', () => {
      const gates = { approved: false, checks: true, blockers: false, mainHealthy: true }
      expect(checkSettings({ ...DEFAULTS, gates }, privateFile)).toEqual({
        ok: true,
        warnings: {},
        settings: { ...DEFAULTS, gates }
      })
    })
  })
})

describe('checkSettings: role packs (#600)', () => {
  it('keeps the role files loaded, each path once, in full, in the order loaded', () => {
    const tester = { path: '/Users/someone/gamedev-notes/roles/tester.md' }
    const gameDev = { path: '/Users/someone/gamedev-notes/roles/game-dev.md' }
    const other = { path: '/Users/someone/shop/roles/tester.md' }
    const result = checkSettings(
      { ...DEFAULTS, rolePacks: [tester, gameDev, { ...tester }, other] },
      privateFile
    )
    expect(result).toMatchObject({ ok: true, settings: { rolePacks: [tester, gameDev, other] } })
  })
})

describe('checkSettings: the wiki folder (#214)', () => {
  const MESSAGE = 'Enter a folder inside the repo, such as docs/wiki.'

  it.each(['docs/wiki', 'wiki', 'docs/knowledge.base', 'doc_s/wi-ki/v2'])('keeps %s', (folder) => {
    expect(checkSettings({ ...DEFAULTS, wikiFolder: folder }, privateFile)).toMatchObject({
      ok: true,
      settings: { wikiFolder: folder }
    })
  })

  it('trims it and drops a slash at the end', () => {
    expect(checkSettings({ ...DEFAULTS, wikiFolder: ' notes/wiki/ ' }, privateFile)).toMatchObject({
      ok: true,
      settings: { wikiFolder: 'notes/wiki' }
    })
  })

  it.each(['../x', 'docs/../../x', '/abs', '~/x', 'my wiki', 'docs/./wiki', 'docs//wiki', '/'])(
    'refuses %s with the message, and saves nothing',
    (folder) => {
      expect(checkSettings({ ...DEFAULTS, wikiFolder: folder }, privateFile)).toEqual({
        ok: false,
        errors: { wikiFolder: MESSAGE },
        warnings: {}
      })
    }
  )

  it('saves an empty field as the default', () => {
    for (const folder of ['', '   ']) {
      expect(checkSettings({ ...DEFAULTS, wikiFolder: folder }, privateFile)).toMatchObject({
        ok: true,
        settings: { wikiFolder: 'docs/wiki' }
      })
    }
  })
})

describe('checkSettings: more skills per role (#196)', () => {
  const own = new Map<string, readonly string[]>([
    ['worker', ['grill-me']],
    ['reviewer', []]
  ])
  const check = (roleSkills: Record<string, string[]>) =>
    checkSettings({ ...DEFAULTS, roleSkills }, privateFile, new Map(), own)

  it('keeps a valid list trimmed, each name once, and leaves out a role with none', () => {
    expect(
      check({
        worker: [' ui-components-preference ', 'plugin:skill', 'ui-components-preference', ''],
        reviewer: ['  ', ''],
        researcher: ['a.b_c-1']
      })
    ).toEqual({
      ok: true,
      warnings: {},
      settings: {
        ...DEFAULTS,
        roleSkills: {
          worker: ['ui-components-preference', 'plugin:skill'],
          researcher: ['a.b_c-1']
        }
      }
    })
  })

  it('drops a name the role already lists itself, without a message', () => {
    expect(check({ worker: ['grill-me', 'tdd'] })).toMatchObject({
      ok: true,
      settings: { roleSkills: { worker: ['tdd'] } }
    })
  })

  it('keeps more skills for a role whose file is gone, or that is switched off', () => {
    expect(check({ planner: ['grill-me'] })).toMatchObject({
      ok: true,
      settings: { roleSkills: { planner: ['grill-me'] } }
    })
    expect(
      checkSettings(
        { ...DEFAULTS, rolesOn: { researcher: false }, roleSkills: { researcher: ['tdd'] } },
        privateFile
      )
    ).toMatchObject({ ok: true, settings: { roleSkills: { researcher: ['tdd'] } } })
  })

  it.each(['ui components', '-dash', 'tick`', 'a\nb', 'é'])(
    'refuses %j on the field, in its role, and saves nothing',
    (name) => {
      expect(check({ reviewer: ['tdd'], worker: ['ok', name] })).toEqual({
        ok: false,
        warnings: {},
        errors: { roleSkills: `"${name.trim()}" is not a skill name.` },
        errorRoles: { roleSkills: 'worker' }
      })
    }
  )

  it('refuses a 21st name for a role, but takes 20', () => {
    const names = Array.from({ length: 21 }, (_, i) => `skill-${i + 1}`)
    expect(check({ worker: names })).toEqual({
      ok: false,
      warnings: {},
      errors: { roleSkills: 'At most 20 more skills per role.' },
      errorRoles: { roleSkills: 'worker' }
    })
    // Counted after doubles and the role's own are dropped.
    expect(check({ worker: [...names.slice(0, 20), 'skill-1', 'grill-me'] })).toMatchObject({
      ok: true
    })
  })

  it('refuses a key that is not a role name, with no row to show it in', () => {
    expect(check({ 'Not A Role': ['tdd'] })).toEqual({
      ok: false,
      warnings: {},
      errors: { roleSkills: '"Not A Role" is not a role name.' }
    })
  })
})

describe('checkTokenFile', () => {
  let dir: { path: string; cleanup(): void }
  beforeEach(() => {
    dir = tempFolder('hecaton-token-')
  })
  afterEach(() => dir.cleanup())

  // #460: on Windows a file's mode says nothing about who can read it, so there is no warning.
  it('warns about a token file others can read on macOS, and not on Windows', () => {
    const shared = join(dir.path, 'shared')
    writeFileSync(shared, 'secret')
    chmodSync(shared, 0o644)
    const settings = { ...DEFAULTS, reviewAccount: 'hansi-bot', reviewTokenFile: '/x/token' }
    const check = (platform: NodeJS.Platform) =>
      checkSettings(
        settings,
        // The path typed is a full one on both; the file read is the temporary one.
        () => checkTokenFile(shared, platform),
        new Map(),
        new Map(),
        platform
      )
    expect(check('darwin')).toEqual({
      ok: true,
      settings,
      warnings: {
        reviewTokenFile: 'Other users on this computer can read this file. Run chmod 600 on it.'
      }
    })
    // The path starts with /, which Windows takes as a full path on the drive.
    expect(check('win32')).toEqual({ ok: true, settings, warnings: {} })
  })

  describe('models per role (#39)', () => {
    const files = (): FileCheck => ({ exists: false })

    it('keeps an alias or a full model name for a role, and leaves out a role set to Default', () => {
      const check = checkSettings(
        {
          ...DEFAULTS,
          roleModels: { reviewer: 'opus', worker: ' claude-sonnet-5-5 ', planner: '' }
        },
        files
      )
      expect(check).toMatchObject({
        ok: true,
        settings: { roleModels: { reviewer: 'opus', worker: 'claude-sonnet-5-5' } }
      })
    })

    it('refuses something that is not a model, and says so', () => {
      expect(checkSettings({ ...DEFAULTS, roleModels: { worker: 'Opus 5' } }, files)).toMatchObject(
        {
          ok: false,
          errors: {
            roleModels:
              '"Opus 5" is not a model. Use an alias such as opus, or a full model name such as claude-opus-5-5.'
          }
        }
      )
      expect(
        checkSettings({ ...DEFAULTS, roleModels: { 'Not A Role': 'opus' } }, files)
      ).toMatchObject({
        ok: false,
        errors: { roleModels: '"Not A Role" is not a role name.' }
      })
    })
  })

  describe('the effort per role (#103)', () => {
    const files = privateFile

    it('keeps an effort per role', () => {
      const roleEfforts = { reviewer: 'high', worker: 'low' } as const
      expect(checkSettings({ ...DEFAULTS, roleEfforts }, files)).toMatchObject({
        ok: true,
        settings: { roleEfforts }
      })
    })

    it('refuses a role name that is not one', () => {
      expect(
        checkSettings({ ...DEFAULTS, roleEfforts: { 'Not A Role': 'high' } }, files)
      ).toMatchObject({ ok: false, errors: { roleEfforts: '"Not A Role" is not a role name.' } })
    })
  })
})
