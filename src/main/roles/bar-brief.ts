// The brief of an agent started from the agent bar with a role (#201,
// decision 42): no issue, no checkout of its own, no report command and no
// hand-offs. It waits for you, like a chat. Pure.
//
// A role with a step, such as the worker and the reviewer, has a brief written
// for an issue's path: its issue, its checkout, its report command. None of
// that exists here, so the app builds the brief from the role's title,
// description and skills, and a role file still has one brief. A role with no
// step, which is every role of yours in this round, is written for exactly
// this start and gets its own. The rule reads the step, never a role's name.

import { PLACEHOLDER, type RoleFacts, type RoleFile } from './format'
import { renderBrief } from './render'
import type { WikiIndex } from './wiki'

/** What the brief of an agent started from the bar says about its project. */
export interface BarBriefProject {
  /** The project's name. */
  project: string
  /** The project's base folder, where the agent starts. */
  baseFolder: string
  /** The repos with their folders, such as "fredsoe-io/app at /code/app", or "none". */
  repos: string
}

/**
 * What the app works out for an agent started from the bar, and gives the
 * brief as it is: what it may do with files (`barFiles`), the skills the
 * role uses in this project (`chooseSkills`, #196): its own, then the
 * project's more skills, and the wiki indexes found in the project's repos
 * (#214).
 */
export interface BarBriefFacts {
  files: BarFiles
  skills: readonly string[]
  wiki?: readonly WikiIndex[]
}

/**
 * What an agent started from the bar may do with files: change them, not
 * change them, or nothing but answer questions (#214).
 */
export type BarFiles = 'may-change' | 'may-not-change' | 'read-only'

/**
 * What an agent of this role started from the bar may do with files: its
 * `edits-files`, unless the role is read-only from the bar
 * (`read-only-from-bar`, #214), as the librarian is. The rule reads the
 * facts, never the role's name. Stated in the brief, not enforced by the app.
 */
export function barFiles(role: Pick<RoleFacts, 'editsFiles' | 'readOnlyFromBar'>): BarFiles {
  if (role.readOnlyFromBar) return 'read-only'
  return role.editsFiles ? 'may-change' : 'may-not-change'
}

/** The sentence about changing files, for a brief the app builds. */
const FILES_SENTENCE: Readonly<Record<BarFiles, string>> = {
  'may-change':
    'You may change files in the project when what you are asked needs it. Say what you changed.',
  'may-not-change':
    'You may not change files. Read the code, run commands that change nothing, and answer. When something should change, say what you would change instead of changing it.',
  'read-only': 'You are here to answer questions. Change no files, and do not commit or push.'
}

/** What a role read-only from the bar is told when it starts on its own brief (#214). */
function readOnlyParagraph(): string {
  return ['## Changing files', '', FILES_SENTENCE['read-only']].join('\n')
}

/**
 * The brief the app builds for a role with a step (#201), as a role's brief
 * with placeholders: the role's title and description and the project's
 * facts go in through `renderBrief`, each as one line of plain text, so a
 * title cannot start a heading of its own.
 */
function builtTemplate(files: BarFiles): string {
  return [
    '# You are the {{title}}',
    '',
    'You are an agent of Hecaton, an app that runs Claude Code sessions on the GitHub issues of a project. Your role is the {{title}}: {{description}}',
    '',
    'You were started from the agent bar, with no issue. There is no issue and no path here: no pull request to open or review, nothing to report and no hand-off. Run no report command, and wait for no line from the app. The person who started you talks to you directly, in this terminal. Do what they ask the way your role would, and when what they ask is unclear, ask one question.',
    '',
    '- Project: {{project}}',
    '- Base folder: `{{baseFolder}}`',
    '- Repos: {{repos}}',
    '',
    '## Changing files',
    '',
    FILES_SENTENCE[files]
  ].join('\n')
}

/**
 * The brief the app builds for a role with a step, started from the bar:
 * its title and description, that there is no issue and no path, the
 * project's name, base folder and repos, what it may do with files, the Wiki
 * paragraph when a wiki was found (#214), and the Skills paragraph for the
 * skills the role uses in this project. Nothing of the role file's own brief
 * is used.
 */
export function builtBarBrief(
  role: Pick<RoleFacts, 'name' | 'title' | 'description'>,
  project: BarBriefProject,
  { files, skills, wiki = [] }: BarBriefFacts
): string {
  const brief = builtTemplate(files)
  const placeholders = [...new Set([...brief.matchAll(PLACEHOLDER)].map((match) => match[1] ?? ''))]
  return renderBrief(
    { name: role.name, brief, placeholders },
    { ...project, title: role.title, description: role.description },
    skills,
    wiki
  )
}

/**
 * The brief of an agent started from the bar: the one the app builds for a
 * role with a step, else the role's own, with `{{project}}`, `{{baseFolder}}`
 * and `{{repos}}` filled in. A role of yours that is read-only from the bar
 * (#214) is told so after its own brief. Either ends with the Wiki paragraph
 * when a wiki was found, then the Skills paragraph for the skills the role
 * uses in this project.
 */
export function barBrief(role: RoleFile, project: BarBriefProject, facts: BarBriefFacts): string {
  if (role.step !== null) return builtBarBrief(role, project, facts)
  const own =
    facts.files === 'read-only'
      ? { ...role, brief: `${role.brief}\n\n${readOnlyParagraph()}` }
      : role
  return renderBrief(own, { ...project }, facts.skills, facts.wiki ?? [])
}
