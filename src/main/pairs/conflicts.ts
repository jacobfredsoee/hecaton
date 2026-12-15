// Whose a conflict with the default branch is (#218, decision 39): each role
// resolves what it wrote. The files a trial merge names are sorted into docs,
// which the librarian keeps, and code, the worker's. The same three rules hold
// for every project. Pure.

/** Where the conflicting files of a pull request are: only in docs, only in code, or in both. */
export type ConflictSide = 'docs' | 'code' | 'both'

/**
 * Whether a file, by its path in the repo, is a doc: it is in the project's
 * wiki folder, in the repo's `docs/` folder, or a Markdown file in the repo's
 * top folder, such as `README.md`. Everything else is code, also Markdown in
 * other folders.
 */
export function isDoc(path: string, wikiFolder: string): boolean {
  const inside = (folder: string): boolean => path.startsWith(`${folder}/`)
  return inside(wikiFolder) || inside('docs') || (!path.includes('/') && /\.md$/i.test(path))
}

/** Where a list of conflicting files is, or null when it is empty. */
export function conflictSide(files: readonly string[], wikiFolder: string): ConflictSide | null {
  if (files.length === 0) return null
  const docs = files.filter((file) => isDoc(file, wikiFolder)).length
  if (docs === files.length) return 'docs'
  return docs === 0 ? 'code' : 'both'
}
