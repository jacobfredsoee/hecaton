import { describe, expect, it } from 'vitest'
import type { Repo, UnusableRepo } from '../../../shared/projects'
import { projectBoxNote, projectBoxToggleName, projectBoxToggleTitle } from './projectBoxText'

function repo(name: string): Repo {
  return {
    path: `/code/finans/${name}`,
    folder: name,
    owner: 'fredsoe-io',
    name: `finans-${name}`,
    defaultBranch: 'main'
  }
}

function unusable(folder: string): UnusableRepo {
  return { path: `/code/finans/${folder}`, folder, reason: 'It has no origin remote' }
}

describe('the project box arrow (#126)', () => {
  it('is named for what a click does', () => {
    expect(projectBoxToggleName(false)).toBe('Show repos')
    expect(projectBoxToggleName(true)).toBe('Hide repos')
  })

  it('counts the repos in its tooltip while collapsed', () => {
    expect(projectBoxToggleTitle(false, 4)).toBe('Show 4 repos')
    expect(projectBoxToggleTitle(false, 1)).toBe('Show 1 repo')
    expect(projectBoxToggleTitle(false, 0)).toBe('Show 0 repos')
    expect(projectBoxToggleTitle(true, 4)).toBe('Hide repos')
  })
})

describe('projectBoxNote (#126)', () => {
  it('says nothing when every folder is a usable repo', () => {
    expect(projectBoxNote({ repos: [repo('api'), repo('web')], unusable: [] })).toBeNull()
  })

  it('counts the folders that cannot be used', () => {
    expect(projectBoxNote({ repos: [repo('api')], unusable: [unusable('scratch')] })).toBe(
      '1 folder cannot be used'
    )
    expect(projectBoxNote({ repos: [], unusable: [unusable('a'), unusable('b')] })).toBe(
      '2 folders cannot be used'
    )
  })

  it('says when no git repositories were found', () => {
    expect(projectBoxNote({ repos: [], unusable: [] })).toBe('No git repositories found')
  })
})
