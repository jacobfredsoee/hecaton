// Where the app keeps its data: docs/wiki/data-on-disk.md. Everything lives
// under the user data folder (~/Library/Application Support/Hecaton on macOS).

import { join } from 'node:path'
import { TEAM_STATUS_FILE } from '../../shared/team-status'

export interface AppPaths {
  root: string
  /** The project registry. */
  projectsFile: string
  /** The window's layout: the widths of the side panes, and whether the project box is open (#126). */
  layoutFile: string
  /** Whether the keep-awake toggle is on (#114). App-wide, not per project. */
  keepAwakeFile: string
  /** The window's appearance from View > Appearance (#157). App-wide, not per project. */
  appearanceFile: string
  /** The pair records of one project. */
  pairsFile(projectId: string): string
  /** The event log of one pair. */
  eventLog(projectId: string, pairId: string): string
  /**
   * The folder of one team (#208), made when it starts and kept when it
   * ends, like its event log. Its message files (#209) and status file
   * (#210) go here.
   */
  teamDir(projectId: string, pairId: string): string
  /** The messages folder of one team (#209), in its folder: answers from one agent to another. */
  messagesDir(projectId: string, pairId: string): string
  /**
   * The output folder of one team (#305), in its folder: each agent's recent
   * terminal output, which the app writes for the team's explainer.
   */
  outputDir(projectId: string, pairId: string): string
  /**
   * The status file of one team (#210), in its folder: what the window shows
   * for the team, which the status command prints.
   */
  teamStatusFile(projectId: string, pairId: string): string
  /** The checkout slots of one project's repos. */
  slotsFile(projectId: string): string
  /** The filled-in brief of one agent in one pair. */
  briefFile(projectId: string, pairId: string, agentId: string): string
  /** The rate limit snapshots the status line command writes, one file per session. */
  usageDir: string
  /** Your role files (#201), next to the built-in ones that ship with the app. */
  rolesDir: string
  /** The agents started from the agent bar, per project. */
  agentsDir: string
  /** The filled-in brief of an agent started from the agent bar, or of a chat (#144). */
  agentBriefFile(projectId: string, sessionName: string): string
  /** The folder of the name files chats name themselves in (#144). */
  chatNamesDir: string
  /** The name file of one chat, by its key. */
  chatNameFile(key: string): string
}

export function appPaths(root: string): AppPaths {
  return {
    root,
    projectsFile: join(root, 'projects.json'),
    layoutFile: join(root, 'layout.json'),
    keepAwakeFile: join(root, 'keep-awake.json'),
    appearanceFile: join(root, 'appearance.json'),
    usageDir: join(root, 'usage'),
    rolesDir: join(root, 'roles'),
    agentsDir: join(root, 'agents'),
    chatNamesDir: join(root, 'chat-names'),
    chatNameFile: (key) => join(root, 'chat-names', `${safeId(key, 'chat key')}.json`),
    agentBriefFile: (projectId, sessionName) =>
      join(
        root,
        'briefs',
        safeId(projectId, 'project id'),
        `${safeId(sessionName, 'session name')}.md`
      ),
    pairsFile: (projectId) => join(root, 'pairs', `${safeId(projectId, 'project id')}.json`),
    slotsFile: (projectId) => join(root, 'slots', `${safeId(projectId, 'project id')}.json`),
    briefFile: (projectId, pairId, agentId) =>
      join(
        root,
        'briefs',
        safeId(projectId, 'project id'),
        `${safeId(pairId, 'pair id')}-${safeId(agentId, 'agent id')}.md`
      ),
    eventLog: (projectId, pairId) =>
      join(root, 'events', safeId(projectId, 'project id'), `${safeId(pairId, 'pair id')}.jsonl`),
    teamDir: (projectId, pairId) =>
      join(root, 'teams', safeId(projectId, 'project id'), safeId(pairId, 'pair id')),
    messagesDir: (projectId, pairId) =>
      join(root, 'teams', safeId(projectId, 'project id'), safeId(pairId, 'pair id'), 'messages'),
    outputDir: (projectId, pairId) =>
      join(root, 'teams', safeId(projectId, 'project id'), safeId(pairId, 'pair id'), 'output'),
    teamStatusFile: (projectId, pairId) =>
      join(
        root,
        'teams',
        safeId(projectId, 'project id'),
        safeId(pairId, 'pair id'),
        TEAM_STATUS_FILE
      )
  }
}

const SAFE_ID = /^[A-Za-z0-9][A-Za-z0-9_-]{0,99}$/

/** Returns the id if it is safe as a file name. Throws otherwise, so no id can leave the folder. */
export function safeId(id: string, what = 'id'): string {
  if (!SAFE_ID.test(id)) {
    throw new Error(`Invalid ${what}: ${JSON.stringify(id.slice(0, 100))}`)
  }
  return id
}

/**
 * The data folder for a run from the source folder (#71): its own, `Hecaton
 * Dev`, next to the installed app's, so `npm run dev` never shares the
 * installed app's projects, pairs or single-instance lock. Null for the
 * packaged app, and when a folder is given with --user-data-dir: those keep it.
 */
export function sourceRunDataFolder(options: {
  packaged: boolean
  explicitFolder: boolean
  appData: string
}): string | null {
  if (options.packaged || options.explicitFolder) return null
  return join(options.appData, 'Hecaton Dev')
}
