// The exact report command line an agent is given in its brief, the
// request command line a role at the lead step is given with it (#208), and
// the status command line a team's brief may use (#210), the status line
// command every session gets (#28) and the command a chat names itself with
// (#144), with the tool rules that let a session run them, and read its
// team's messages (#209), with no permission prompt. And the guard that keeps
// a team's agents in their checkout (#300).

import { posixPath } from '../platform/full-paths'

export type ReportRuntime =
  /** Development: plain `node` runs the built script. */
  | { kind: 'node'; script: string }
  /** A packaged app: the app's own Electron binary in Node mode runs it. */
  | { kind: 'electron'; executable: string; script: string }

export interface ReportIdentity {
  log: string
  agent: string
  role: string
  token: string
}

/**
 * The command line, for a shell, with everything but the event type and its
 * flags filled in. The agent adds those anywhere after the script, for example
 * `<command> pr-opened --pr 12 --sha abc1234`. Paths are quoted, since the
 * app's data folder has a space in it on macOS.
 */
export function reportCommandLine(runtime: ReportRuntime, identity: ReportIdentity): string {
  return [reportProgram(runtime), identityFlags(identity)].join(' ')
}

/** The four flags the report and request commands share, for a shell. */
function identityFlags(identity: ReportIdentity): string {
  return [
    '--log',
    quote(identity.log),
    '--agent',
    quote(identity.agent),
    '--role',
    quote(identity.role),
    '--token',
    quote(identity.token)
  ].join(' ')
}

/** The program part of the command line: what runs the report script. */
export function reportProgram(runtime: ReportRuntime): string {
  return cliProgram(runtime, runtime.script)
}

function cliProgram(runtime: ReportRuntime, script: string): string {
  return runtime.kind === 'node'
    ? `node ${quote(script)}`
    : `ELECTRON_RUN_AS_NODE=1 ${quote(runtime.executable)} ${quote(script)}`
}

/**
 * What runs `script`, a script in the report script's folder, the same way.
 * Only the file name is replaced, so the folder is written as in the report
 * command, with the same separators (#582).
 */
function siblingProgram(runtime: ReportRuntime, script: string): string {
  return cliProgram(runtime, runtime.script.replace(/[^\\/]+$/, script))
}

/** The tool rule that lets a session run `program`, with any arguments. */
function allowRule(program: string): string {
  return `Bash(${program} *)`
}

/**
 * The status line command every session is given (#28): the statusline
 * script next to the report script, run the same way, writing the rate limit
 * snapshots to `dir`.
 */
export function statusLineCommandLine(runtime: ReportRuntime, dir: string): string {
  return [siblingProgram(runtime, 'statusline.cjs'), '--dir', quote(dir)].join(' ')
}

/**
 * The command a chat names itself with (#144): the chat-name script next to
 * the report script, run the same way, writing to the chat's own name file.
 * The chat adds the name at the end, in quotes.
 */
export function chatNameCommandLine(runtime: ReportRuntime, file: string): string {
  return [siblingProgram(runtime, 'chat-name.cjs'), '--file', quote(file)].join(' ')
}

/**
 * The tool rule that lets a chat run the chat-name command without a
 * permission prompt, whatever its permission mode (see
 * docs/wiki/claude-code-permissions.md).
 */
export function chatNameAllowRule(runtime: ReportRuntime): string {
  return allowRule(siblingProgram(runtime, 'chat-name.cjs'))
}

/**
 * The tool rule that lets a session run the report command without a
 * permission prompt, whatever its permission mode (see
 * docs/wiki/claude-code-permissions.md).
 */
export function reportAllowRule(runtime: ReportRuntime): string {
  return allowRule(reportProgram(runtime))
}

/**
 * The request command line (#208): the request script next to the report
 * script, run the same way, with the same four flags and token as the
 * agent's report command. The agent adds the request and its step, for
 * example `<command> skip-step --step before`.
 */
export function requestCommandLine(runtime: ReportRuntime, identity: ReportIdentity): string {
  return [siblingProgram(runtime, 'request.cjs'), identityFlags(identity)].join(' ')
}

/**
 * The tool rule that lets a role at the lead step run the request command
 * without a permission prompt (#208), as `reportAllowRule` does for reports.
 */
export function requestAllowRule(runtime: ReportRuntime): string {
  return allowRule(siblingProgram(runtime, 'request.cjs'))
}

/**
 * The tool rule that lets a team's agent read the files in a folder without
 * a permission prompt (#209): its messages folder, which is outside the
 * folders it works in. `//` starts an absolute path in a rule (see
 * docs/wiki/claude-code-permissions.md), which a rule writes in POSIX form:
 * on Windows `C:\Users\you` as `/c/Users/you` (#460).
 */
export function folderReadRule(
  folder: string,
  platform: NodeJS.Platform = process.platform
): string {
  const path = posixPath(folder, platform)
  if (path === null) throw new Error(`Not an absolute folder: ${folder}`)
  return `Read(/${path}/**)`
}

/**
 * The status command line (#210): the status script next to the report
 * script, run the same way, with the team's status file. It has no token: it
 * only reads. The script is `status.cjs`, which is not `statusline.cjs`, the
 * status line command of every session.
 */
export function teamStatusCommandLine(runtime: ReportRuntime, file: string): string {
  return [siblingProgram(runtime, 'status.cjs'), '--file', quote(file)].join(' ')
}

/**
 * The tool rule that lets a session whose brief has the status command run
 * it without a permission prompt (#210), as `reportAllowRule` does for reports.
 */
export function teamStatusAllowRule(runtime: ReportRuntime): string {
  return allowRule(siblingProgram(runtime, 'status.cjs'))
}

/**
 * The guard's command line (#300): the guard script next to the report
 * script, run the same way, with the team's event log, the agent and the
 * team's checkout, which a team with none leaves out. Claude Code runs it,
 * through a shell, before each Edit, Write and NotebookEdit of the agent, so
 * it needs no allow rule.
 */
export function guardCommandLine(
  runtime: ReportRuntime,
  guard: { log: string; agent: string; checkout: string | null }
): string {
  return [
    siblingProgram(runtime, 'guard.cjs'),
    '--log',
    quote(guard.log),
    '--agent',
    quote(guard.agent),
    ...(guard.checkout === null ? [] : ['--checkout', quote(guard.checkout)])
  ].join(' ')
}

/** Quotes a value for a POSIX shell: single quotes, with any single quote escaped. */
export function quote(value: string): string {
  if (/^[A-Za-z0-9_@%+=:,./-]+$/.test(value)) return value
  return `'${value.replace(/'/g, `'\\''`)}'`
}
