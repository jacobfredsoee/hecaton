// Filling in a role's brief for one session. Values are inserted as data: the
// brief is read once, so a value can never add a placeholder, and every value
// is one line, so text from GitHub cannot start a heading, a list or a code
// block of its own.

import { PLACEHOLDER, type RoleFile } from './format'
import { SIGN_OFF_PARTS, type SignOff } from './sign-off'
import type { WikiIndex } from './wiki'

export class MissingValuesError extends Error {
  constructor(
    readonly role: string,
    readonly missing: string[]
  ) {
    super(
      `The brief for ${role} needs a value for ${missing.map((name) => `{{${name}}}`).join(', ')}.`
    )
    this.name = 'MissingValuesError'
  }
}

/**
 * Fills the brief's placeholders. A missing value is an error, never an empty
 * gap. Takes a role file, or a brief the app builds the same way (#201).
 * `skills` is what the role uses in this project, from `chooseSkills`
 * (#196): the role's own, then the project's more skills. With any, the brief
 * ends with the skills paragraph. `wiki` is the wiki indexes found in the
 * project's repos (#214): with any, the Wiki paragraph comes before it.
 * `signOff` is the sign-off the brief asks for, from `chooseSignOff` (#215):
 * with one, the Sign-off section comes right after the brief's own text.
 */
export function renderBrief(
  role: Pick<RoleFile, 'name' | 'brief' | 'placeholders'>,
  values: Readonly<Record<string, string>>,
  skills: readonly string[],
  wiki: readonly WikiIndex[] = [],
  signOff: SignOff | null = null
): string {
  const missing = role.placeholders.filter((name) => !Object.hasOwn(values, name))
  if (missing.length > 0) throw new MissingValuesError(role.name, missing)

  const filled = role.brief.replace(PLACEHOLDER, (_match, name: string, offset: number) => {
    const value = asData(values[name] ?? '')
    const lineStart = role.brief.lastIndexOf('\n', offset - 1) + 1
    const atLineStart = role.brief.slice(lineStart, offset).trim() === ''
    // At the start of a line, a value could still be read as Markdown block syntax.
    return atLineStart && /^([#>*+=|~`-]|\d+[.)])/.test(value) ? `\\${value}` : value
  })

  const paragraphs = [
    signOff ? signOffParagraph(signOff) : null,
    wikiParagraph(wiki),
    skills.length > 0 ? skillsParagraph(skills) : null
  ]
  return [filled, ...paragraphs.filter((paragraph) => paragraph !== null)].join('\n\n')
}

/** The standard paragraph for a role that uses skills. */
export function skillsParagraph(skills: readonly string[]): string {
  return [
    '## Skills',
    '',
    `This role uses these Claude Code skills: ${skills.map((skill) => `\`${skill}\``).join(', ')}.`,
    'Load each of them with the Skill tool before you start, and follow them where they apply.'
  ].join('\n')
}

/**
 * The Wiki paragraph (#214): read the index first, then the indexes found,
 * each by its full path with its repo's name. Null when none was found: the
 * brief then says nothing about a wiki. The paths come from the project's
 * registry and its settings, each as one line of plain text.
 */
export function wikiParagraph(indexes: readonly WikiIndex[]): string | null {
  if (indexes.length === 0) return null
  return [
    '## Wiki',
    '',
    'This project keeps what it knows in a wiki. Read the index first and open the pages you need, before you search the code or ask.',
    '',
    ...indexes.map((index) => `- ${asData(index.repo)}: \`${asData(index.path)}\``)
  ].join('\n')
}

/**
 * The Sign-off section (#215): when and how the agent signs off, and the
 * sign-off's exact format. The role at build posts its own and reports it,
 * and leaves the wiki and the docs to the librarian (#217); the role at
 * review ends an approving verdict with it, puts a finding about the wiki or
 * the docs in it instead of requesting changes of the worker (#290), and is
 * told what to do with a head the librarian pushed (#217), and whose word on
 * the checks counts for it (#311). A format block is more than one line, so
 * it comes in here and never through a placeholder.
 */
export function signOffParagraph(signOff: SignOff): string {
  const parts = signOff.kind === 'comment' ? SIGN_OFF_PARTS.slice(0, 4) : SIGN_OFF_PARTS
  const steps =
    signOff.kind === 'comment'
      ? [
          signOff.when === 'approved'
            ? 'When the app tells you of a verdict and the verdict approves the pull request, post your sign-off as a comment on the pull request, with the text on standard input. Then report it, and stop:'
            : 'Nobody in this team gives an approval, so none will come. Sign off right after you report the pull request in step 5, before you report that you are waiting: post your sign-off as a comment on the pull request, with the text on standard input, and report it:',
          '',
          '```sh',
          `gh pr comment <number> --repo ${asData(signOff.repo)} --body-file -`,
          `${asData(signOff.report)} signed-off --pr <number>`,
          '```',
          '',
          'Sign off once per pull request. Told of an approval after you signed off, just stop.',
          '',
          'The librarian keeps the wiki and the docs. Leave them to it, and say in your sign-off what they need. Only when this issue is itself about the docs or the wiki are they your work.',
          '',
          ...conflictInBoth(signOff)
        ]
      : [
          '- An approving verdict ends with your sign-off, after your findings and "Also closes". The verdict\'s closing line stays the very last line, after the sign-off.',
          '- A verdict that requests changes has no sign-off.',
          '- Debt and nits go under "Debt and nits" in your sign-off, and not in the findings. A verdict that requests changes leaves them out: they wait for your sign-off.',
          '- A finding about the wiki or the docs never requests changes of the worker, also one that this change made untrue. It goes under "Wiki errors" in your sign-off, and the librarian fixes it before the merge. A verdict that requests changes for something else leaves it out: it waits for your sign-off. Only when this issue is itself about the wiki or the docs are they the worker\'s work, and the filing bar applies to them as usual. On a head the librarian pushed they are its work, and a finding about them requests changes as usual.',
          '- If you approve this pull request again after a later push by the worker, your new sign-off says only what is new since your last one, or "Nothing."',
          '- After the approval and the sign-offs, the librarian files what the issue taught and may push to the pull request. Then the app types "The librarian pushed new commits to PR #<number>. Review the new head." Start again at step 1, on the new head: check that what the wiki and the docs now say is true of the code in this pull request, and give a verdict as usual. Approving the librarian\'s push needs no sign-off.',
          "- The librarian runs no checks on a push that changes only the wiki and the docs, so the worker's word that the checks passed on the head before it still holds. A push of the librarian's that merges the default branch brings code in, so it runs the checks first and says on the pull request which passed on the new head: look for that word as you would for the worker's."
        ]
  return [
    '## Sign-off',
    '',
    'This project has a librarian. It keeps the wiki and files what this issue taught, from the sign-offs on the pull request. Yours is one of them.',
    '',
    ...steps,
    '',
    'Your sign-off is this, exactly, with every heading in this order. Under a heading with nothing to say, write "Nothing."',
    '',
    '```markdown',
    '## Sign-off',
    '',
    `<!-- hecaton:signoff role=${asData(signOff.role)} -->`,
    ...parts.flatMap((part) => ['', `### ${part.heading}`]),
    '```',
    '',
    ...parts.map((part) => `- **${part.heading}:** ${part.what}`)
  ].join('\n')
}

/**
 * What the role at build does with a conflict in code and in docs (#218),
 * in a team with a librarian: it resolves the code, takes the default
 * branch's side of each conflicting doc, and leaves the docs to the
 * librarian, who redoes its changes on top.
 */
function conflictInBoth(signOff: Extract<SignOff, { kind: 'comment' }>): string[] {
  const main = asData(signOff.defaultBranch)
  const wiki = asData(signOff.wikiFolder)
  return [
    `Once the librarian has pushed to your pull request, a conflict with \`${main}\` goes to whoever wrote the conflicting files: one only in the docs to the librarian, one only in code to you, with the line in step 9. One in code and in docs comes to you with this line: "PR #<number> conflicts with ${main} in code and in docs. Update your branch, take ${main}'s side of the docs, and push."`,
    '',
    `Then merge \`origin/${main}\` into your branch as in step 9, and resolve the conflicts in code. For each conflicting doc, take the file as it is on \`${main}\`: \`git checkout --theirs -- <file>\` and \`git add -- <file>\`, or \`git rm -- <file>\` where \`${main}\` deleted it. A doc is a file in \`${wiki}/\` or in \`docs/\`, or a Markdown file in the repo's top folder, such as \`README.md\`. Everything else is code, also Markdown in other folders. Then run the pre-PR checks, push, reply on the pull request with which checks passed on the new head, report the new head, then wait and stop, as in step 8. The librarian redoes its changes to the docs on top after that.`
  ]
}

// One line, with no control characters.
function asData(value: string): string {
  return (
    value
      .replace(/[\r\n\u2028\u2029]+/g, ' ')
      // eslint-disable-next-line no-control-regex -- removing control characters is the point
      .replace(/[\u0000-\u0008\u000b-\u001f\u007f]/g, '')
      .trim()
  )
}
