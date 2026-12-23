import { mkdirSync, readdirSync, readFileSync, readlinkSync, writeFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { describe, expect, it } from 'vitest'
import { tempFolder } from '../../../test/helpers/git'
import { appProtocolIn, shippedSkill } from '../../../test/helpers/skills'
import { loadRoles } from './loader'
import {
  missingShippedSkills,
  readShippedSkills,
  REPO_PLUGIN,
  repoSkillsPluginDir,
  roleStartOptions,
  SHIPPED_PREFIX,
  shippedSkillName,
  shippedSkillProblem,
  writeRepoSkillsPlugin
} from './skills'

const SKILLS = resolve(__dirname, '..', '..', '..', 'resources', 'skills')
const ROLES = resolve(__dirname, '..', '..', '..', 'resources', 'roles')

describe("which of a role's skills are the app's own (#202)", () => {
  it('reads hecaton:<name> as a shipped skill, and any other name as one of yours', () => {
    expect(shippedSkillName('hecaton:skill-check')).toBe('skill-check')
    expect(shippedSkillName('grill-me')).toBeNull()
    // Another plugin's skill is yours, as before.
    expect(shippedSkillName('plugin:review')).toBeNull()
    expect(shippedSkillName('Hecaton:skill-check')).toBeNull()
  })

  it('finds the shipped skills a role names that the app does not ship, and only those', () => {
    const shipped = new Set(['skill-check'])
    expect(
      missingShippedSkills(
        ['grill-me', 'hecaton:skill-check', 'hecaton:skil-check', 'plugin:x', 'hecaton:review'],
        shipped
      )
    ).toEqual(['hecaton:skil-check', 'hecaton:review'])
    expect(missingShippedSkills(['grill-me', 'hecaton:skill-check'], shipped)).toEqual([])
  })

  it('says which shipped skills are missing and which the app has', () => {
    const shipped = new Set(['skill-check', 'review'])
    expect(shippedSkillProblem(['hecaton:skill-check'], shipped)).toBeNull()
    expect(shippedSkillProblem(['hecaton:skil-check'], shipped)).toBe(
      '"hecaton:skil-check" is not a skill that ships with the app. The app\'s skills are: hecaton:review, hecaton:skill-check.'
    )
    expect(shippedSkillProblem(['hecaton:a', 'hecaton:b'], new Set())).toBe(
      '"hecaton:a", "hecaton:b" are not skills that ship with the app. The app ships no skills.'
    )
  })
})

describe('readShippedSkills', () => {
  it('lists each folder with a SKILL.md, and not the plugin manifest or a folder without one', async () => {
    const dir = tempFolder('hecaton-skills-')
    try {
      mkdirSync(join(dir.path, '.claude-plugin'))
      writeFileSync(join(dir.path, '.claude-plugin', 'plugin.json'), '{"name":"hecaton"}')
      mkdirSync(join(dir.path, 'skill-check'))
      writeFileSync(join(dir.path, 'skill-check', 'SKILL.md'), '---\nname: skill-check\n---\n')
      mkdirSync(join(dir.path, 'notes'))
      writeFileSync(join(dir.path, 'README.md'), 'not a skill')
      expect(await readShippedSkills(dir.path)).toEqual(new Set(['skill-check']))
      expect(await readShippedSkills(join(dir.path, 'gone'))).toEqual(new Set())
    } finally {
      dir.cleanup()
    }
  })
})

describe('roleStartOptions', () => {
  it("gives a role its brief and the app's skills, with a model and effort only when chosen", () => {
    expect(
      roleStartOptions({
        briefFile: '/data/briefs/w.md',
        skillsDir: '/app/resources/skills',
        model: 'opus',
        effort: 'high'
      })
    ).toEqual({
      briefFile: '/data/briefs/w.md',
      skillsDir: '/app/resources/skills',
      model: 'opus',
      effort: 'high'
    })
    expect(
      roleStartOptions({
        briefFile: '/data/briefs/w.md',
        skillsDir: '/app/resources/skills',
        model: null,
        effort: null
      })
    ).toEqual({ briefFile: '/data/briefs/w.md', skillsDir: '/app/resources/skills' })
    expect(roleStartOptions({ briefFile: '/data/briefs/w.md', skillsDir: undefined })).toEqual({
      briefFile: '/data/briefs/w.md'
    })
  })

  it("gives a project role its repo's own skills, next to the app's, and no other role any (#538)", () => {
    expect(
      roleStartOptions({
        briefFile: '/data/briefs/g.md',
        skillsDir: '/app/resources/skills',
        repoSkillsDir: '/data/briefs/g.skills'
      })
    ).toEqual({
      briefFile: '/data/briefs/g.md',
      skillsDir: '/app/resources/skills',
      repoSkillsDir: '/data/briefs/g.skills'
    })
    expect(
      roleStartOptions({
        briefFile: '/data/briefs/w.md',
        skillsDir: '/app/resources/skills',
        repoSkillsDir: null
      })
    ).toEqual({ briefFile: '/data/briefs/w.md', skillsDir: '/app/resources/skills' })
  })
})

describe('writeRepoSkillsPlugin (#538)', () => {
  /** A repo with one skill of its own, and other things in its .claude a plugin folder would load. */
  function repoWithSkills() {
    const folder = tempFolder('hecaton-repo-skills-')
    const repo = join(folder.path, 'godot')
    mkdirSync(join(repo, '.claude', 'skills', 'game-dev'), { recursive: true })
    writeFileSync(join(repo, '.claude', 'skills', 'game-dev', 'SKILL.md'), '# Game dev\n')
    mkdirSync(join(repo, '.claude', 'hooks'))
    writeFileSync(join(repo, '.claude', 'hooks', 'hooks.json'), '{}\n')
    const briefFile = join(folder.path, 'data', 'briefs', 'game', 'hecaton-game-game-dev-1.md')
    return { folder, repo, briefFile }
  }

  it("writes a plugin next to the brief that holds only a link to the repo's skills folder", async () => {
    const { folder, repo, briefFile } = repoWithSkills()
    try {
      const dir = await writeRepoSkillsPlugin(briefFile, repo)
      expect(dir).toBe(
        join(folder.path, 'data', 'briefs', 'game', 'hecaton-game-game-dev-1.skills')
      )
      expect(dir).toBe(repoSkillsPluginDir(briefFile))
      expect(
        JSON.parse(readFileSync(join(dir ?? '', '.claude-plugin', 'plugin.json'), 'utf8'))
      ).toEqual({ name: REPO_PLUGIN, skills: './skills' })
      expect(readlinkSync(join(dir ?? '', 'skills'))).toBe(join(repo, '.claude', 'skills'))
      // Through the link, the repo's skills as they are; and nothing else of its .claude.
      expect(readFileSync(join(dir ?? '', 'skills', 'game-dev', 'SKILL.md'), 'utf8')).toBe(
        '# Game dev\n'
      )
      expect(readdirSync(dir ?? '').sort()).toEqual(['.claude-plugin', 'skills'])

      // Written again at the next start, as it is.
      expect(await writeRepoSkillsPlugin(briefFile, repo)).toBe(dir)
      expect(readlinkSync(join(dir ?? '', 'skills'))).toBe(join(repo, '.claude', 'skills'))
    } finally {
      folder.cleanup()
    }
  })

  it('writes nothing for no repo, and for a repo with no skills folder', async () => {
    const { folder, repo, briefFile } = repoWithSkills()
    try {
      expect(await writeRepoSkillsPlugin(briefFile, null)).toBeNull()
      expect(await writeRepoSkillsPlugin(briefFile, join(folder.path, 'assets'))).toBeNull()
      expect(await writeRepoSkillsPlugin(briefFile, repo, async () => false)).toBeNull()
      expect(readdirSync(folder.path)).toEqual(['godot'])
    } finally {
      folder.cleanup()
    }
  })
})

describe('the skills in resources/skills/', () => {
  it('are one plugin named hecaton, so a skill is hecaton:<folder> inside a session', () => {
    const manifest = JSON.parse(
      readFileSync(join(SKILLS, '.claude-plugin', 'plugin.json'), 'utf8')
    ) as { name: string; skills: string }
    expect(`${manifest.name}:`).toBe(SHIPPED_PREFIX)
    // The skills are the folders next to the manifest, not in a skills/ folder of their own.
    expect(manifest.skills).toBe('./')
  })

  it('each have a SKILL.md whose name is its folder', async () => {
    const names = await readShippedSkills(SKILLS)
    expect(names.has('skill-check')).toBe(true)
    const folders = readdirSync(SKILLS, { withFileTypes: true }).filter(
      (entry) => entry.isDirectory() && !entry.name.startsWith('.')
    )
    expect(new Set(folders.map((entry) => entry.name))).toEqual(names)
    for (const name of names) {
      const text = readFileSync(join(SKILLS, name, 'SKILL.md'), 'utf8')
      expect(/^---\n(?:.*\n)*?name: (.+)\n/.exec(text)?.[1]).toBe(name)
      expect(text).toMatch(/\ndescription: .+\n/)
    }
  })

  it('include the proof skill, whose answer is in its text and not in its description', () => {
    const { facts, body } = shippedSkill('skill-check')
    expect(body).toContain('Hecaton skills are loaded.')
    expect(facts).not.toContain('are loaded')
  })

  it('leave the built-in roles valid, and no built-in role names the proof skill', async () => {
    const { roles, invalid } = await loadRoles(ROLES, '/nonexistent', SKILLS)
    expect(invalid).toEqual([])
    for (const role of roles) expect(role.skills).not.toContain('hecaton:skill-check')
  })

  // #203: the worker's craft. It is loaded into every worker session, so it is
  // kept short, and it would work in a repo that has never heard of Hecaton.
  it('include the implementing skill, which the worker names and which knows nothing of the app', async () => {
    const { roles } = await loadRoles(ROLES, '/nonexistent', SKILLS)
    expect(roles.find((role) => role.name === 'worker')?.skills).toEqual(['hecaton:implementing'])

    const { text, facts, body } = shippedSkill('implementing')
    expect(facts).toMatch(/^name: implementing$/m)
    expect(facts).toMatch(/^description: .*\S.*$/m)
    expect(text.trimEnd().split('\n').length).toBeLessThan(100)
    // No placeholder: a skill is not filled in, so one would reach the session as it is.
    expect(appProtocolIn(text)).toEqual([])
    // No other role or the app by name.
    expect(text).not.toMatch(/hecaton/i)
    expect(body).not.toMatch(/\b(worker|reviewer|librarian|planner|taskmaster)\b/i)
  })

  // #236: the worker and the reviewer hold the same rule for duplication.
  it.each(['implementing', 'reviewing'])(
    'include the rule of three in the %s skill, with a third copy filed as tech-debt',
    (name) => {
      const text = readFileSync(join(SKILLS, name, 'SKILL.md'), 'utf8')
      // Line breaks do not count: the rules are wrapped to fit the file.
      const flat = text.replace(/\s+/g, ' ')
      expect(flat).toMatch(/rule of three/i)
      // What counts as a copy, and what only looks like one.
      expect(flat).toContain('the same logic for the same reason')
      expect(flat).toContain('would change together')
      expect(flat).toContain('Code that only looks alike, but would change for different reasons,')
      // Two copies are fine, the third is filed.
      expect(flat).toMatch(/Two copies are fine/)
      expect(flat).toContain('labelled `tech-debt`')
      expect(flat).toMatch(/create the label if the repo has none/i)
      // What the filed issue holds.
      expect(flat).toContain('every copy as `path:line`')
      expect(flat).toContain('a natural extension of a helper the project has')
      expect(flat).toContain('why that leaves less code to read')
      expect(flat).toContain(
        'No god functions: copies that only a helper with flags, modes or a branch per caller could share are not the same logic.'
      )
    }
  )
})
