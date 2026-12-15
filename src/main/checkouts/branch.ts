// Branch names for issues: `hecaton/<number>-<slug>` (docs/wiki/checkout-slots.md).

import { slugify } from '../../shared/slug'

const SLUG_LENGTH = 40

/** The slug of an issue title: lower-case ASCII, at most 40 characters, never empty. */
export function branchSlug(title: string): string {
  return slugify(title, SLUG_LENGTH) || 'issue'
}

export function issueBranch(number: number, title: string): string {
  if (!Number.isSafeInteger(number) || number < 1) throw new Error(`Not an issue number: ${number}`)
  return `hecaton/${number}-${branchSlug(title)}`
}
