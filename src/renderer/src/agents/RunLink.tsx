import type { JSX } from 'react'

/**
 * The link to a CI run that holds a pair or the default branch back (#88),
 * after the sentence it ends. It draws nothing without a link.
 */
export function RunLink({ link }: { link?: string | null }): JSX.Element | null {
  if (!link) return null
  return (
    <>
      {' '}
      <a href={link} target="_blank" rel="noreferrer">
        Open the run
      </a>
    </>
  )
}
