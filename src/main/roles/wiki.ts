// Where a project's wiki is (#214, decision 36). Each repo of a project keeps
// its wiki in the same folder, a project setting, `docs/wiki` by default.
// Every brief the app writes points at the index of each wiki it finds. Pure
// apart from the look for the index files, whose check is passed in.

import { join } from 'node:path'
import { DEFAULT_WIKI_FOLDER } from '../../shared/projects'

/** Said next to the Wiki folder field when what is typed is not a folder inside the repo. */
export const WIKI_FOLDER_MESSAGE = 'Enter a folder inside the repo, such as docs/wiki.'

/** One part of a folder: letters, digits, dots, dashes and underscores. */
const FOLDER_PART = /^[A-Za-z0-9._-]+$/

/**
 * The wiki folder as it is saved, or what is wrong with it. Empty is the
 * default. A folder inside the repo: no leading `/` or `~`, no `..`, and only
 * letters, digits, dots, dashes, underscores and slashes. A slash at the end
 * is dropped.
 */
export function checkWikiFolder(raw: string): { folder: string } | { error: string } {
  const folder = raw.trim().replace(/\/+$/, '')
  if (raw.trim() === '') return { folder: DEFAULT_WIKI_FOLDER }
  const parts = folder.split('/')
  const inside = parts.every((part) => FOLDER_PART.test(part) && !/^\.+$/.test(part))
  return inside ? { folder } : { error: WIKI_FOLDER_MESSAGE }
}

/**
 * The wiki folder of a project's settings. One that breaks the rule, from a
 * hand edit of the file, is read as the default, so it can never reach a
 * path outside the repo.
 */
export function wikiFolderOf(settings: { wikiFolder?: string } | null | undefined): string {
  const checked = checkWikiFolder(settings?.wikiFolder ?? '')
  return 'folder' in checked ? checked.folder : DEFAULT_WIKI_FOLDER
}

/** A wiki's index, by the repo it is in. */
export interface WikiIndex {
  /** The repo, as `owner/name`. */
  repo: string
  /** The full path of its `index.md`. */
  path: string
}

/** What `wikiIndexPaths` reads of a repo of the project. */
export interface WikiRepo {
  owner: string
  name: string
  /** The repo's own folder. */
  path: string
}

/**
 * Where to look for each repo's wiki index, in the project's order. For the
 * repo of the agent's issue it is the team's checkout, the copy the agent
 * works in; for the other repos, and for an agent with no issue, the repo's
 * own folder.
 */
export function wikiIndexPaths({
  repos,
  wikiFolder,
  checkout
}: {
  repos: readonly WikiRepo[]
  wikiFolder: string
  /** The issue's repo, by its own folder, and the team's checkout of it. Left out with no issue. */
  checkout?: { repoPath: string; path: string }
}): WikiIndex[] {
  return repos.map((repo) => {
    const folder = checkout && checkout.repoPath === repo.path ? checkout.path : repo.path
    return { repo: `${repo.owner}/${repo.name}`, path: join(folder, wikiFolder, 'index.md') }
  })
}

/** The indexes that are there, in the order given. */
export async function findWikiIndexes(
  candidates: readonly WikiIndex[],
  fileExists: (path: string) => Promise<boolean>
): Promise<WikiIndex[]> {
  const found = await Promise.all(candidates.map((index) => fileExists(index.path)))
  return candidates.filter((_index, i) => found[i])
}
