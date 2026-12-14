import { copyFileSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { tempFolder } from '../../../test/helpers/git'
import { ensureExample, EXAMPLE, EXAMPLE_FILE } from './example'
import { loadRoles } from './loader'

let dir: { path: string; cleanup(): void }
let builtIn: string
let yours: string

beforeEach(() => {
  dir = tempFolder('hecaton-example-')
  builtIn = join(dir.path, 'resources', 'roles')
  yours = join(dir.path, 'data', 'roles')
  mkdirSync(builtIn, { recursive: true })
})
afterEach(() => dir.cleanup())

// The examples the app wrote before #194, exactly as it wrote them: the one of
// #103, and from it the one of #39 (no effort) and the one of #34 (no model).
const EARLIER_103 = `---
name: planner
title: Planner
description: Turns an idea into issues, one question at a time.
belongs-to: project
started-by: you
edits-files: false
approval-counts: false
# model: opus
# effort: high
---

This is an example of a role file. It is not loaded, because its name does not
end in .md. To make a role, copy it to a name that ends in .md, such as
planner.md, and change it. The app picks the change up within a few seconds.

The part above, between the --- lines, are the role's facts. Your own roles
must keep belongs-to: project, started-by: you and approval-counts: false.
A name may use lower-case letters, digits and dashes, and may not be "chat"
or the name of a built-in role (worker, reviewer).

A line that starts with # is a note and is skipped. Remove the # before
model: opus to run the role on Opus. The model can be an alias (opus, sonnet,
haiku, fable) or a full model name such as claude-opus-5-5. Without it, the
role runs on your Claude Code default, unless the project's settings choose a
model for it. The same goes for effort: remove the # before effort: high to
run it at high effort. The levels are low, medium, high, xhigh and max.

Everything below the facts is the brief the agent starts with. It can use
these placeholders, filled in when the agent starts:

- {{project}}: the project's name
- {{baseFolder}}: the folder the agent starts in
- {{repos}}: the project's repos and their folders

You are the planner for {{project}}, whose repos are {{repos}}. When someone
describes an idea, ask one question at a time until it is clear, then write it
up as issues. Do not change any files.
`
const EARLIER_39 = EARLIER_103.replace('# effort: high\n', '').replace(
  ' The same goes for effort: remove the # before effort: high to\nrun it at high effort. The levels are low, medium, high, xhigh and max.',
  ''
)
const EARLIER_34 = EARLIER_39.replace('# model: opus\n', '').replace(
  /A line that starts with # is a note.*?model for it\.\n\n/s,
  ''
)

describe('ensureExample', () => {
  it('puts the example in the roles folder, where it is not loaded as a role', async () => {
    await ensureExample(yours)
    const example = readFileSync(join(yours, EXAMPLE_FILE), 'utf8')
    expect(example).toBe(EXAMPLE)
    expect(example).toContain('It is not loaded, because its name does not')
    // Not a role, and not an invalid role file either: it is not listed at all.
    expect(await loadRoles(builtIn, yours)).toEqual({ roles: [], invalid: [] })
  })

  it('keeps an example that is already there', async () => {
    mkdirSync(yours, { recursive: true })
    writeFileSync(join(yours, EXAMPLE_FILE), 'my notes')
    await ensureExample(yours)
    expect(readFileSync(join(yours, EXAMPLE_FILE), 'utf8')).toBe('my notes')
  })

  it.each([
    ['#34', EARLIER_34],
    ['#39', EARLIER_39],
    ['#103', EARLIER_103]
  ])("replaces the app's earlier example of %s when it is unchanged", async (_issue, earlier) => {
    mkdirSync(yours, { recursive: true })
    writeFileSync(join(yours, EXAMPLE_FILE), earlier)
    await ensureExample(yours)
    expect(readFileSync(join(yours, EXAMPLE_FILE), 'utf8')).toBe(EXAMPLE)
  })

  it("keeps the app's earlier example once you have changed it", async () => {
    mkdirSync(yours, { recursive: true })
    const changed = EARLIER_103.replace('title: Planner', 'title: My planner')
    writeFileSync(join(yours, EXAMPLE_FILE), changed)
    await ensureExample(yours)
    expect(readFileSync(join(yours, EXAMPLE_FILE), 'utf8')).toBe(changed)
  })

  it('has neither retired fact, and is not called planner', () => {
    expect(EXAMPLE).not.toMatch(/belongs-to|started-by/)
    expect(EXAMPLE).not.toMatch(/^name: planner$/m)
  })

  it('is a valid role of yours once copied to a name that ends in .md', async () => {
    await ensureExample(yours)
    copyFileSync(join(yours, EXAMPLE_FILE), join(yours, 'researcher.md'))
    const { roles, invalid } = await loadRoles(builtIn, yours)
    expect(invalid).toEqual([])
    expect(roles).toMatchObject([
      { name: 'researcher', title: 'Researcher', step: null, source: 'yours' }
    ])
  })
})
