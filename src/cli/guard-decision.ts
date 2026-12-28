// Whether an edit a team's agent is about to make stays in its team's
// checkout (#300): the guard's decision. Pure: links are resolved by the
// function it is given, so every rule is unit tested. Messages say what to
// do, because an agent reads them.

import nodePath, { isAbsolute, type PlatformPath } from 'node:path'

/** The real path of a file or folder that exists, with its links resolved, or null when there is none. */
export type RealPath = (path: string) => string | null

/** The folders an agent of a team may edit in, as given: they are resolved too. */
export interface GuardFolders {
  /** The team's checkout, or null for a team with none, such as a planner clarifying an issue (#206). */
  checkout: string | null
  /** The temp folders: the session's own, `$TMPDIR`, and `/tmp`. */
  temp: readonly string[]
  /** Claude Code's own folder, `~/.claude`, where its memory is. */
  claude: string
}

/** The file a tool call edits, from what Claude Code passes a PreToolUse hook. */
export interface Edit {
  /** The path as the tool was given it. */
  path: string
  /** The session's folder, which a relative path is read from. */
  cwd: string
}

export type GuardDecision = { allowed: true } | { allowed: false; path: string; reason: string }

/**
 * The file a tool call of Edit, Write or NotebookEdit edits, from the JSON
 * Claude Code passes the hook on standard input: `tool_input.file_path`, or
 * `tool_input.notebook_path` for a notebook, and `cwd`. A message when it
 * has none.
 */
export function editOf(input: unknown): Edit | { error: string } {
  const call = (input ?? {}) as { cwd?: unknown; tool_input?: unknown }
  const tool = (call.tool_input ?? {}) as { file_path?: unknown; notebook_path?: unknown }
  const path = typeof tool.file_path === 'string' ? tool.file_path : tool.notebook_path
  if (typeof path !== 'string' || path === '') {
    return { error: 'The tool call names no file_path or notebook_path.' }
  }
  if (typeof call.cwd !== 'string' || !isAbsolute(call.cwd)) {
    return { error: 'The tool call has no absolute cwd.' }
  }
  return { path, cwd: call.cwd }
}

/**
 * A path with `..` and links resolved as the system would: part by part from
 * the root, each part that exists replaced by its real path, so a `..` after
 * a link leaves the folder the link points to. From the first part that does
 * not exist, the rest is read as written. A relative path is read from `cwd`.
 * `paths` are the system's path functions, `node:path`: on Windows the root
 * is the drive, such as `C:\`, and a part ends at `\` or `/` (#563). A test
 * passes `win32` or `posix`.
 */
export function resolvedPath(
  path: string,
  cwd: string,
  realPath: RealPath,
  paths: PlatformPath = nodePath
): string {
  const full = paths.isAbsolute(path) ? path : `${cwd}${paths.sep}${path}`
  const root = paths.parse(full).root
  // Windows takes / as well as its own \; on macOS and Linux both are /.
  const parts = full
    .slice(root.length)
    .split(paths.sep)
    .flatMap((part) => part.split('/'))
  let resolved = root
  for (let index = 0; index < parts.length; index++) {
    const part = parts[index] ?? ''
    if (part === '' || part === '.') continue
    if (part === '..') {
      resolved = paths.dirname(resolved)
      continue
    }
    const next = paths.join(resolved, part)
    const real = realPath(next)
    if (real === null) return paths.resolve(next, ...parts.slice(index + 1))
    resolved = real
  }
  return resolved
}

/** Whether `path` is `folder` or inside it. Both are resolved. */
function isInside(path: string, folder: string, paths: PlatformPath): boolean {
  const rest = paths.relative(folder, path)
  return (
    rest === '' || (rest !== '..' && !rest.startsWith(`..${paths.sep}`) && !paths.isAbsolute(rest))
  )
}

/**
 * Whether a team's agent may make this edit: allowed inside the team's
 * checkout, the temp folders and Claude Code's own folder, each compared
 * after `..` and links are resolved; refused anywhere else, with the reason
 * the agent is told and the path, resolved, that the timeline shows. A team
 * with no checkout may edit only in the temp folders and Claude Code's own.
 */
export function guardDecision(
  edit: Edit,
  folders: GuardFolders,
  realPath: RealPath,
  paths: PlatformPath = nodePath
): GuardDecision {
  const path = resolvedPath(edit.path, edit.cwd, realPath, paths)
  const allowed = [
    ...(folders.checkout === null ? [] : [folders.checkout]),
    ...folders.temp,
    folders.claude
  ]
  if (allowed.some((folder) => isInside(path, resolvedPath(folder, '/', realPath, paths), paths))) {
    return { allowed: true }
  }
  return { allowed: false, path, reason: refusal(path, folders.checkout) }
}

/** What the agent is told when an edit is refused (#300). */
export function refusal(path: string, checkout: string | null): string {
  if (checkout === null) {
    return "Hecaton keeps this team's agents from editing files: this team has no checkout."
  }
  return `Hecaton keeps this team's agents in their checkout. ${path} is outside ${checkout}. Edit only inside ${checkout}, or ask a question if the change belongs elsewhere.`
}
