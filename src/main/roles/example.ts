// The example in the roles folder (#34). Its name does not end in `.md`, so
// it is never loaded as a role: it only shows the format.

import { createHash } from 'node:crypto'
import { readFile } from 'node:fs/promises'
import { join } from 'node:path'
import { writePrivateFile } from '../platform/files'

export const EXAMPLE_FILE = 'example.md.txt'

export const EXAMPLE = `---
name: researcher
title: Researcher
description: Looks something up and reports what it found.
edits-files: false
approval-counts: false
# model: opus
# effort: high
---

This is an example of a role file. It is not loaded, because its name does not
end in .md. To make a role, copy it to a name that ends in .md, such as
researcher.md, and change it. The app picks the change up within a few seconds.

The lines between the two --- lines are the role's facts. A built-in role
names the step of an issue's path it works at, such as step: build for the
worker. Your own roles cannot have a step yet: they start from the agent bar.
They must keep approval-counts: false. A name may use lower-case letters,
digits and dashes, and may not be "chat", "talk" or the name of a built-in
role, such as worker or reviewer.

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

You are the researcher for {{project}}, whose repos are {{repos}}. When someone
asks you something, look it up in the code and the docs, then report what you
found and where you found it. Do not change any files.
`

/**
 * The SHA-256 of each example the app wrote before this one (#34, #39, #103).
 * They teach facts that are retired (#194), so one still there unchanged is
 * replaced. A file you changed has another hash and is kept.
 */
const EARLIER_EXAMPLES: ReadonlySet<string> = new Set([
  'c68aef136e4fb45b60e98c857e1b003462733ff50f9efec3245b707c91c550d2',
  '7153d806f95d15a0013e849df14b4842399078880c8c3a38bc89db97d910f996',
  '50c42629ab39fe1ce3e06e58048deb965f8f7aa0b19b8dcfe11930911694424b'
])

/**
 * Puts the example in the roles folder when it is not there, or when the app's
 * earlier example is there unchanged. Any other file there is kept.
 */
export async function ensureExample(rolesDir: string): Promise<void> {
  const file = join(rolesDir, EXAMPLE_FILE)
  // Null when there is no file; undefined when there is one that cannot be read, which is kept.
  const present = await readFile(file, 'utf8').catch((error: NodeJS.ErrnoException) =>
    error.code === 'ENOENT' ? null : undefined
  )
  if (present === null || (present !== undefined && EARLIER_EXAMPLES.has(sha256(present)))) {
    await writePrivateFile(file, EXAMPLE)
  }
}

function sha256(text: string): string {
  return createHash('sha256').update(text).digest('hex')
}
