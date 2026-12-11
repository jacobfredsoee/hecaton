// The exact report command line an agent is given in its brief.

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
  return [
    reportProgram(runtime),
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
  return runtime.kind === 'node'
    ? `node ${quote(runtime.script)}`
    : `ELECTRON_RUN_AS_NODE=1 ${quote(runtime.executable)} ${quote(runtime.script)}`
}

/**
 * The tool rule that lets a session run the report command without a
 * permission prompt, whatever its permission mode (design section 4).
 */
export function reportAllowRule(runtime: ReportRuntime): string {
  return `Bash(${reportProgram(runtime)} *)`
}

/** Quotes a value for a POSIX shell: single quotes, with any single quote escaped. */
export function quote(value: string): string {
  if (/^[A-Za-z0-9_@%+=:,./-]+$/.test(value)) return value
  return `'${value.replace(/'/g, `'\\''`)}'`
}
