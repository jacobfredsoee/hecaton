// Sign-offs (#215, decision 38): what the worker and the reviewer leave on an
// approved pull request for the librarian. Only a project with a role at the
// after step on asks for them, and only of the roles at build and review.
// Pure, and decided from role facts, never from a role's name. `render.ts`
// writes the Sign-off section of a brief from what this decides. The role at
// build's section also says what to do with a conflict in code and in docs
// (#218), which only a team with a librarian hands off.

import type { RoleFacts } from './format'

/** A sign-off's parts, in order, each with what goes under it. The last is the reviewer's only. */
export const SIGN_OFF_PARTS = [
  { heading: 'What changed and why', what: "in the project's terms, not as a list of files." },
  {
    heading: 'Decisions',
    what: 'the choices made on the way and why, with what was tried and dropped.'
  },
  {
    heading: 'Wiki gaps',
    what: 'what had to be dug out or asked because the wiki did not say.'
  },
  { heading: 'Wiki errors', what: 'what in the wiki or the docs turned out to be wrong.' },
  { heading: 'Debt and nits', what: 'what you saw and let go.' }
] as const

/** The sign-off a brief asks for. Its marker names the role. */
export type SignOff =
  /** The role at review: its sign-off is the last part of its approving verdict. */
  | { kind: 'in-verdict'; role: string }
  /**
   * The role at build: it posts its sign-off as a comment on the pull request
   * and reports `signed-off`, when it is told of the approval, or right after
   * it reports the pull request in a team where no agent's approval counts.
   */
  | {
      kind: 'comment'
      role: string
      when: 'approved' | 'pr-reported'
      /** The repo, as owner/name, for the comment command. */
      repo: string
      /** The agent's report command line. */
      report: string
      /** The repo's default branch, whose side of the docs it takes in a conflict in both (#218). */
      defaultBranch: string
      /** The project's wiki folder in the repo, such as `docs/wiki`: its files are docs (#218). */
      wikiFolder: string
    }

export interface SignOffInput {
  role: Pick<RoleFacts, 'name' | 'step'>
  /** Whether the project has a role at the after step on: a librarian (#215). */
  librarian: boolean
  /** Whether an agent of the team has a role whose approval counts. */
  approval: boolean
  repo: string
  report: string
  defaultBranch: string
  wikiFolder: string
}

/** The sign-off an agent's brief asks for, or null for none. */
export function chooseSignOff(input: SignOffInput): SignOff | null {
  if (!input.librarian) return null
  if (input.role.step === 'review') return { kind: 'in-verdict', role: input.role.name }
  if (input.role.step !== 'build') return null
  return {
    kind: 'comment',
    role: input.role.name,
    when: input.approval ? 'approved' : 'pr-reported',
    repo: input.repo,
    report: input.report,
    defaultBranch: input.defaultBranch,
    wikiFolder: input.wikiFolder
  }
}
