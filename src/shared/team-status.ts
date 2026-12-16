// A team's status file and how the status command prints it (#210,
// docs/wiki/status-command.md, and design section 12). The app writes the file from what the window shows for
// the team; the command reads it, checks it and prints it as plain text. Pure,
// so the command bundles it and every rule is unit tested without Electron.

import type { GateName, PairStatus, TimelineEntry } from './pairs'

/**
 * The version of the status file's shape. A reader refuses any other. 2: the
 * open questions, each with where it stands, in place of one question (#213).
 */
export const TEAM_STATUS_VERSION = 2

/** The status file's name in the team's folder, `teams/<project>/<pair>/`. */
export const TEAM_STATUS_FILE = 'status.json'

/** How many of the latest events the command prints without `--all`. */
export const STATUS_EVENTS = 40

/** How old a running team's file may be before the command says the app may not be running. */
export const STATUS_OLD_MS = 2 * 60_000

/** What a team's status file holds: what the window shows for the team, in its own words. */
export interface TeamStatus {
  version: typeof TEAM_STATUS_VERSION
  /** When the app wrote it, in milliseconds. */
  writtenAt: number
  issue: { key: string; title: string }
  team: {
    id: string
    status: PairStatus
    /** Where it stands, as the strip says it: `in review`, `approved, waiting for checks`. */
    standing: string
    /** Its round of requested changes; null for a team with no review step (#198). */
    round: { current: number; max: number } | null
  }
  /** Each agent with its role, its role's step and its badge. */
  agents: { id: string; role: string; step: string | null; state: string }[]
  /**
   * Every open question, the oldest first (#213): the agent that asked it,
   * so the lead knows whom to answer, its text, and where it stands, as the
   * Questions list says it: `with the taskmaster`, `passed to you`.
   */
  questions: { agent: string; text: string; state: string }[]
  /** What the reconciler found needs you about the team, as the strip says it. */
  attention: string | null
  /** Set while the team is stuck (#88): what holds it, and since when nobody acted, in milliseconds. */
  stuck: { label: string; reason: string; since: number } | null
  /** Its pull request, once one is reported. */
  pullRequest: {
    number: number
    url: string
    /** Null until read, and while the project has its Checks gate off (#197). */
    checks: 'passed' | 'failed' | 'running' | 'none' | 'unknown' | null
    conflicts: 'none' | 'conflicting' | 'unknown' | null
  } | null
  /** The merge gates the project has on, in order (#197); null until they are read. */
  gates: { name: GateName; label: string; open: boolean; reason: string }[] | null
  /** What else holds the merge back: the after step (#217). */
  hold: { label: string; reason: string } | null
  /** The timeline, oldest first. */
  events: TimelineEntry[]
}

const STATUSES: Record<PairStatus, true> = {
  queued: true,
  starting: true,
  running: true,
  failed: true,
  stopped: true,
  merged: true,
  done: true
}
const GATES: Record<GateName, true> = {
  approved: true,
  checks: true,
  conflicts: true,
  blockers: true,
  'main-healthy': true
}
const CHECKS = ['passed', 'failed', 'running', 'none', 'unknown'] as const
const CONFLICTS = ['none', 'conflicting', 'unknown'] as const

type Fields = Record<string, unknown>

function isObject(value: unknown): value is Fields {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}
const isString = (value: unknown): value is string => typeof value === 'string'
const isNumber = (value: unknown): value is number =>
  typeof value === 'number' && Number.isFinite(value)
const orNull = <T>(value: unknown, check: (value: unknown) => value is T): value is T | null =>
  value === null || check(value)
const oneOf =
  <T extends string>(values: readonly T[]) =>
  (value: unknown): value is T =>
    values.includes(value as T)
const listOf = <T>(value: unknown, check: (item: unknown) => item is T): value is T[] =>
  Array.isArray(value) && value.every(check)
const shaped =
  <T>(fields: Record<string, (value: unknown) => boolean>) =>
  (value: unknown): value is T =>
    isObject(value) && Object.entries(fields).every(([name, check]) => check(value[name]))

const isRound = shaped<{ current: number; max: number }>({ current: isNumber, max: isNumber })
const isAgent = shaped<TeamStatus['agents'][number]>({
  id: isString,
  role: isString,
  step: (value) => orNull(value, isString),
  state: isString
})
const isQuestion = shaped<TeamStatus['questions'][number]>({
  agent: isString,
  text: isString,
  state: isString
})
const isStuck = shaped<NonNullable<TeamStatus['stuck']>>({
  label: isString,
  reason: isString,
  since: isNumber
})
const isPullRequest = shaped<NonNullable<TeamStatus['pullRequest']>>({
  number: isNumber,
  url: isString,
  checks: (value) => orNull(value, oneOf(CHECKS)),
  conflicts: (value) => orNull(value, oneOf(CONFLICTS))
})
const isGate = shaped<NonNullable<TeamStatus['gates']>[number]>({
  name: (value) => isString(value) && Object.hasOwn(GATES, value),
  label: isString,
  open: (value) => typeof value === 'boolean',
  reason: isString
})
const isGates = (value: unknown): value is NonNullable<TeamStatus['gates']> => listOf(value, isGate)
const isHold = shaped<NonNullable<TeamStatus['hold']>>({ label: isString, reason: isString })
const isEvent = shaped<TimelineEntry>({
  time: isString,
  agent: (value) => orNull(value, isString),
  text: isString
})

/** Reads a status file's JSON: the status, or null when it is not one of this version. */
export function parseTeamStatus(value: unknown): TeamStatus | null {
  const valid =
    isObject(value) &&
    value['version'] === TEAM_STATUS_VERSION &&
    isNumber(value['writtenAt']) &&
    shaped({ key: isString, title: isString })(value['issue']) &&
    shaped({
      id: isString,
      status: (status) => isString(status) && Object.hasOwn(STATUSES, status),
      standing: isString,
      round: (round) => orNull(round, isRound)
    })(value['team']) &&
    listOf(value['agents'], isAgent) &&
    listOf(value['questions'], isQuestion) &&
    orNull(value['attention'], isString) &&
    orNull(value['stuck'], isStuck) &&
    orNull(value['pullRequest'], isPullRequest) &&
    orNull(value['gates'], isGates) &&
    orNull(value['hold'], isHold) &&
    listOf(value['events'], isEvent)
  return valid ? (value as unknown as TeamStatus) : null
}

/**
 * Whether a team with this status still runs, as its status file sees it:
 * from its start until it is cleaned up after its merge. Its file is kept up
 * to date meanwhile; once it has ended, the last one stays.
 */
export function statusRuns(status: PairStatus): boolean {
  return status === 'starting' || status === 'running' || status === 'merged'
}

/**
 * A text from GitHub or from an agent, such as the issue's title or a
 * question, as one line: control characters and line breaks become spaces,
 * so it can neither break the layout nor reach the terminal as a command.
 */
export function oneLine(text: string): string {
  return text.replace(/[\p{Cc}\p{Zl}\p{Zp}]+/gu, ' ').trim()
}

const two = (n: number): string => String(n).padStart(2, '0')

/** A time of day, `10:32:05`, in the local time zone. */
function clock(date: Date): string {
  return `${two(date.getHours())}:${two(date.getMinutes())}:${two(date.getSeconds())}`
}

/** A date and time, `2026-12-14 10:32:05`, in the local time zone. */
function dateTime(ms: number): string {
  const date = new Date(ms)
  return `${date.getFullYear()}-${two(date.getMonth() + 1)}-${two(date.getDate())} ${clock(date)}`
}

/** An event's time of day, or dashes when it is not a time. */
function eventClock(time: string): string {
  const date = new Date(time)
  return Number.isNaN(date.getTime()) ? '--:--:--' : clock(date)
}

/** How long ago, in words: `just now`, `4 seconds ago`, `1 minute ago`, `3 hours ago`, `2 days ago`. */
export function ago(ms: number): string {
  const seconds = Math.floor(ms / 1000)
  if (seconds < 1) return 'just now'
  const [count, unit] =
    seconds < 60
      ? [seconds, 'second']
      : seconds < 3600
        ? [Math.floor(seconds / 60), 'minute']
        : seconds < 48 * 3600
          ? [Math.floor(seconds / 3600), 'hour']
          : [Math.floor(seconds / 86_400), 'day']
  return `${count} ${unit}${count === 1 ? '' : 's'} ago`
}

/** Rows of words in columns, each column as wide as its widest word and two spaces. */
function columns(rows: string[][]): string[] {
  const widths = rows[0]?.map((_, index) => Math.max(...rows.map((row) => row[index]?.length ?? 0)))
  return rows.map((row) =>
    row
      .map((word, index) =>
        index === row.length - 1 ? word : word.padEnd((widths?.[index] ?? 0) + 2)
      )
      .join('')
  )
}

function capitalized(text: string): string {
  return text.charAt(0).toUpperCase() + text.slice(1)
}

/** `Team pair-7: running. In review, round 1 of 3.` */
function teamLine(team: TeamStatus['team']): string {
  const round = team.round ? `, round ${team.round.current} of ${team.round.max}` : ''
  const standing = oneLine(team.standing)
  const where = standing === team.status ? '' : ` ${capitalized(standing)}${round}.`
  return `Team ${oneLine(team.id)}: ${team.status}.${where}`
}

function needsYou(status: TeamStatus): string {
  const stuck = status.stuck
    ? `Stuck: nobody has acted on it since ${clock(new Date(status.stuck.since))}. ${oneLine(status.stuck.label)}: ${oneLine(status.stuck.reason)}`
    : null
  const lines = [status.attention === null ? null : oneLine(status.attention), stuck].filter(
    (line): line is string => line !== null && line !== ''
  )
  return `Needs you: ${lines.length > 0 ? lines.join(' ') : 'nothing'}`
}

function pullRequest(pr: TeamStatus['pullRequest']): string[] {
  if (pr === null) return ['Pull request: none yet']
  const facts = [
    pr.checks === null ? null : `Checks: ${pr.checks}.`,
    pr.conflicts === null ? null : `Conflicts: ${pr.conflicts}.`
  ].filter((fact): fact is string => fact !== null)
  return [
    'Pull request',
    `  #${pr.number} ${oneLine(pr.url)}`,
    ...(facts.length > 0 ? [`  ${facts.join(' ')}`] : [])
  ]
}

/** Each gate, `open    Approved: reviewer-1 approved abc1234.`, and the after step's hold as a closed one. */
function gates(status: TeamStatus): string[] {
  if (status.gates === null) return ['Gates: not read yet']
  const rows = [...status.gates, ...(status.hold ? [{ ...status.hold, open: false }] : [])]
  if (rows.length === 0) return ['Gates: none']
  return [
    'Gates',
    ...rows.map(
      (gate) =>
        `  ${(gate.open ? 'open' : 'closed').padEnd(8)}${oneLine(gate.label)}: ${oneLine(gate.reason)}`
    )
  ]
}

function events(list: readonly TimelineEntry[], all: boolean): string[] {
  if (list.length === 0) return ['Events: none yet']
  const shown = all ? list : list.slice(-STATUS_EVENTS)
  const heading =
    shown.length === list.length
      ? `Events (all ${list.length}, oldest first)`
      : `Events (the latest ${shown.length} of ${list.length}, oldest first)`
  return [
    heading,
    ...columns(
      shown.map((event) => [
        eventClock(event.time),
        event.agent === null ? 'app' : oneLine(event.agent),
        oneLine(event.text)
      ])
    ).map((row) => `  ${row}`)
  ]
}

/**
 * The status as the command prints it: the issue, the team and where it
 * stands, how old the picture is, its agents, the open questions with the
 * agent that asked each and where it stands, what needs you, the pull request, the gates and the latest 40 events, or every event
 * with `all`. A running team's file older than two minutes says the app may
 * not be running. Every text from GitHub or an agent is printed as one line.
 */
export function formatTeamStatus(
  status: TeamStatus,
  { now, all }: { now: number; all: boolean }
): string {
  const age = now - status.writtenAt
  const agents =
    status.agents.length === 0
      ? ['Agents: none']
      : [
          'Agents',
          ...columns(
            status.agents.map((agent) => [
              oneLine(agent.id),
              oneLine(agent.role),
              agent.step === null ? '-' : oneLine(agent.step),
              oneLine(agent.state)
            ])
          ).map((row) => `  ${row}`)
        ]
  const questions =
    status.questions.length === 0
      ? ['Open questions: none']
      : [
          'Open questions',
          ...status.questions.map(
            (question) =>
              `  ${oneLine(question.agent)} asks (${oneLine(question.state)}): ${oneLine(question.text)}`
          )
        ]
  return `${[
    `Issue ${oneLine(status.issue.key)}: ${oneLine(status.issue.title)}`,
    teamLine(status.team),
    `As of ${dateTime(status.writtenAt)}, ${ago(age)}.`,
    ...(statusRuns(status.team.status) && age > STATUS_OLD_MS
      ? ['This is old. The app may not be running.']
      : []),
    '',
    ...agents,
    '',
    ...questions,
    needsYou(status),
    '',
    ...pullRequest(status.pullRequest),
    '',
    ...gates(status),
    '',
    ...events(status.events, all)
  ].join('\n')}\n`
}
