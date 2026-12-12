// The example in the roles folder (#34). Its name does not end in `.md`, so
// it is never loaded as a role: it only shows the format.

import { access } from 'node:fs/promises'
import { join } from 'node:path'
import { writePrivateFile } from '../platform/files'

export const EXAMPLE_FILE = 'example.md.txt'

const EXAMPLE = `---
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

/** Puts the example in the roles folder when it is not there. */
export async function ensureExample(rolesDir: string): Promise<void> {
  const file = join(rolesDir, EXAMPLE_FILE)
  const exists = await access(file).then(
    () => true,
    () => false
  )
  if (!exists) await writePrivateFile(file, EXAMPLE)
}
