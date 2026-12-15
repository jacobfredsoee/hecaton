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
 * brief as it is: whether it may change files (`barEditsFiles`), and the
 * skills the role uses in this project (`chooseSkills`, #196): its own, then
 * the project's more skills.
 */
export interface BarBriefFacts {
  editsFiles: boolean
  skills: readonly string[]
}

/**
 * Whether an agent of this role started from the bar may change files: the
 * role's `edits-files`. Stated in the brief, not enforced by the app. #214
 * adds the one exception, a librarian started from the bar, as a role fact of
 * its own, and changes only this.
 */
export function barEditsFiles(role: Pick<RoleFacts, 'editsFiles'>): boolean {
  return role.editsFiles
}

/** The sentence about changing files, for a brief the app builds. */
const MAY_CHANGE_FILES =
  'You may change files in the project when what you are asked needs it. Say what you changed.'
const MAY_NOT_CHANGE_FILES =
  'You may not change files. Read the code, run commands that change nothing, and answer. When something should change, say what you would change instead of changing it.'

/**
 * The brief the app builds for a role with a step (#201), as a role's brief
 * with placeholders: the role's title and description and the project's
 * facts go in through `renderBrief`, each as one line of plain text, so a
 * title cannot start a heading of its own.
 */
function builtTemplate(editsFiles: boolean): string {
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
    editsFiles ? MAY_CHANGE_FILES : MAY_NOT_CHANGE_FILES
  ].join('\n')
}

/**
 * The brief the app builds for a role with a step, started from the bar:
 * its title and description, that there is no issue and no path, the
 * project's name, base folder and repos, whether it may change files, and the
 * Skills paragraph for the skills the role uses in this project. Nothing of
 * the role file's own brief is used.
 */
export function builtBarBrief(
  role: Pick<RoleFacts, 'name' | 'title' | 'description'>,
  project: BarBriefProject,
  { editsFiles, skills }: BarBriefFacts
): string {
  const brief = builtTemplate(editsFiles)
  const placeholders = [...new Set([...brief.matchAll(PLACEHOLDER)].map((match) => match[1] ?? ''))]
  return renderBrief(
    { name: role.name, brief, placeholders },
    { ...project, title: role.title, description: role.description },
    skills
  )
}

/**
 * The brief of an agent started from the bar: the one the app builds for a
 * role with a step, else the role's own, with `{{project}}`, `{{baseFolder}}`
 * and `{{repos}}` filled in. Either ends with the Skills paragraph for the
 * skills the role uses in this project.
 */
export function barBrief(role: RoleFile, project: BarBriefProject, facts: BarBriefFacts): string {
  if (role.step === null) return renderBrief(role, { ...project }, facts.skills)
  return builtBarBrief(role, project, facts)
}
